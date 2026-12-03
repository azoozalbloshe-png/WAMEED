import { currentLanguage } from "../i18n/runtime";
import { useLanguage as useUiLanguage } from "../contexts/LanguageContext";
import { tr, direction } from "../i18n/runtime";
import { useEffect, useRef, useState } from "react";
import Pagination from "../components/platform/Pagination";
import type { PageSize } from "../components/platform/Pagination";
import { useSearchParams } from "react-router-dom";
import { CalendarDays, Download, FileDown, Printer } from "lucide-react";
import {
  platform,
  Range,
  initialRange,
  rangeQuery,
  base,
  download,
} from "../services/platform";
import api from "../services/api";
import {
  useData,
  Notice,
  Empty,
  Loading,
  errorText,
  money as formatMoney,
} from "../components/platform/UI";

const latinDigits = (value: unknown) =>
  String(value ?? "").replace(/[٠-٩۰-۹]/g, (digit) => {
    const base = digit >= "۰" ? 0x06f0 : 0x0660;
    return String.fromCharCode(digit.charCodeAt(0) - base + 48);
  });

const money = (value: number) => latinDigits(formatMoney(value));

const isoToDisplayDate = (value: string) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : value;
};

const displayDateToIso = (value: string) => {
  const normalized = latinDigits(value).trim();
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(normalized);
  if (!match) return "";

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (year < 1000 || month < 1 || month > 12 || day < 1) return "";

  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) return "";

  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
};


export default function ReportCenter() {
  useUiLanguage();
  const [params, setParams] = useSearchParams();
  const [busy, setBusy] = useState(false),
    [failure, setFailure] = useState(""),
    [page, setPage] = useState(1),
    [pageSize, setPageSize] = useState<PageSize>(20);

  const [dateDraft, setDateDraft] = useState({
    start: isoToDisplayDate(params.get("start") || ""),
    end: isoToDisplayDate(params.get("end") || ""),
  });

  const datePickerStartRef = useRef<HTMLInputElement | null>(null);
  const datePickerEndRef = useRef<HTMLInputElement | null>(null);

  const kind = params.get("kind") || "monthly";
  const preset = params.get("preset") || initialRange.preset;
  const range: Range = {
    ...initialRange,
    preset,
    start: preset === "custom" ? params.get("start") || "" : "",
    end: preset === "custom" ? params.get("end") || "" : "",
    property_id: params.get("property_id") || "",
    status: params.get("status") || "",
    category: params.get("category") || "",
  };

  const rangeError =
    preset === "custom" &&
    (!range.start || !range.end || range.start > range.end)
      ? tr("Select a valid start and end date.")
      : "";

  const { data, error, loading, refresh } = useData(
    () => rangeError ? Promise.resolve(null) : platform.report(kind, range),
    [kind, JSON.stringify(range), rangeError],
  );

  const reportRows: any[] = Array.isArray(data?.rows) ? data.rows : [];

  const sumField = (field: string) =>
    reportRows.reduce((total, row) => total + (Number(row[field]) || 0), 0);

  const countStatus = (status: string) =>
    reportRows.filter((row) => row.status === status).length;

  const summaryItems: { label: string; value: string }[] = [];

  if (["monthly", "annual", "revenue", "performance"].includes(kind)) {
    summaryItems.push(
      { label: tr("Revenue"), value: money(sumField("revenue")) },
      { label: tr("Collections"), value: money(sumField("collections")) },
      { label: tr("Expenses"), value: money(sumField("expenses")) },
      { label: tr("Net income"), value: money(sumField("net_income")) },
      { label: tr("Net cash"), value: money(sumField("cash_net")) },
    );
  } else if (kind === "expenses" || kind === "collections") {
    summaryItems.push(
      { label: tr("Records"), value: reportRows.length.toLocaleString("en-SA") },
      { label: tr("Total"), value: money(sumField("amount")) },
    );
  } else if (kind === "overdue") {
    summaryItems.push(
      { label: tr("Records"), value: reportRows.length.toLocaleString("en-SA") },
      { label: tr("Outstanding"), value: money(sumField("outstanding")) },
    );
  } else if (kind === "contracts") {
    summaryItems.push(
      { label: tr("Contracts"), value: reportRows.length.toLocaleString("en-SA") },
      { label: tr("Active"), value: countStatus("active").toLocaleString("en-SA") },
      { label: tr("Expiring"), value: countStatus("expiring").toLocaleString("en-SA") },
      { label: tr("Upcoming"), value: countStatus("upcoming").toLocaleString("en-SA") },
      { label: tr("Expired"), value: countStatus("expired").toLocaleString("en-SA") },
    );
  } else if (kind === "properties") {
    summaryItems.push(
      { label: tr("Records"), value: reportRows.length.toLocaleString("en-SA") },
      { label: tr("Total"), value: sumField("units").toLocaleString("en-SA") },
      { label: tr("Registered units"), value: sumField("registered_units").toLocaleString("en-SA") },
      { label: tr("Occupied"), value: sumField("occupied").toLocaleString("en-SA") },
    );
  }


  const preferredPrimaryLabel =
    kind === "overdue" ? tr("Outstanding") :
    ["monthly", "annual", "revenue", "performance"].includes(kind) ? tr("Net income") :
    kind === "properties" ? tr("Occupied") :
    kind === "contracts" ? tr("Active") :
    tr("Total");

  const primarySummary =
    summaryItems.find((item) => item.label === preferredPrimaryLabel) ||
    summaryItems[0];
  const secondarySummary = primarySummary
    ? summaryItems.filter((item) => item !== primarySummary)
    : summaryItems;

  const reportFilterItems: { label: string; value: string }[] = [];
  if (range.status) {
    reportFilterItems.push({ label: tr("Status"), value: tr(range.status) });
  }
  if (range.category) {
    reportFilterItems.push({ label: tr("Category"), value: tr(range.category) });
  }

  const detailTotalKinds = ["expenses", "collections", "overdue"];
  const totalFields = kind === "overdue"
    ? ["amount", "outstanding"]
    : ["amount"];

  useEffect(() => {
    setPage(1);
  }, [params]);

  useEffect(() => {
    setDateDraft({
      start: data?.start ? isoToDisplayDate(String(data.start).slice(0, 10)) : "",
      end: data?.end ? isoToDisplayDate(String(data.end).slice(0, 10)) : "",
    });
  }, [data?.start, data?.end]);

  function applyDateRange() {
    const start = displayDateToIso(dateDraft.start);
    const end = displayDateToIso(dateDraft.end);

    if (!start || !end || start > end) {
      setFailure(tr("Select a valid start and end date."));
      return;
    }

    setFailure("");
    const next = new URLSearchParams(params);
    next.set("preset", "custom");
    next.set("start", start);
    next.set("end", end);
    setParams(next);
  }
  async function excel() {
    if (rangeError) {
      setFailure(rangeError);
      return;
    }
    setBusy(true);
    setFailure("");
    try {
      const blob = await api.get<Blob>(
        `${base}/reports/export.xlsx?kind=${kind}&${rangeQuery(range)}&language=${currentLanguage()}`,
        { responseType: "blob" },
      );
      download(
        blob,
        `WAMEED-${kind}-${data?.start || ""}-${data?.end || ""}.xlsx`,
      );
    } catch (e) {
      setFailure(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  function print() {
    if (!data) return;
    window.print();
  }


  const formatPrintDate = (value: unknown, withTime = false) => {
    if (!value) return "";
    const raw = String(value);
    const date = new Date(/^\\d{4}-\\d{2}-\\d{2}$/.test(raw) ? `${raw}T00:00:00` : raw);
    if (Number.isNaN(date.getTime())) return raw;

    const locale = currentLanguage() === "ar"
      ? "ar-SA-u-ca-gregory-nu-latn"
      : "en-GB";

    return new Intl.DateTimeFormat(locale, {
      calendar: "gregory",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
    }).format(date);
  };

  const formatReportCell = (key: string, value: unknown) => {
    const financialFields = [
      "amount", "outstanding", "revenue", "collections",
      "expenses", "net_income", "cash_net",
    ];

    if (financialFields.includes(key)) {
      const numericValue =
        value == null || value === "" ? 0 : Number(value);

      return Number.isFinite(numericValue)
        ? money(numericValue)
        : money(0);
    }

    if (value == null || value === "") return "—";

    if (key === "period") {
      const periodValue = String(value);

      const monthly = periodValue.match(/^(\d{4})-(\d{2})$/);
      const annual = periodValue.match(/^(\d{4})$/);

      if (monthly) {
        const year = Number(monthly[1]);
        const month = Number(monthly[2]);

        if (month >= 1 && month <= 12) {
          const lastDay = new Date(year, month, 0).getDate();
          const startDate = `${monthly[1]}-${monthly[2]}-01`;
          const endDate = `${monthly[1]}-${monthly[2]}-${String(lastDay).padStart(2, "0")}`;

          return `${latinDigits(formatPrintDate(startDate))} – ${latinDigits(formatPrintDate(endDate))}`;
        }
      }

      if (annual) {
        const year = annual[1];
        return `${latinDigits(formatPrintDate(`${year}-01-01`))} – ${latinDigits(formatPrintDate(`${year}-12-31`))}`;
      }

      return latinDigits(periodValue);
    }

    if (["date", "start", "end"].includes(key)) {
      return latinDigits(formatPrintDate(value));
    }

    if (typeof value === "number") {
      return latinDigits(value.toLocaleString("en-SA", {
        maximumFractionDigits: 2,
      }));
    }

    const statusLabels: Record<string, string> = {
      active: "Active",
      upcoming: "Upcoming",
      expiring: "Expiring",
      expired: "Expired",
      inactive: "Inactive",
      cancelled: "Cancelled",
    };

    const text = String(value);
    return latinDigits(statusLabels[text] ? tr(statusLabels[text]) : text);
  };

  return (
    <section
      className="quiet-workspace report-center mx-auto max-w-7xl space-y-5"
      dir={direction()}
    >

      <Notice message={error || failure || rangeError} error />
      {error && (
        <button className="btn" onClick={refresh}>
          {" "}
          {tr("Retry")}{" "}
        </button>
      )}
      {loading ? (
        <Loading />
      ) : (
        data && (
          <article className="panel report-paper report-sheet p-5 sm:p-7">
            <header className="report-hero">
              <div className="report-print-heading" dir={direction()}>
                <div className="report-print-brand">
    <img src="/wameed.svg" alt="" />
    <strong>وميض</strong>
  </div>
                <div className="report-print-title-block">
                  <h1>{tr(data.title)}</h1>
                  {!["all properties", "كل العقارات"].includes(String(data.property_name || "").trim().toLowerCase()) && (
      <p className="report-print-property">{tr(data.property_name)}</p>
    )}
                  <p className="report-print-period">
                    {latinDigits(formatPrintDate(data.start))} — {latinDigits(formatPrintDate(data.end))}
                  </p>
                  {reportFilterItems.length > 0 && (
                    <p className="report-print-filters">
                      {tr("Applied filters")}:{" "}
                      {reportFilterItems.map((item) => `${item.label}: ${item.value}`).join(" · ")}
                    </p>
                  )}
                </div>
                <div className="report-print-meta">
                  <span>{tr("عدد السجلات")}</span>
                  <strong>{latinDigits(Number(data.count || 0).toLocaleString("en-SA"))}</strong>
                  {data.generated_at && (
                    <small>
                      {tr("تاريخ الإصدار")}: {latinDigits(formatPrintDate(data.generated_at, true))}
                    </small>
                  )}
                </div>
              </div>
              <div className="report-toolbar">
                <div className="report-toolbar-actions">
                  <div className="report-date-panel no-print">
                    <label className="report-period-label">
                      {tr("Time period")}
                      <select
                        className="report-period-select"
                        defaultValue=""
                        onChange={(event) => {
                          const now = new Date();
                          const year = now.getFullYear();
                          const month = now.getMonth();
                          const pad = (value: number) => String(value).padStart(2, "0");
                          const format = (date: Date) =>
                            `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

                          let start: Date;
                          let end: Date;

                          switch (event.target.value) {
                            case "current-month":
                              start = new Date(year, month, 1);
                              end = new Date(year, month + 1, 0);
                              break;
                            case "previous-month":
                              start = new Date(year, month - 1, 1);
                              end = new Date(year, month, 0);
                              break;
                            case "current-year":
                              start = new Date(year, 0, 1);
                              end = new Date(year, 11, 31);
                              break;
                            case "previous-year":
                              start = new Date(year - 1, 0, 1);
                              end = new Date(year - 1, 11, 31);
                              break;
                            default:
                              return;
                          }

                          setDateDraft({
                            start: isoToDisplayDate(format(start)),
                            end: isoToDisplayDate(format(end)),
                          });
                        }}
                      >
                        <option value="">{tr("Choose period")}</option>
                        <option value="current-month">{tr("Current month")}</option>
                        <option value="previous-month">{tr("Previous month")}</option>
                        <option value="current-year">{tr("Current year")}</option>
                        <option value="previous-year">{tr("Previous year")}</option>
                      </select>
                    </label>
                    <div className="report-date-fields">
                    <label className="report-date-label">
                      {tr("From")}
                      <span className="report-date-input-row">
                        <input
                          type="text"
                          dir="ltr"
                          inputMode="numeric"
                          autoComplete="off"
                          maxLength={10}
                          placeholder="DD/MM/YYYY"
                          value={dateDraft.start}
                          onChange={(event) =>
                            setDateDraft((current) => ({ ...current, start: event.target.value }))
                          }
                          className="report-date-input"
                          aria-label={tr("From")}
                        />
                        <button
                          type="button"
                          className="report-date-picker-button"
                          aria-label={tr("Choose start date")}
                          title={tr("Choose date")}
                          onClick={() => {
                            const picker = datePickerStartRef.current;
                            if (!picker) return;
                            if (typeof picker.showPicker === "function") picker.showPicker();
                            else picker.click();
                          }}
                        >
                          <CalendarDays size={16} strokeWidth={1.8} />
                        </button>
                        <input
                          ref={datePickerStartRef}
                          className="report-date-native-picker"
                          type="date"
                          tabIndex={-1}
                          aria-hidden="true"
                          value={displayDateToIso(dateDraft.start)}
                          onChange={(event) =>
                            setDateDraft((current) => ({
                              ...current,
                              start: isoToDisplayDate(event.target.value),
                            }))
                          }
                        />
                      </span>
                    </label>
                    <label className="report-date-label">
                      {tr("To")}
                      <span className="report-date-input-row">
                        <input
                          type="text"
                          dir="ltr"
                          inputMode="numeric"
                          autoComplete="off"
                          maxLength={10}
                          placeholder="DD/MM/YYYY"
                          value={dateDraft.end}
                          onChange={(event) =>
                            setDateDraft((current) => ({ ...current, end: event.target.value }))
                          }
                          className="report-date-input"
                          aria-label={tr("To")}
                        />
                        <button
                          type="button"
                          className="report-date-picker-button"
                          aria-label={tr("Choose end date")}
                          title={tr("Choose date")}
                          onClick={() => {
                            const picker = datePickerEndRef.current;
                            if (!picker) return;
                            if (typeof picker.showPicker === "function") picker.showPicker();
                            else picker.click();
                          }}
                        >
                          <CalendarDays size={16} strokeWidth={1.8} />
                        </button>
                        <input
                          ref={datePickerEndRef}
                          className="report-date-native-picker"
                          type="date"
                          tabIndex={-1}
                          aria-hidden="true"
                          value={displayDateToIso(dateDraft.end)}
                          onChange={(event) =>
                            setDateDraft((current) => ({
                              ...current,
                              end: isoToDisplayDate(event.target.value),
                            }))
                          }
                        />
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={applyDateRange}
                      className="report-date-apply"
                    >
                      {tr("Apply")}
                    </button>
                  </div>
                </div>
                </div>

                <div className="report-export-stack">
                  <div className="quiet-export-actions">
                    <button
                      type="button"
                      disabled={loading || !data}
                      onClick={() => print()}
                      title={tr("Export PDF")}
                      aria-label={tr("Export PDF")}
                    >
                      <FileDown size={17} />
                      <span>{tr("PDF")}</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy || loading || !data}
                      onClick={() => void excel()}
                      title={tr("Export Excel")}
                      aria-label={tr("Export Excel")}
                    >
                      <Download size={17} />
                      <span>{busy ? tr("Exporting…") : tr("Excel")}</span>
                    </button>
                    <button
                      type="button"
                      disabled={loading || !data}
                      onClick={() => print()}
                      title={tr("Print")}
                      aria-label={tr("Print")}
                    >
                      <Printer size={17} />
                      <span>{tr("Print")}</span>
                    </button>
                  </div>
                  <div className="report-record-count">
                    <span>{tr("Records")}:</span>
                    <strong>{latinDigits(Number(data.count || 0).toLocaleString("en-SA"))}</strong>
                  </div>
                </div>
              </div>

            </header>
            {summaryItems.length > 0 && (
              <section className="report-insights">
                {primarySummary && (
                  <div className="report-primary-metric">
                    <span className="report-primary-label">{primarySummary.label}</span>
                    <strong className="report-primary-value">{primarySummary.value}</strong>
                    <span className="report-primary-caption">{tr(data.title)}</span>
                  </div>
                )}
                {secondarySummary.length > 0 && (
                  <div className="report-secondary-metrics">
                    {secondarySummary.map((item) => (
                      <div key={item.label} className="report-secondary-card">
                        <span>{item.label}</span>
                        <strong>{item.value}</strong>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
            {data.rows.length === 0 ? (
              <Empty>{tr("No records match the selected filters.")}</Empty>
            ) : (
              <div className="report-table-wrap">
                <table className="report-data-table w-full text-start text-sm">
                  <thead>
                    <tr>
                      {data.columns.map((c: any) => (
                        <th key={c.key} className="report-table-heading p-3">
                          {tr(c.label)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {reportRows.map((row: any, i: number) => (
                      <tr
                        className={`border-t ${i < (page - 1) * pageSize || i >= page * pageSize ? "print-only-row" : ""}`}
                        key={i}
                      >
                        {data.columns.map((c: any) => (
                          <td className="report-table-cell p-3" key={c.key}>
                            {formatReportCell(c.key, row[c.key])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                  {detailTotalKinds.includes(kind) && (
                    <tfoot>
                      <tr className="report-table-total-row">
                        {data.columns.map((column: any, index: number) => (
                          <td className="report-table-cell" key={column.key}>
                            {index === 0
                              ? tr("Total")
                              : totalFields.includes(column.key)
                                ? money(sumField(column.key))
                                : ""}
                          </td>
                        ))}
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            )}
            <div className="no-print">
              <Pagination
                page={page}
                pageSize={pageSize}
                total={reportRows.length}
                loading={loading}
                onPageChange={setPage}
                onPageSizeChange={(size) => {
                  setPageSize(size);
                  setPage(1);
                }}
              />
            </div>
            <footer className="report-paper-footer mt-6 border-t pt-4 text-xs leading-7 muted">
              <p>{tr(data.basis)}</p>
                          <p className="no-print mt-2">
                {" "}
                {tr(
                  "PDF / Print opens print preview. Choose Save as PDF for a formatted copy of all pages.",
                )}{" "}
              </p>
            </footer>
          </article>
        )
      )}
    </section>
  );
}
