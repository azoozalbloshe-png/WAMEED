import QuietSection from "../components/platform/QuietSection";
import AddButton from "../components/platform/AddButton";
import { Gauge as PageTitleIcon } from "lucide-react";
import { numberLocale } from "../i18n/runtime";
import { useLanguage as useUiLanguage } from "../contexts/LanguageContext";
import { tr, direction } from "../i18n/runtime";
import { useSearchParams } from "react-router-dom";
import { usePermissions } from "../contexts/PermissionsContext";
import { FormEvent, useEffect, useState } from "react";
import {
  RefreshCw,
  Zap,
  Droplets,
  Flame,
  Gauge,
  History,
  CheckCircle2,
} from "lucide-react";
import {
  PageHead,
  Modal,
  Loading,
  Notice,
  Empty,
  money,
  day,
  errorText,
} from "../components/platform/UI";
import {
  MeterRecord,
  PropertyRecord,
  ReadingRecord,
  realEstateService,
} from "../services/realEstateService";
const typeLabels: Record<string, string> = {
  electricity: "Electricity",
  water: "Water",
  gas: "Gas",
};
const number = (n: number) =>
  new Intl.NumberFormat(numberLocale(), { maximumFractionDigits: 2 }).format(n);
export default function MeterCalculation() {
  useUiLanguage();
  const [params, setParams] = useSearchParams();
  const { can } = usePermissions();
  const [meters, setMeters] = useState<MeterRecord[]>([]);
  const [properties, setProperties] = useState<PropertyRecord[]>([]);
  const [newMeter, setNewMeter] = useState({
    property_id: "",
    meter_type: "electricity",
    meter_number: "",
  });
  const [meterId, setMeterId] = useState("");
  const [current, setCurrent] = useState("");
  const [notes, setNotes] = useState("");
  const [readings, setReadings] = useState<ReadingRecord[]>([]);
  const [result, setResult] = useState<ReadingRecord | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  const [saving, setSaving] = useState(false);
  const [creatingMeter, setCreatingMeter] = useState(false);
  const [showAddMeter, setShowAddMeter] = useState(false);
  const [meterWizardStep, setMeterWizardStep] = useState(1);
  const [meterError, setMeterError] = useState("");
  const [historyError, setHistoryError] = useState("");
  const [historyBusy, setHistoryBusy] = useState(false);
  const [revision, setRevision] = useState(0);

  function resetNewMeter() {
    setNewMeter({
      property_id: properties.length ? String(properties[0].id) : "",
      meter_type: "electricity",
      meter_number: "",
    });
    setMeterError("");
    setMeterWizardStep(1);
  }
  useEffect(() => {
    let live = true;
    setBusy(true);
    setError("");
    Promise.all([
      realEstateService.getMeters(),
      realEstateService.getProperties(),
    ])
      .then(([items, propertyItems]) => {
        if (!live) return;
        setMeters(items);
        setProperties(propertyItems);
        if (items.length)
          setMeterId(
            items.some((m) => String(m.id) === params.get("meter"))
              ? params.get("meter")!
              : String(items[0].id),
          );
        if (propertyItems.length)
          setNewMeter((v) => ({
            ...v,
            property_id: String(propertyItems[0].id),
          }));
      })
      .catch((e) => {
        if (live) setError(errorText(e));
      })
      .finally(() => {
        if (live) setBusy(false);
      });
    return () => {
      live = false;
    };
  }, [revision]);
  useEffect(() => {
    if (!meterId) {
      setReadings([]);
      return;
    }
    setResult(null);
    setCurrent("");
    setNotes("");
    setReadings([]);
    setHistoryError("");
    setHistoryBusy(true);
    let live = true;
    realEstateService
      .getMeterReadings(Number(meterId))
      .then((r) => {
        if (live) setReadings(r);
      })
      .catch((e) => {
        if (live) setHistoryError(errorText(e));
      })
      .finally(() => {
        if (live) setHistoryBusy(false);
      });
    return () => {
      live = false;
    };
  }, [meterId, revision]);
  useEffect(() => {
    const requested = params.get("meter");
    if (requested && meters.some((item) => String(item.id) === requested))
      setMeterId(requested);
  }, [params, meters]);
  const propertyFilter = params.get("property_id") || "";
  const visibleMeters = meters.filter(
    (item) =>
      !propertyFilter || String(item.property_id) === propertyFilter,
  );
  const meter = meters.find((item) => item.id === Number(meterId));

  useEffect(() => {
    if (!visibleMeters.length) {
      if (meterId) setMeterId("");
      if (params.has("meter")) {
        const next = new URLSearchParams(params);
        next.delete("meter");
        setParams(next, { replace: true });
      }
      return;
    }

    if (!visibleMeters.some((item) => String(item.id) === meterId)) {
      const nextId = String(visibleMeters[0].id);
      setMeterId(nextId);
      const next = new URLSearchParams(params);
      next.set("meter", nextId);
      setParams(next, { replace: true });
    }
  }, [propertyFilter, meters, meterId]);
  async function addMeter(e: FormEvent) {
    e.preventDefault();
    setMeterError("");
    if (!newMeter.meter_number.trim()) {
      setMeterError("Enter a meter number.");
      return;
    }
    setCreatingMeter(true);
    try {
      const created = await realEstateService.createMeter({
        property_id: Number(newMeter.property_id),
        meter_type: newMeter.meter_type as "electricity" | "water" | "gas",
        meter_number: newMeter.meter_number.trim(),
      });
      setMeters((items) => [...items, created]);
      setMeterId(String(created.id));
      const next = new URLSearchParams(params);
      next.set("meter", String(created.id));
      setParams(next, { replace: true });
      resetNewMeter();
      setShowAddMeter(false);
    } catch (e: any) {
      setMeterError(errorText(e));
    } finally {
      setCreatingMeter(false);
    }
  }
  async function calculate(e: FormEvent) {
    e.preventDefault();
    setError("");
    setResult(null);
    if (!meter) {
      setError(tr("Select a registered meter first."));
      return;
    }
    const value = Number(current);
    if (
      !current.trim() ||
      !Number.isFinite(value) ||
      value < meter.current_reading
    ) {
      setError(
        "" +
          tr("The current reading must be ") +
          meter.current_reading +
          tr(" or higher."),
      );
      return;
    }
    setSaving(true);
    try {
      const saved = await realEstateService.calculateMeter(
        meter.id,
        value,
        notes,
      );
      setResult(saved);
      setCurrent("");
      setNotes("");
      setMeters((items) =>
        items.map((item) =>
          item.id === meter.id
            ? {
                ...item,
                previous_reading: saved.previous_reading,
                current_reading: saved.current_reading,
              }
            : item,
        ),
      );
      setReadings((items) => [saved, ...items]);
    } catch (e: any) {
      setError(e?.response?.data?.detail || tr("Unable to save the reading."));
    } finally {
      setSaving(false);
    }
  }
  const latest = readings[0];
  const consumption =
    current.trim() &&
    meter &&
    Number.isFinite(Number(current)) &&
    Number(current) >= meter.current_reading
      ? Number(current) - meter.current_reading
      : null;
  return (
    <section
      dir={direction()}
      className="quiet-workspace meter-workspace mx-auto max-w-7xl space-y-6"
    >
      <PageHead
        icon={PageTitleIcon}
        title={tr("Meter readings & bills")}
        description={tr(
          "Select a meter, record its reading and review your saved bills.",
        )}
      >
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn btn-add meter-refresh-icon-button"
            onClick={() => setRevision((v) => v + 1)}
            disabled={busy || saving || creatingMeter}
            aria-label={tr("Refresh data")}
            title={tr("Refresh data")}
          >
            <RefreshCw
              size={18}
              className={busy ? "animate-spin" : ""}
              aria-hidden="true"
            />
          </button>
          {can("meters", "create") && (
            <AddButton
              type="button"

              disabled={busy || saving}
              onClick={() => {
                resetNewMeter();
                setShowAddMeter(true);
              }}
            >
              {tr("Add meter")}
            </AddButton>
          )}
        </div>
      </PageHead>
      {error && <Notice message={error} error />}
      {busy ? (
        <Loading />
      ) : visibleMeters.length === 0 ? (
        <Empty>
          {tr(
            "No meters registered. Register your property's actual meter to start saving readings.",
          )}
        </Empty>
      ) : (
        <>
          <section className="meter-selector-section" aria-label={tr("Select meter")}>
            <div className="meter-selector-heading">
              <div>
                <h2 className="font-black">{tr("Your meters")}</h2>
                <p className="muted mt-1 text-sm">
                  {tr("Select a meter to view its readings and bills.")}
                </p>
              </div>
              <span className="meter-selector-count">
                {number(visibleMeters.length)}
              </span>
            </div>

            <div className="meter-selector-grid">
              {visibleMeters.map((item) => {
                const selected = String(item.id) === meterId;
                const ItemIcon =
                  item.meter_type === "water"
                    ? Droplets
                    : item.meter_type === "gas"
                      ? Flame
                      : Zap;
                const propertyName =
                  item.property?.name ||
                  properties.find((p) => p.id === item.property_id)?.name ||
                  tr("Property");

                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`meter-selector-item${selected ? " is-selected" : ""}`}
                    aria-pressed={selected}
                    disabled={saving}
                    onClick={() => {
                      setMeterId(String(item.id));
                      const next = new URLSearchParams(params);
                      next.set("meter", String(item.id));
                      setParams(next, { replace: true });
                      setError("");
                    }}
                  >
                    <span className="meter-selector-icon">
                      <ItemIcon size={21} aria-hidden="true" />
                    </span>
                    <span className="meter-selector-content">
                      <span className="meter-selector-type">
                        {tr(typeLabels[item.meter_type] || "Meter")}
                      </span>
                      <strong className="meter-selector-number">
                        {item.meter_number}
                      </strong>
                      <span className="meter-selector-property">
                        {propertyName}
                      </span>
                      <span className="meter-selector-reading">
                        {tr("Current reading")}:{" "}
                        <b>{number(item.current_reading)}</b>
                      </span>
                    </span>
                    {selected && (
                      <span className="meter-selector-check" aria-hidden="true">
                        <CheckCircle2 size={19} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>
          <section className="meter-summary-section">
            <div className="meter-summary-heading">
              <div>
                <h2 className="font-black">{tr("Meter summary")}</h2>
                <p className="muted mt-1 text-xs">
                  {tr("Overview of the selected meter")}
                </p>
              </div>
            </div>
            <div className="meter-summary-grid">
              {[
                {
                  label: "Previous recorded reading:",
                  value: meter ? number(meter.current_reading) : "—",
                  icon: Gauge,
                },
                {
                  label: "Latest saved bill",
                  value: historyBusy
                    ? "…"
                    : latest
                      ? money(latest.total_cost)
                      : "—",
                  icon: History,
                },
                {
                  label: "Last reading date",
                  value: historyBusy
                    ? "…"
                    : latest
                      ? day(latest.reading_date)
                      : "—",
                  icon: CheckCircle2,
                },
              ].map((item) => {
                const ItemIcon = item.icon;
                return (
                  <article className="meter-summary-card" key={item.label}>
                    <span className="meter-summary-icon" aria-hidden="true">
                      <ItemIcon size={18} />
                    </span>
                    <div className="min-w-0">
                      <p className="muted text-xs font-medium">
                        {tr(item.label)}
                      </p>
                      <p className="meter-summary-value">
                        {item.value}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,0.85fr)_minmax(0,1.4fr)]">
            <section className="panel overflow-hidden">
              <div className="meter-form-heading">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="meter-form-heading-icon">
                    <Gauge size={20} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-black">{tr("New reading")}</h2>
                    <p className="muted mt-1 text-xs">
                      {tr("Enter the latest value shown on the meter.")}
                    </p>
                  </div>
                </div>
                <div className="meter-previous-reading">
                  <span className="muted">{tr("Previous")}</span>
                  <strong>
                    {meter ? number(meter.current_reading) : "—"}
                  </strong>
                </div>
              </div>
              <form onSubmit={calculate} className="space-y-5 p-5 sm:p-6">
                <label className="block text-sm font-bold">
                  {tr("Current reading")}
                  <input
                    className="field tabular-nums"
                    type="number"
                    inputMode="decimal"
                    lang="en"
                    min={meter?.current_reading ?? 0}
                    step="any"
                    required
                    value={current}
                    onChange={(e) => setCurrent(e.target.value)}
                    disabled={saving || !can("meters", "create")}
                    aria-describedby="reading-hint"
                  />
                </label>
                <p id="reading-hint" className="muted !mt-2 text-xs leading-6">
                  {tr(
                    "Enter the value shown on the meter. It must not be lower than the previous reading.",
                  )}
                </p>
                <div
                  className="dashboard-icon flex items-center justify-between gap-3 rounded-xl p-4"
                  aria-live="polite"
                >
                  <span className="text-sm font-semibold">
                    {tr("Consumption")}
                  </span>
                  <strong className="text-xl tabular-nums">
                    {consumption === null ? "—" : number(consumption)}
                  </strong>
                </div>
                <label className="block text-sm font-bold">
                  {tr("Notes (optional)")}
                  <textarea
                    className="field resize-y"
                    rows={3}
                    maxLength={3000}
                    value={notes}
                    disabled={saving || !can("meters", "create")}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </label>
                <p className="muted text-xs leading-6">
                  {tr(
                    "The final amount and VAT are calculated when the reading is saved.",
                  )}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    className="btn btn-primary flex-1"
                    disabled={
                      saving ||
                      historyBusy ||
                      consumption === null ||
                      !can("meters", "create")
                    }
                  >
                    {saving ? tr("Saving…") : tr("Calculate and save")}
                  </button>
                  <button
                    type="button"
                    className="btn"
                    disabled={saving}
                    onClick={() => {
                      setCurrent("");
                      setNotes("");
                      setResult(null);
                      setError("");
                    }}
                  >
                    {tr("Clear fields")}
                  </button>
                </div>
                {!can("meters", "create") && (
                  <p className="muted text-xs">
                    {tr("Your role can view readings but cannot add them.")}
                  </p>
                )}
              </form>
            </section>
            <div className="min-w-0 space-y-4">
              {result && (
                <div
                  role="status"
                  className="rounded-xl border border-[var(--wameed-border)] bg-[var(--brand-soft)] p-4"
                >
                  <p className="mb-4 flex items-center gap-2 text-sm font-bold dashboard-link">
                    <CheckCircle2 size={18} />
                    {tr("Reading saved successfully")}
                  </p>
                  <dl className="grid grid-cols-2 gap-4 text-sm">
                    {[
                      ["Consumption", number(result.units_consumed)],
                      ["Total", money(result.total_cost)],
                      ["Before VAT", money(result.cost_before_tax)],
                      ["VAT", money(result.tax_amount)],
                    ].map(([label, value]) => (
                      <div key={label}>
                        <dt className="muted text-xs">{tr(label)}</dt>
                        <dd className="mt-1 font-bold">{value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}
              <QuietSection
                title={tr("Saved readings and bills")}
                className="min-w-0"
              >
                <div className="flex items-center justify-between gap-3 border-b border-[var(--wameed-border)] p-5">
                  <h2 className="flex items-center gap-3 font-black">
                    <History size={20} className="dashboard-link" />
                    {tr("Reading history")}
                  </h2>
                  <span className="muted text-xs">
                    {historyBusy ? "…" : number(readings.length)}
                  </span>
                </div>
                {historyBusy ? (
                  <div className="p-4">
                    <Loading />
                  </div>
                ) : historyError ? (
                  <div className="p-4">
                    <Notice message={historyError} error />
                    <button
                      type="button"
                      className="btn mt-3"
                      onClick={() => setRevision((v) => v + 1)}
                    >
                      {tr("Retry")}
                    </button>
                  </div>
                ) : readings.length === 0 ? (
                  <div className="empty-state">
                    <History size={30} className="mx-auto mb-3 opacity-40" />
                    <p className="text-sm">
                      {tr("No saved readings for this meter.")}
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto p-3 sm:p-0">
                    <table className="w-full text-start text-sm">
                      <thead className="bg-[var(--wameed-bg)]">
                        <tr>
                          {[
                            "Date",
                            "Previous",
                            "Current",
                            "Consumption",
                            "Total",
                          ].map((label) => (
                            <th
                              key={label}
                              className="p-4 text-start text-xs font-semibold muted"
                            >
                              {tr(label)}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {readings.map((r) => (
                          <tr
                            key={r.id}
                            className="border-t border-[var(--wameed-border)]"
                          >
                            <td data-label={tr("Date")} className="p-4">
                              {day(r.reading_date)}
                            </td>
                            <td
                              data-label={tr("Previous")}
                              className="p-4 tabular-nums"
                            >
                              {number(r.previous_reading)}
                            </td>
                            <td
                              data-label={tr("Current")}
                              className="p-4 tabular-nums"
                            >
                              {number(r.current_reading)}
                            </td>
                            <td
                              data-label={tr("Consumption")}
                              className="p-4 tabular-nums"
                            >
                              {number(r.units_consumed)}
                            </td>
                            <td
                              data-label={tr("Total")}
                              className="p-4 font-bold tabular-nums"
                            >
                              {money(r.total_cost)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </QuietSection>
            </div>
          </div>
        </>
      )}
      {showAddMeter && (
        <Modal
          title={tr("Add meter")}
          onClose={() => {
            if (!creatingMeter) {
              resetNewMeter();
              setShowAddMeter(false);
            }
          }}
        >
          <form
            onSubmit={(e) => {
              if (meterWizardStep < 3) {
                e.preventDefault();
                const form = e.currentTarget;
                if (!form.checkValidity()) {
                  form.reportValidity();
                  return;
                }
                setMeterWizardStep((step) => Math.min(3, step + 1));
                return;
              }
              void addMeter(e);
            }}
            className="space-y-5"
          >
            <p className="muted text-sm leading-7">
              {tr(
                "Link the meter to a property to keep its readings and bills together.",
              )}
            </p>

            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2">
                {[
                  { step: 1, label: "Property" },
                  { step: 2, label: "Meter details" },
                  { step: 3, label: "Review" },
                ].map(({ step, label }) => (
                  <div key={step} className="min-w-0 text-center">
                    <div
                      className="mx-auto flex h-8 w-8 items-center justify-center rounded-full border text-xs font-bold transition-all"
                      style={{
                        background:
                          meterWizardStep >= step
                            ? "var(--brand-primary)"
                            : "transparent",
                        color:
                          meterWizardStep >= step
                            ? "var(--brand-on-dark)"
                            : "var(--brand-muted)",
                        borderColor:
                          meterWizardStep >= step
                            ? "var(--brand-primary)"
                            : "var(--wameed-border)",
                      }}
                    >
                      {step}
                    </div>
                    <div
                      className="mt-2 truncate text-xs font-semibold"
                      style={{
                        color:
                          meterWizardStep === step
                            ? "var(--brand-primary)"
                            : "var(--brand-muted)",
                      }}
                    >
                      {tr(label)}
                    </div>
                  </div>
                ))}
              </div>
              <div
                className="h-1.5 overflow-hidden rounded-full"
                style={{ background: "var(--wameed-border)" }}
              >
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${(meterWizardStep / 3) * 100}%`,
                    background: "var(--brand-primary)",
                  }}
                />
              </div>
              <div className="text-xs">
                <span className="muted">
                  {tr("Step")} {meterWizardStep} / 3
                </span>
              </div>
            </div>

            {meterError && <Notice message={meterError} error />}

            {meterWizardStep === 1 && (
              <label className="block text-sm font-bold">
                {tr("Property")}
                <select
                  required
                  className="field"
                  value={newMeter.property_id}
                  disabled={creatingMeter}
                  onChange={(e) =>
                    setNewMeter({ ...newMeter, property_id: e.target.value })
                  }
                >
                  <option value="">{tr("Select property")}</option>
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {meterWizardStep === 2 && (
              <div className="space-y-4">
                <label className="block text-sm font-bold">
                  {tr("Meter type")}
                  <select
                    className="field"
                    value={newMeter.meter_type}
                    disabled={creatingMeter}
                    onChange={(e) =>
                      setNewMeter({ ...newMeter, meter_type: e.target.value })
                    }
                  >
                    {Object.entries(typeLabels).map(([value, label]) => (
                      <option value={value} key={value}>
                        {tr(label)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm font-bold">
                  {tr("Meter number")}
                  <input
                    className="field"
                    required
                    maxLength={50}
                    disabled={creatingMeter}
                    value={newMeter.meter_number}
                    onChange={(e) =>
                      setNewMeter({
                        ...newMeter,
                        meter_number: e.target.value,
                      })
                    }
                  />
                </label>
              </div>
            )}

            {meterWizardStep === 3 && (
              <div
                className="space-y-3 rounded-xl border p-4"
                style={{ borderColor: "var(--wameed-border)" }}
              >
                <h3 className="text-sm font-bold">{tr("Review")}</h3>
                {[
                  {
                    label: "Property",
                    value:
                      properties.find(
                        (p) => String(p.id) === newMeter.property_id,
                      )?.name || "—",
                  },
                  {
                    label: "Meter type",
                    value: tr(typeLabels[newMeter.meter_type] || newMeter.meter_type),
                  },
                  {
                    label: "Meter number",
                    value: newMeter.meter_number.trim() || "—",
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="flex items-start justify-between gap-4 border-b pb-3 last:border-0 last:pb-0"
                    style={{ borderColor: "var(--wameed-border)" }}
                  >
                    <span className="muted text-sm">{tr(item.label)}</span>
                    <span className="text-right text-sm font-semibold">
                      {item.value}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {properties.length === 0 && (
              <p className="muted text-sm">
                {tr(
                  "Add a property first. Every meter must be linked to an existing property.",
                )}
              </p>
            )}

            <div className="flex flex-wrap justify-between gap-2">
              <button
                type="button"
                className="btn"
                disabled={creatingMeter}
                onClick={() => {
                  if (meterWizardStep > 1) {
                    setMeterWizardStep((step) => Math.max(1, step - 1));
                  } else {
                    resetNewMeter();
                    setShowAddMeter(false);
                  }
                }}
              >
                {meterWizardStep === 1 ? tr("Cancel") : tr("Previous")}
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={creatingMeter || properties.length === 0}
              >
                {creatingMeter
                  ? tr("Registering…")
                  : meterWizardStep < 3
                    ? tr("Next")
                    : tr("Register meter")}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}
