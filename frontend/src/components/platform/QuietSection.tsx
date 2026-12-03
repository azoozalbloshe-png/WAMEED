import { ReactNode, useId, useState } from "react";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { useLanguage } from "../../contexts/LanguageContext";
export function FilterPanel({
  children,
  search,
  activeCount = 0,
  onClear,
  title = "Filters",
  activeFilters = [],
}: {
  children: ReactNode;
  search?: ReactNode;
  activeCount?: number;
  onClear?: () => void;
  title?: string;
  activeFilters?: { label: string; onRemove: () => void }[];
}) {
  const { tr } = useLanguage();
  const [open, setOpen] = useState(false);
  const id = useId();

  return (
    <section className="quiet-filters no-print space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {search && (
          <div className="min-w-0 flex-1 basis-56">
            {search}
          </div>
        )}
        <button
          type="button"
          className="btn shrink-0"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((value) => !value)}
        >
          <SlidersHorizontal size={17} aria-hidden="true" />
          {tr(title)}
          {activeCount > 0 && (
            <span className="property-filter-count">
              {activeCount.toLocaleString()}
            </span>
          )}
        </button>
        {activeCount > 0 && onClear && (
          <button
            type="button"
            className="min-h-11 px-2 text-sm font-bold muted"
            onClick={onClear}
          >
            {tr("Clear filters")}
          </button>
        )}
      </div>

      {activeFilters.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {activeFilters.map((filter, index) => (
            <button
              key={`${filter.label}-${index}`}
              type="button"
              onClick={filter.onRemove}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-[var(--wameed-border)] bg-[var(--brand-soft)] px-3 py-1 text-xs font-semibold"
              aria-label={`${tr("Remove filter")}: ${filter.label}`}
            >
              <span>{filter.label}</span>
              <span aria-hidden="true" className="text-sm opacity-70">×</span>
            </button>
          ))}
        </div>
      )}

      <div
        id={id}
        hidden={!open}
        className="quiet-filter-body rounded-xl border border-[var(--wameed-border)] p-3 sm:p-4"
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {children}
        </div>
      </div>
    </section>
  );
}

export default function QuietSection({
  title,
  children,
  initialOpen = false,
  className = "",
}: {
  title: string;
  children: ReactNode;
  initialOpen?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(initialOpen);
  return (
    <details
      className={`panel quiet-section p-4 sm:p-5 ${className}`}
      open={open}
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary className="flex min-h-8 cursor-pointer list-none items-center justify-between gap-3 font-bold">
        <span>{title}</span>
        <ChevronDown
          size={17}
          aria-hidden="true"
          className={`shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </summary>
      <div className="mt-4 space-y-4">{children}</div>
    </details>
  );
}
