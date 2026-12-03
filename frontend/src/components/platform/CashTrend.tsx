import { useState } from "react";
import { useLanguage } from "../../contexts/LanguageContext";
import { dateLocale, tr } from "../../i18n/runtime";
import { platform, initialRange } from "../../services/platform";
import {
  realEstateService,
  type RentPaymentRecord,
  type PropertyExpenseRecord,
} from "../../services/realEstateService";
import { Loading, Notice, money, useData } from "./UI";

type Point = { label: string; detailLabel: string; collections: number; expenses: number };
type AnalyticsMonth = {
  month: string;
  collections: number;
  expenses: number;
};
type ChartPayload = { points: Point[] };

const dateKey = (value: Date) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Riyadh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(value);
  const get = (type: string) =>
    parts.find((part) => part.type === type)?.value || "";
  return `${get("year")}-${get("month")}-${get("day")}`;
};

const monthLabel = (value: string) =>
  new Intl.DateTimeFormat(dateLocale(), {
    month: "short",
    timeZone: "Asia/Riyadh",
  }).format(new Date(`${value}-01T12:00:00+03:00`));

function dailyPoints(
  payments: RentPaymentRecord[],
  expenses: PropertyExpenseRecord[],
  today: string,
): ChartPayload {
  const [year, month] = today.split("-").map(Number);
  const monthKey = `${year}-${String(month).padStart(2, "0")}`;
  const totals = new Map<string, { collections: number; expenses: number }>();

  for (let day = 1; day <= Number(today.slice(8, 10)); day += 1) {
    const key = `${monthKey}-${String(day).padStart(2, "0")}`;
    totals.set(key, { collections: 0, expenses: 0 });
  }

  for (const payment of payments) {
    const key = dateKey(new Date(payment.paid_at));
    const row = totals.get(key);
    if (row) row.collections += Number(payment.amount || 0);
  }

  for (const expense of expenses) {
    const key = dateKey(new Date(expense.spent_at));
    const row = totals.get(key);
    if (row) row.expenses += Number(expense.amount || 0);
  }

  return {
    points: Array.from(totals.entries()).map(([key, value]) => ({
      label: String(Number(key.slice(8, 10))),
      detailLabel: new Intl.DateTimeFormat(dateLocale(), {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "Asia/Riyadh",
      }).format(new Date(`${key}T12:00:00+03:00`)),
      ...value,
    })),
  };
}

function monthlyPoints(months: AnalyticsMonth[]): ChartPayload {
  return {
    points: months.map((row) => ({
      label: monthLabel(row.month),
      detailLabel: new Intl.DateTimeFormat(dateLocale(), {
        month: "long",
        year: "numeric",
        timeZone: "Asia/Riyadh",
      }).format(new Date(`${row.month}-01T12:00:00+03:00`)),
      collections: Number(row.collections || 0),
      expenses: Number(row.expenses || 0),
    })),
  };
}

export default function CashTrend({ revision }: { revision: number }) {
  useLanguage();
  const [selected, setSelected] = useState("month");
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const { data, error, loading, refresh } = useData<ChartPayload>(
    async () => {
      if (selected === "month") {
        const today = dateKey(new Date());
        const [payments, expenses] = await Promise.all([
          realEstateService.getPayments(),
          realEstateService.getExpenses(),
        ]);
        return dailyPoints(payments, expenses, today);
      }

      const result = await platform.analytics({
        ...initialRange,
        preset: selected,
      });
      return monthlyPoints((result?.months || []) as AnalyticsMonth[]);
    },
    [revision, selected],
  );

  const points = data?.points || [];
  const max = Math.max(
    1,
    ...points.flatMap((point) => [point.collections, point.expenses]),
  );
  const collections = points.reduce((sum, point) => sum + point.collections, 0);
  const expenses = points.reduce((sum, point) => sum + point.expenses, 0);
  const net = collections - expenses;
  const empty = points.every(
    (point) => point.collections === 0 && point.expenses === 0,
  );

  const width = 640;
  const height = 210;
  const left = 12;
  const right = width - 12;
  const top = 12;
  const bottom = height - 28;
  const x = (index: number) =>
    points.length <= 1
      ? (left + right) / 2
      : left + (index / (points.length - 1)) * (right - left);
  const y = (value: number) =>
    bottom - (value / max) * (bottom - top);
  const line = (key: "collections" | "expenses") =>
    points
      .map(
        (point, index) =>
          `${index === 0 ? "M" : "L"}${x(index).toFixed(1)},${y(point[key]).toFixed(1)}`,
      )
      .join(" ");


  return (
    <section
      className="dashboard-panel min-w-0 w-full space-y-4 rounded-2xl border p-4 sm:p-5"
      aria-labelledby="cash-trend-title"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="cash-trend-title" className="font-black">
            {tr("Financial movement")}
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap gap-3 text-xs">
            <span className="inline-flex items-center gap-1.5">
              <i className="h-2 w-2 rounded-full bg-[var(--wameed-collections)]" />
              {tr("Collections")}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <i className="h-2 w-2 rounded-full bg-[var(--wameed-expenses)]" />
              {tr("Expenses")}
            </span>
          </div>
          <div className="relative">
            <select
              value={selected}
              onChange={(event) => setSelected(event.target.value)}
              aria-label={tr("Select period")}
              className="w-full min-w-[138px] max-w-full cursor-pointer appearance-none rounded-xl border border-[var(--wameed-border)] bg-[var(--wameed-surface)] py-2.5 ps-3 pe-9 text-xs font-bold text-[var(--wameed-text)] shadow-sm outline-none transition-all hover:border-[var(--brand-primary)] focus:border-[var(--brand-primary)] focus:ring-2 focus:ring-[var(--brand-primary)]/15 sm:w-auto"
            >
              <option value="month">{tr("This month")}</option>
              <option value="3">{tr("Last 3 months")}</option>
              <option value="6">{tr("Last 6 months")}</option>
              <option value="12">{tr("Last 12 months")}</option>
            </select>
            <svg
              className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--brand-primary)]"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              aria-hidden="true"
            >
              <path d="m5 7.5 5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        <div className="min-w-0">
          <span className="muted block text-[11px]">{tr("Collections")}</span>
          <strong className="mt-1 block break-words text-sm font-black text-[var(--wameed-collections)] sm:text-base">
            {money(collections)}
          </strong>
        </div>
        <div className="min-w-0">
          <span className="muted block text-[11px]">{tr("Expenses")}</span>
          <strong className="mt-1 block break-words text-sm font-black text-[var(--wameed-expenses)] sm:text-base">
            {money(expenses)}
          </strong>
        </div>
        <div className="min-w-0">
          <span className="muted block text-[11px]">{tr("Net cash flow")}</span>
          <strong className={`mt-1 block break-words text-sm font-black sm:text-base ${net >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
            {money(net)}
          </strong>
        </div>
      </div>

      {loading ? (
        <Loading />
      ) : error ? (
        <div className="space-y-3">
          <Notice message={tr(error)} error />
          <button className="btn" type="button" onClick={refresh}>
            {tr("Retry")}
          </button>
        </div>
      ) : empty ? (
        <p className="muted py-8 text-center text-sm">
          {tr("No recorded cash activity during this period.")}
        </p>
      ) : (
        <div className="w-full" dir="ltr">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-label={`${tr("Collections")} ${money(collections)}; ${tr("Expenses")} ${money(expenses)}`}
            className="h-auto w-full overflow-visible"
            onMouseLeave={() => setHoveredIndex(null)}
          >
            {[0, 1, 2, 3].map((step) => {
              const gy = top + (step / 3) * (bottom - top);
              return (
                <line
                  key={step}
                  x1={left}
                  x2={right}
                  y1={gy}
                  y2={gy}
                  stroke="currentColor"
                  opacity="0.12"
                  strokeDasharray="4 5"
                />
              );
            })}
            <path
              d={line("collections")}
              fill="none"
              stroke="var(--wameed-collections)"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d={line("expenses")}
              fill="none"
              stroke="var(--wameed-expenses)"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {points.map((point, index) => (
              <g key={`${point.label}-${index}`}>
                <circle cx={x(index)} cy={y(point.collections)} r="3.5" fill="var(--wameed-collections)" />
                <circle cx={x(index)} cy={y(point.expenses)} r="3.5" fill="var(--wameed-expenses)" />
                <circle
                  cx={x(index)} cy={y(point.collections)} r="12"
                  fill="transparent" className="cursor-crosshair"
                  onMouseEnter={() => setHoveredIndex(index)}
                  onFocus={() => setHoveredIndex(index)}
                  onClick={() => setHoveredIndex(index)}
                  tabIndex={0} role="button"
                  aria-label={point.detailLabel}
                />
                <circle
                  cx={x(index)} cy={y(point.expenses)} r="12"
                  fill="transparent" className="cursor-crosshair"
                  onMouseEnter={() => setHoveredIndex(index)}
                  onFocus={() => setHoveredIndex(index)}
                  onClick={() => setHoveredIndex(index)}
                  tabIndex={0} role="button"
                  aria-label={point.detailLabel}
                />
              </g>
            ))}
            {hoveredIndex !== null && points[hoveredIndex] && (() => {
              const point = points[hoveredIndex];
              const tooltipWidth = 115;
              const tooltipHeight = 48;
              const pointY = Math.min(y(point.collections), y(point.expenses));
              const tooltipX = Math.max(
                4,
                Math.min(x(hoveredIndex) - tooltipWidth / 2, width - tooltipWidth - 4)
              );
              const tooltipY = Math.max(
                3,
                Math.min(pointY - tooltipHeight - 9, height - tooltipHeight - 3)
              );

              return (
                <foreignObject
                  x={tooltipX}
                  y={tooltipY}
                  width={tooltipWidth}
                  height={tooltipHeight}
                  pointerEvents="none"
                >
                  <div
                    style={{
                      background: "var(--wameed-surface)",
                      color: "var(--wameed-text)",
                      border: "1px solid var(--wameed-border)",
                      borderRadius: "7px",
                      padding: "2px 3px",
                      fontSize: "10px",
                      lineHeight: 1.15,
                      direction: "rtl",
                      boxShadow: "0 2px 8px rgba(0,0,0,0.12)",
                      width: "100%",
                      height: "100%",
                      boxSizing: "border-box",
                    }}
                  >
                    <div style={{
                      fontWeight: 700,
                      marginBottom: "0px",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}>
                      {point.detailLabel}
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: "8px" }}>
                      <span style={{ color: "var(--wameed-collections)" }}>{tr("Collections")}</span>
                      <strong>{money(point.collections)}</strong>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: "8px" }}>
                      <span style={{ color: "var(--wameed-expenses)" }}>{tr("Expenses")}</span>
                      <strong>{money(point.expenses)}</strong>
                    </div>
                  </div>
                </foreignObject>
              );
            })()}
            {points.map((point, index) => {
              if (
                index !== 0 &&
                index !== points.length - 1 &&
                index !== Math.floor((points.length - 1) / 2)
              ) return null;
              return (
                <text
                  key={`label-${index}`}
                  x={x(index)}
                  y={height - 5}
                  textAnchor="middle"
                  fill="currentColor"
                  opacity="0.65"
                  fontSize="11"
                >
                  {point.label}
                </text>
              );
            })}
          </svg>
        </div>
      )}

    </section>
  );
}
