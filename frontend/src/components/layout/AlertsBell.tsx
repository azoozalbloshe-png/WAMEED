import { useEffect, useId, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Bell, X, RefreshCw, ArrowUpLeft } from "lucide-react";
import AlertReadAction from "../platform/AlertReadAction";
import { useLanguage } from "../../contexts/LanguageContext";
import { platform } from "../../services/platform";
import { useData, money, day } from "../platform/UI";
const followUp = new Set([
  "overdue",
  "due",
  "expiring",
  "renewal",
  "maintenance",
  "meter",
]);
type Alert = {
  id: string;
  title: string;
  description: string;
  type: string;
  href: string;
  date: string | null;
  amount: number | null;
  is_read?: boolean;
};
export default function AlertsBell() {
  const { tr, language } = useLanguage();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { data, error, loading, refresh } = useData(platform.followUpAlerts, [
    pathname,
  ]);
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"unread" | "read">("unread");
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const allItems: Alert[] = (data?.items || []).filter(
    (a: Alert) => followUp.has(a.type),
  );
  const unreadItems = allItems.filter((a) => !a.is_read);
  const readItems = allItems.filter((a) => a.is_read);
  const items = activeTab === "unread" ? unreadItems : readItems;
  const count = unreadItems.length;
  const label =
    tr("Follow-up alerts") +
    (count ? ` (${count.toLocaleString(language)})` : "");
  const close = (focus = false) => {
    setOpen(false);
    if (focus) trigger.current?.focus();
  };
  useEffect(() => {
    const onAlertsUpdated = () => refresh();
    window.addEventListener("wameed:alerts-updated", onAlertsUpdated);
    return () =>
      window.removeEventListener("wameed:alerts-updated", onAlertsUpdated);
  }, [refresh]);
  useEffect(() => {
    const onFocus = () => refresh();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refresh]);
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  function toggle() {
    if (open) close();
    else {
      setOpen(true);
      refresh();
    }
  }
  return (
    <div
      ref={root}
      className="relative shrink-0"
      onBlurCapture={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget))
          setOpen(false);
      }}
    >
      <button
        ref={trigger}
        type="button"
        className="alerts-bell btn relative inline-flex h-11 w-11 items-center justify-center p-0"
        aria-label={label}
        title={label}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={open ? panelId : undefined}
        onClick={toggle}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
            refresh();
            requestAnimationFrame(() =>
              panel.current?.querySelector<HTMLElement>("button,a")?.focus(),
            );
          }
        }}
      >
        <Bell className="alerts-bell-icon" size={25} strokeWidth={1.6} aria-hidden="true" />
        {count > 0 && (
          <span
            aria-hidden="true"
            className="alerts-bell-count absolute -end-1 -top-1 flex min-h-5 min-w-5 items-center justify-center rounded-full px-1 text-[10px] font-extrabold"
          >
            {count > 99 ? "99+" : count.toLocaleString(language)}
          </span>
        )}
      </button>
      {open && (
        <div
          ref={panel}
          id={panelId}
          role="dialog"
          aria-label={tr("Follow-up alerts")}
          className="alerts-dropdown panel z-[60] flex flex-col shadow-xl"
        >
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--wameed-border)] p-4">
            <div>
              <h2 className="font-black">{tr("Notifications")}</h2>
              <p className="muted mt-1 text-xs">
                {tr("Latest alerts needing follow-up")}
              </p>
            </div>
            <button
              type="button"
              className="btn h-10 w-10 p-0"
              aria-label={tr("Close notifications")}
              onClick={() => close(true)}
            >
              <X size={17} />
            </button>
          </header>
          <div className="grid grid-cols-2 gap-2 border-b border-[var(--wameed-border)] p-3">
            <button
              type="button"
              aria-pressed={activeTab === "unread"}
              onClick={() => setActiveTab("unread")}
              className={`rounded-xl px-3 py-2 text-sm font-bold transition ${activeTab === "unread" ? "bg-[var(--brand-soft)] text-[var(--brand-primary)] ring-1 ring-[var(--brand-primary)]" : "muted hover:bg-[var(--brand-soft)]"}`}
            >
              {tr("Unread")} ({unreadItems.length.toLocaleString(language)})
            </button>
            <button
              type="button"
              aria-pressed={activeTab === "read"}
              onClick={() => setActiveTab("read")}
              className={`rounded-xl px-3 py-2 text-sm font-bold transition ${activeTab === "read" ? "bg-[var(--brand-soft)] text-[var(--brand-primary)] ring-1 ring-[var(--brand-primary)]" : "muted hover:bg-[var(--brand-soft)]"}`}
            >
              {tr("Read")} ({readItems.length.toLocaleString(language)})
            </button>
          </div>
          <div
            className="min-h-0 overflow-y-auto overscroll-contain"
            aria-busy={loading}
          >
            {loading ? (
              <p role="status" className="muted p-5 text-sm">
                {tr("Loading…")}
              </p>
            ) : error ? (
              <div className="space-y-3 p-4">
                <p role="alert" className="text-sm">
                  {tr("Unable to load notifications.")}
                </p>
                <button type="button" className="btn" onClick={refresh}>
                  <RefreshCw size={15} />
                  {tr("Retry")}
                </button>
              </div>
            ) : items.length === 0 ? (
              <p className="muted p-5 text-sm leading-6">
                {tr(activeTab === "read" ? "No read notifications" : "No unread notifications")}
              </p>
            ) : (
              <ul className="divide-y divide-[var(--wameed-border)]">
                {items.slice(0, 5).map((a) => (
                  <li key={a.id} className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                    <Link
                      to={a.href}
                      onClick={async (event) => {
                        event.preventDefault();
                        if (!a.is_read) {
                          try {
                            await platform.markAlertRead(a.id);
                            window.dispatchEvent(new Event("wameed:alerts-updated"));
                          } catch {
                            // Keep navigation available if marking read fails.
                          }
                        }
                        close();
                        navigate(a.href);
                      }}
                      className={`block space-y-1 p-4 transition-colors hover:bg-[var(--brand-soft)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--brand-primary)] ${a.is_read ? "opacity-70" : ""}`}
                    >
                      <h3
                        className={`flex items-center gap-2 text-sm font-bold ${a.type === "overdue" ? "text-red-600" : ""}`}
                      >
                        {!a.is_read && (
                          <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--brand-primary)]" aria-label={tr("Unread")} />
                        )}
                        {tr(a.title)}
                      </h3>
                      <p className="muted break-words text-xs leading-5">
                        {tr(a.description)}
                      </p>
                      {(a.date || a.amount !== null) && (
                        <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
                          {a.date && (
                            <time dateTime={a.date} className="muted">
                              {day(a.date)}
                            </time>
                          )}
                          {a.amount !== null && (
                            <strong>{money(a.amount)}</strong>
                          )}
                        </div>
                      )}
                    </Link>
                    </div>
                    <AlertReadAction alertId={a.id} isRead={!!a.is_read} />
                  </li>
                ))}
              </ul>
            )}
          </div>
          <Link
            to="/alerts"
            onClick={() => close()}
            className="flex min-h-12 shrink-0 items-center justify-center gap-2 border-t border-[var(--wameed-border)] p-3 text-sm font-bold text-[var(--brand-primary)] hover:bg-[var(--brand-soft)]"
          >
            {tr("View all notifications")}
            <ArrowUpLeft
              size={16}
              className="ltr:rotate-90"
              aria-hidden="true"
            />
          </Link>
        </div>
      )}
    </div>
  );
}
