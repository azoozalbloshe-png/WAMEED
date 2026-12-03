import { useEffect, useRef, useState, FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Building2,
  MapPin,
  DoorOpen,
  LayoutGrid,
  Users,
  Wrench,
} from "lucide-react";
import AddButton from "../components/platform/AddButton";
import RecordLifecycleActions from "../components/platform/RecordLifecycleActions";
import {
  Loading,
  PageHead,
  Modal,
  Notice,
  money,
} from "../components/platform/UI";
import { useLanguage } from "../contexts/LanguageContext";
import { usePermissions } from "../contexts/PermissionsContext";
import { tr, direction, numberLocale } from "../i18n/runtime";
import {
  PropertyRecord,
  UnitRecord,
  realEstateService,
} from "../services/realEstateService";

const unitStatuses = [
  { value: "all", label: "All", icon: LayoutGrid },
  { value: "occupied", label: "Occupied units", icon: Users },
  { value: "available", label: "Vacant units", icon: DoorOpen },
  { value: "maintenance", label: "Maintenance", icon: Wrench },
] as const;

type UnitStatus = (typeof unitStatuses)[number]["value"];

const unitStatusTones = {
  all: {
    color: "var(--text-primary)",
    background: "rgba(128,148,170,.09)",
    active: "rgba(128,148,170,.20)",
    border: "rgba(128,148,170,.32)",
  },
  occupied: {
    color: "#1B5795",
    background: "rgba(27,87,149,.09)",
    active: "rgba(27,87,149,.19)",
    border: "rgba(27,87,149,.32)",
  },
  available: {
    color: "#1685A2",
    background: "rgba(22,133,162,.09)",
    active: "rgba(22,133,162,.19)",
    border: "rgba(22,133,162,.32)",
  },
  maintenance: {
    color: "#B7791F",
    background: "rgba(217,145,35,.09)",
    active: "rgba(217,145,35,.19)",
    border: "rgba(217,145,35,.32)",
  },
} as const;

function isUnitStatus(value: string): value is UnitStatus {
  return unitStatuses.some((item) => item.value === value);
}
const initial = {
  name: "",
  description: "",
  property_type: "apartment",
  address: "",
  city: "",
  area: "",
  total_units: "0",
  monthly_rent: "0",
};
export default function Properties() {
  useLanguage();
  const { can, loading: permissionsLoading } = usePermissions();
  const [params, setParams] = useSearchParams();
  const createRequested = params.get("action") === "create";
  const archived = params.get("archived") === "true";
  const city = params.get("city") || "";
  const rawUnitStatus = params.get("unit_status") || "all";
  const selectedUnitStatus: UnitStatus = isUnitStatus(rawUnitStatus)
    ? rawUnitStatus
    : "all";

  function setArchived(value: boolean) {
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value) next.set("archived", "true");
      else next.delete("archived");
      next.delete("city");
      next.delete("unit_status");
      return next;
    }, { replace: true });
  }

  function setCity(value: string) {
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value) next.set("city", value);
      else next.delete("city");
      return next;
    }, { replace: true });
  }
  const [items, setItems] = useState<PropertyRecord[]>([]);
  const [unitItems, setUnitItems] = useState<UnitRecord[]>([]);
  const [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [saveError, setSaveError] = useState("");
  const [form, setForm] = useState(() => {
    try {
      const draft = localStorage.getItem("wameed-property-draft");
      return draft ? { ...initial, ...JSON.parse(draft) } : initial;
    } catch {
      return initial;
    }
  });
  const [open, setOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState(1);
  const [busy, setBusy] = useState(false);
  const version = useRef(0);

  useEffect(() => {
    if (open) {
      localStorage.setItem("wameed-property-draft", JSON.stringify(form));
    }
  }, [form, open]);

  useEffect(() => {
    if (!createRequested || permissionsLoading) return;

    if (can("properties", "create")) {
      setArchived(false);
      setForm(initial);
      localStorage.removeItem("wameed-property-draft");
      setSaveError("");
      setWizardStep(1);
      setOpen(true);
    }

    const next = new URLSearchParams(params);
    next.delete("action");
    setParams(next, { replace: true });
  }, [createRequested, permissionsLoading, can, params, setParams]);
  async function load() {
    const request = ++version.current;
    setError("");
    try {
      const [rows, units] = await Promise.all([
        archived
          ? realEstateService.getArchivedProperties()
          : realEstateService.getProperties(),
        archived
          ? Promise.resolve([] as UnitRecord[])
          : realEstateService.getUnits(),
      ]);
      if (request === version.current) {
        setItems(rows);
        setUnitItems(units);
      }
    } catch (e: any) {
      if (request === version.current)
        setError(e?.response?.data?.detail || tr("Unable to load properties."));
    } finally {
      if (request === version.current) setLoading(false);
    }
  }
  useEffect(() => {
    setLoading(true);
    void load();
    return () => {
      ++version.current;
    };
  }, [archived]);
  function nextWizardStep() {
    if (wizardStep === 1 && form.name.trim().length < 2) {
      setSaveError(tr("Property name") + ": " + tr("Required"));
      return;
    }
    setSaveError("");
    setWizardStep((step) => Math.min(4, step + 1));
  }

  function previousWizardStep() {
    setSaveError("");
    setWizardStep((step) => Math.max(1, step - 1));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();

    // Enter advances the wizard instead of saving prematurely.
    if (wizardStep < 4) {
      nextWizardStep();
      return;
    }

    // Final validation before creating the property.
    if (form.name.trim().length < 2) {
      setWizardStep(1);
      setSaveError(tr("Property name") + ": " + tr("Required"));
      return;
    }

    if (busy) return;

    setBusy(true);
    setSaveError("");
    try {
      await realEstateService.createProperty({
        ...form,
        total_units: Number(form.total_units),
        monthly_rent: Number(form.monthly_rent),
      });
      setForm(initial);
      localStorage.removeItem("wameed-property-draft");
      setWizardStep(1);
      setOpen(false);
      setCity("");
      if (archived) setArchived(false);
      else await load();
    } catch (e: any) {
      setSaveError(
        e?.response?.data?.detail || tr("Unable to save the property."),
      );
    } finally {
      setBusy(false);
    }
  }
  const cityPropertyIds = new Set(
    items.filter((p) => !city || p.city === city).map((p) => p.id),
  );

  const unitCounts = {
    all: unitItems.filter((unit) => cityPropertyIds.has(unit.property_id)).length,
    occupied: unitItems.filter(
      (unit) => cityPropertyIds.has(unit.property_id) && unit.status === "occupied",
    ).length,
    available: unitItems.filter(
      (unit) => cityPropertyIds.has(unit.property_id) && unit.status === "available",
    ).length,
    maintenance: unitItems.filter(
      (unit) => cityPropertyIds.has(unit.property_id) && unit.status === "maintenance",
    ).length,
  };

  const matchingPropertyIds =
    selectedUnitStatus === "all"
      ? null
      : new Set(
          unitItems
            .filter(
              (unit) =>
                unit.status === selectedUnitStatus &&
                cityPropertyIds.has(unit.property_id),
            )
            .map((unit) => unit.property_id),
        );

  const visible = items.filter(
    (p) =>
      (!city || p.city === city) &&
      (!matchingPropertyIds || matchingPropertyIds.has(p.id)),
  );
  return (
    <div
      dir={direction()}
      className="property-workspace mx-auto max-w-7xl space-y-5"
    >
      <PageHead
        icon={Building2}
        title={tr(archived ? "Archived properties" : "Properties")}
      >
        {can("properties", "create") && (
          <AddButton
            onClick={() => {
              setForm(initial);
              localStorage.removeItem("wameed-property-draft");
              setSaveError("");
              setWizardStep(1);
              setOpen(true);
            }}
          >
            {tr("Add property")}
          </AddButton>
        )}
      </PageHead>
      {!archived && (
        <div className="flex flex-wrap gap-2">
          {unitStatuses.map((item) => {
            const Icon = item.icon;
            const active = selectedUnitStatus === item.value;
            const tone = unitStatusTones[item.value];

            return (
              <button
                key={item.value}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setParams((current) => {
                    const next = new URLSearchParams(current);
                    if (active || item.value === "all") {
                      next.delete("unit_status");
                    } else {
                      next.set("unit_status", item.value);
                    }
                    return next;
                  }, { replace: true });
                }}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold transition cursor-pointer"
                style={{
                  color: tone.color,
                  backgroundColor: active ? tone.active : tone.background,
                  borderColor: tone.border,
                  boxShadow: active ? `inset 0 0 0 1px ${tone.border}` : "none",
                  opacity: active ? 1 : 0.88,
                }}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{tr(item.label)}</span>
                <span
                  className="min-w-6 rounded-full px-1.5 py-0.5 text-center text-xs font-black tabular-nums"
                  style={{
                    backgroundColor: active
                      ? "rgba(255,255,255,.62)"
                      : "rgba(128,148,170,.13)",
                  }}
                >
                  {unitCounts[item.value].toLocaleString(numberLocale())}
                </span>
              </button>
            );
          })}
        </div>
      )}
      <Notice message={tr(error)} error />
      <div className="text-sm">
        <p role="status" className="muted">
          {loading
            ? tr("Loading…")
            : `${tr("Properties shown")}: ${visible.length.toLocaleString(numberLocale())}`}
        </p>
      </div>
      {loading ? (
        <Loading />
      ) : !error && visible.length === 0 ? (
        <div className="panel space-y-2 p-8 text-center">
          <Building2 className="mx-auto muted" size={26} />
          <p className="font-bold">
            {tr(
              items.length
                ? "No properties match your search."
                : archived
                  ? "No archived properties."
                  : "No properties registered yet.",
            )}
          </p>
          <p className="text-sm muted">
            {tr(
              items.length
                ? "Try another name or clear the filters."
                : archived
                  ? "Archived records will appear here."
                  : "Add your first property to start organizing its units.",
            )}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((p) => (
            <article
              key={p.id}
              className="panel property-record flex items-center gap-1 pe-2"
            >
              <Link
                to={`/properties/${p.id}`}
                className="property-record-link grid min-w-0 flex-1 gap-4 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:p-5"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span className="property-record-icon flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
                    <Building2 size={20} />
                  </span>
                  <div className="min-w-0 space-y-1">
                    <h2 className="break-words font-black">{p.name}</h2>
                    <p className="muted flex items-start gap-1 text-xs leading-5">
                      <MapPin
                        size={13}
                        className="mt-0.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="break-words">
                        {[p.city, p.address].filter(Boolean).join(" · ") ||
                          tr("Location not specified")}
                      </span>
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4 text-sm sm:gap-7">
                  <div>
                    <span className="muted block text-xs">{tr("Units")}</span>
                    <strong className="mt-1 block break-words">
                      {p.total_units.toLocaleString(numberLocale())}
                    </strong>
                  </div>
                  <div>
                    <span className="muted block text-xs">
                      {tr("Monthly rent")}
                    </span>
                    <strong className="mt-1 block break-words">
                      {money(p.monthly_rent || 0)}
                    </strong>
                  </div>
                </div>
                <span className="sr-only">{tr("View property & units")}</span>
              </Link>
              <div className="flex shrink-0 flex-col items-center gap-1">
                <RecordLifecycleActions
                  compact
                  resource="properties"
                  id={p.id}
                  name={p.name}
                  archived={!!p.archived_at}
                  onChanged={() => {
                    void load();
                  }}
                  onDeleted={() => {
                    void load();
                  }}
                />
              </div>
            </article>
          ))}
        </div>
      )}
      {error && !loading && (
        <button
          className="btn"
          onClick={() => {
            setLoading(true);
            void load();
          }}
        >
          {tr("Retry")}
        </button>
      )}
      {open && (
        <Modal
          title={tr("Add property")}
          onClose={() => {
            if (!busy) {
              setForm(initial);
              localStorage.removeItem("wameed-property-draft");
              setSaveError("");
              setWizardStep(1);
              setOpen(false);
            }
          }}
          className="property-create-modal"
        >
          <form onSubmit={submit} className="space-y-5">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-bold">{tr("Add property")}</span>
                <span className="text-sm font-bold text-[var(--brand-primary)]">
                  {wizardStep} / 4
                </span>
              </div>

              <div className="grid grid-cols-4 gap-1.5 sm:gap-3">
                {[
                  "Property name",
                  "Address",
                  "Additional details",
                  "Review",
                ].map((label, index) => {
                  const step = index + 1;
                  const completed = wizardStep >= step;
                  const current = wizardStep === step;

                  return (
                    <div
                      key={label}
                      className="flex min-w-0 flex-col items-center gap-2"
                      aria-current={current ? "step" : undefined}
                    >
                      <div
                        className="h-1.5 w-full rounded-full transition-colors duration-300"
                        style={{
                          backgroundColor: completed
                            ? "var(--brand-primary)"
                            : "var(--wameed-border)",
                        }}
                      />
                      <span
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-black transition-all duration-300"
                        style={{
                          backgroundColor: completed
                            ? "var(--brand-primary)"
                            : "var(--wameed-border)",
                          color: completed
                            ? "var(--property-step-number-color)"
                            : "var(--brand-muted)",
                          outline: current
                            ? "2px solid var(--brand-primary)"
                            : "none",
                          outlineOffset: "2px",
                        }}
                      >
                        {step}
                      </span>
                      <span
                        className="w-full min-w-0 whitespace-normal break-words text-center text-[9px] font-bold leading-4 sm:text-xs"
                        style={{
                          color: current
                            ? "var(--brand-primary)"
                            : "var(--brand-muted)",
                        }}
                      >
                        {tr(label)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

  <Notice message={tr(saveError)} error />

  {wizardStep === 1 && (
    <div className="space-y-4">
      <label className="block space-y-2 text-sm font-bold">
        <span>{tr("Property name")}</span>
        <input
          autoFocus
          className="field w-full"
          value={form.name}
          placeholder={tr("Property name")}
          onChange={(e) => {
            setForm({ ...form, name: e.target.value });
            setSaveError("");
          }}
        />
      </label>

      <label className="block space-y-2 text-sm font-bold">
        <span>{tr("Property type")}</span>
        <select
          className="field w-full"
          value={form.property_type}
          onChange={(e) => setForm({ ...form, property_type: e.target.value })}
        >
          {[
            ["apartment", "Apartments"],
            ["villa", "Villa"],
            ["townhouse", "Townhouse"],
            ["commercial", "Commercial"],
          ].map(([value, label]) => (
            <option key={value} value={value}>{tr(label)}</option>
          ))}
        </select>
      </label>
    </div>
  )}

  {wizardStep === 2 && (
    <div className="space-y-4">
      {[
        ["city", "City"],
        ["area", "Area"],
        ["address", "Address"],
      ].map(([key, label]) => (
        <label key={key} className="block space-y-2 text-sm font-bold">
          <span>{tr(label)}</span>
          <input
            className="field w-full"
            value={form[key as keyof typeof form]}
            onChange={(e) => setForm({ ...form, [key]: e.target.value })}
          />
        </label>
      ))}
    </div>
  )}

  {wizardStep === 3 && (
    <div className="space-y-4">
      <label className="block space-y-2 text-sm font-bold">
        <span>{tr("Number of units")}</span>
        <input
          className="field w-full"
          type="number"
          min="0"
          step="1"
          value={form.total_units}
          onChange={(e) => setForm({ ...form, total_units: e.target.value })}
        />
      </label>

      <label className="block space-y-2 text-sm font-bold">
        <span>{tr("Monthly rent")}</span>
        <input
          className="field w-full"
          type="number"
          min="0"
          step="0.01"
          value={form.monthly_rent}
          onChange={(e) => setForm({ ...form, monthly_rent: e.target.value })}
        />
      </label>

      <label className="block space-y-2 text-sm font-bold">
        <span>{tr("Description")}</span>
        <textarea
          className="field w-full"
          rows={4}
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
        />
      </label>
    </div>
  )}

  {wizardStep === 4 && (
    <div className="space-y-3 rounded-xl border border-[var(--wameed-border)] p-4">
      <p className="text-sm font-bold">{tr("Review")}</p>
      {[
        [tr("Property name"), form.name],
        [tr("Property type"), form.property_type],
        [tr("City"), form.city],
        [tr("Area"), form.area],
        [tr("Address"), form.address],
        [tr("Number of units"), form.total_units],
        [tr("Monthly rent"), form.monthly_rent],
        [tr("Description"), form.description],
      ].map(([label, value]) => (
        <div key={label} className="flex flex-col gap-1 border-b border-[var(--wameed-border)] pb-2 last:border-0">
          <span className="text-xs text-[var(--brand-muted)]">{label}</span>
          <span className="break-words text-sm font-semibold">{value || "—"}</span>
        </div>
      ))}
    </div>
  )}

  <div className="flex flex-wrap gap-2 border-t border-[var(--wameed-border)] pt-4">
    {wizardStep > 1 && (
      <button
        type="button"
        className="btn"
        disabled={busy}
        onClick={previousWizardStep}
      >
        {tr("Previous")}
      </button>
    )}

    {wizardStep < 4 ? (
      <button
        type="button"
        className="btn btn-primary flex-1"
        disabled={busy}
        onClick={nextWizardStep}
      >
        {tr("Next")}
      </button>
    ) : (
      <button
        type="submit"
        className="btn btn-primary flex-1"
        disabled={busy}
      >
        {tr(busy ? "Saving…" : "Save property")}
      </button>
    )}

    <button
      type="button"
      className="btn"
      disabled={busy}
      onClick={() => {
        setForm(initial);
        localStorage.removeItem("wameed-property-draft");
        setSaveError("");
        setWizardStep(1);
        setOpen(false);
      }}
    >
      {tr("Cancel")}
    </button>
  </div>
</form>
        </Modal>
      )}
    </div>
  );
}
