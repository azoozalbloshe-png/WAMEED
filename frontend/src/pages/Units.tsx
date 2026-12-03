import { useEffect, useState } from "react";
import { Link, useSearchParams, useLocation } from "react-router-dom";
import {
  DoorOpen,
  LayoutGrid,
  Users,
  Wrench,
  Building2,
} from "lucide-react";
import { Loading, PageHead, Notice, Empty } from "../components/platform/UI";
import { useLanguage } from "../contexts/LanguageContext";
import { tr, direction } from "../i18n/runtime";
import { realEstateService, UnitRecord } from "../services/realEstateService";

const statuses = [
  { value: "all", label: "All units", icon: LayoutGrid },
  { value: "occupied", label: "Occupied units", icon: Users },
  { value: "available", label: "Vacant units", icon: DoorOpen },
  { value: "maintenance", label: "Maintenance", icon: Wrench },
] as const;

type UnitStatus = (typeof statuses)[number]["value"];

const tones = {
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
  return statuses.some((item) => item.value === value);
}

function statusLabel(status: UnitRecord["status"]) {
  if (status === "occupied") return tr("Occupied");
  if (status === "available") return tr("Vacant");
  return tr("Under maintenance");
}

export default function Units() {
  useLanguage();
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const rawStatus = params.get("status") || "all";
  const selected: UnitStatus = isUnitStatus(rawStatus) ? rawStatus : "all";

  const pageSize = 50;
  const rawPage = Number(params.get("page") || "1");
  const currentPage =
    Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1;

  const [items, setItems] = useState<UnitRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState({
    all: 0,
    occupied: 0,
    available: 0,
    maintenance: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");

    realEstateService.getUnitsPage({
      skip: (currentPage - 1) * pageSize,
      limit: pageSize,
      status: selected === "all" ? undefined : selected,
    })
      .then((result) => {
        if (!active) return;
        setItems(result.items);
        setTotal(result.total);
        setCounts({
          all: result.counts.total,
          occupied: result.counts.occupied,
          available: result.counts.available,
          maintenance: result.counts.maintenance,
        });
      })
      .catch((e) => {
        if (active) {
          setError(e?.response?.data?.detail || tr("Unable to load units."));
          setItems([]);
          setTotal(0);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [currentPage, selected]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  function goToPage(nextPage: number) {
    const next = new URLSearchParams(params);
    if (nextPage <= 1) next.delete("page");
    else next.set("page", String(nextPage));
    setParams(next, { replace: true });
  }

  return (
    <div dir={direction()} className="mx-auto max-w-7xl space-y-5">
      <PageHead icon={DoorOpen} title={tr("Units")} />
<section className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {statuses.map(({ value, label, icon: Icon }) => {
            const tone = tones[value];
            const active = selected === value;

            return (
              <button
                key={value}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  const next = new URLSearchParams(params);
                  if (selected === value || value === "all") next.delete("status");
                  else next.set("status", value);
                  next.delete("page");
                  setParams(next, { replace: true });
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
                <Icon className="h-4 w-4 shrink-0" />
                <span>{tr(label)}</span>
                <span
                  className="min-w-6 rounded-full px-1.5 py-0.5 text-center text-xs font-black tabular-nums"
                  style={{
                    backgroundColor: active ? "rgba(255,255,255,.62)" : "rgba(128,148,170,.13)",
                  }}
                >
                  {counts[value]}
                </span>
              </button>
            );
          })}
        </div>
        <p className="dashboard-muted text-xs">
          {tr("Units are grouped by their current status.")}
        </p>
      </section>

      {error && <Notice message={error} error />}

      {loading ? <Loading /> : items.length === 0 ? (
        <Empty>
          {selected === "all"
            ? tr("No units found.")
            : tr("No units in this status.")}
        </Empty>
      ) : (
        <div className="space-y-3">
          {items.map((unit) => {
            const status = unit.status;
            const tone = tones[status];

            return (
              <Link
                key={unit.id}
                to={`/units/${unit.id}`} state={{ from: `/units${location.search}` }}
                className="dashboard-panel dashboard-interactive flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 transition"
                style={{
                  borderColor: tone.border,
                  background: `linear-gradient( to left, ${tone.background}, transparent 72%)`,
                }}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl"
                    style={{
                      color: tone.color,
                      backgroundColor: tone.background,
                      border: `1px solid ${tone.border}`,
                    }}
                  >
                    <DoorOpen className="h-5 w-5" />
                  </span>

                  <div className="min-w-0">
                    <p className="font-black">
                      {tr("Unit")} {unit.number}
                    </p>
                    <p className="dashboard-muted mt-1 flex items-center gap-1.5 truncate text-sm">
                      <Building2 className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{unit.property_name}</span>
                    </p>
                  </div>
                </div>

                <span
                  className="inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-extrabold"
                  style={{
                    color: tone.color,
                    backgroundColor: tone.background,
                    borderColor: tone.border,
                  }}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: tone.color }}
                  />
                  {statusLabel(status)}
                </span>
              </Link>
            );
          })}
        </div>
      )}

      {!loading && total > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--wameed-border)] pt-4">
          <p className="dashboard-muted text-sm tabular-nums">
            {tr("Page {page} of {pages}")
              .replace("{page}", String(currentPage))
              .replace("{pages}", String(totalPages))}
            <span className="mx-2">·</span>
            {total.toLocaleString()}
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              className="btn"
              disabled={loading || currentPage <= 1}
              onClick={() => goToPage(currentPage - 1)}
            >
              {tr("Previous")}
            </button>
            <button
              type="button"
              className="btn"
              disabled={loading || currentPage >= totalPages}
              onClick={() => goToPage(currentPage + 1)}
            >
              {tr("Next")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
