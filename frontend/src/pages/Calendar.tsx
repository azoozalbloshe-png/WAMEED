import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  FileText,
  Wallet,
  Wrench,
} from "lucide-react";
import { PageHead, Notice, Loading } from "../components/platform/UI";
import { useLanguage as useUiLanguage } from "../contexts/LanguageContext";
import { realEstateService, PropertyRecord } from "../services/realEstateService";
import { platform, CalendarEvent } from "../services/platform";
import { dateLocale, numberLocale, tr, direction } from "../i18n/runtime";

type CalendarView = "month" | "week" | "day";

const pad = (value: number) => String(value).padStart(2, "0");
const isoDate = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const fromISO = (value: string) => new Date(`${value}T12:00:00`);
const addDays = (date: Date, amount: number) => {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  next.setDate(next.getDate() + amount);
  return next;
};
const startOfWeek = (date: Date) => addDays(date, -date.getDay());
const startOfMonthGrid = (date: Date) =>
  startOfWeek(new Date(date.getFullYear(), date.getMonth(), 1, 12));
const endOfMonthGrid = (date: Date) =>
  addDays(startOfWeek(new Date(date.getFullYear(), date.getMonth() + 1, 0, 12)), 6);

const formatDate = (date: Date, options: Intl.DateTimeFormatOptions = {}) =>
  new Intl.DateTimeFormat(dateLocale(), options).format(date);

function eventKind(event: CalendarEvent) {
  if (event.type === "rent_due") return "rent";
  if (event.type === "maintenance") return "maintenance";
  return "contract";
}

function eventIcon(event: CalendarEvent) {
  if (event.type === "rent_due") return Wallet;
  if (event.type === "maintenance") return Wrench;
  return FileText;
}

function eventLabel(event: CalendarEvent) {
  if (event.type === "contract_start") return tr("Contract starts");
  if (event.type === "contract_end") return tr("Contract ends");
  if (event.type === "rent_due") return tr("Rent payment due");
  return tr("Maintenance");
}

export default function CalendarPage() {
  useUiLanguage();
  const navigate = useNavigate();
  const today = useMemo(() => new Date(), []);
  const [view, setView] = useState<CalendarView>("month");
  const [anchor, setAnchor] = useState(today);
  const [selectedDate, setSelectedDate] = useState(isoDate(today));
  const [propertyId, setPropertyId] = useState("");
  const [properties, setProperties] = useState<PropertyRecord[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    realEstateService.getProperties()
      .then((rows) => { if (active) setProperties(rows.filter((p) => !p.archived_at)); })
      .catch(() => { if (active) setProperties([]); });
    return () => { active = false; };
  }, []);

  const range = useMemo(() => {
    if (view === "day") {
      const day = isoDate(anchor);
      return { start: day, end: day };
    }
    if (view === "week") {
      const first = startOfWeek(anchor);
      return { start: isoDate(first), end: isoDate(addDays(first, 6)) };
    }
    return {
      start: isoDate(startOfMonthGrid(anchor)),
      end: isoDate(endOfMonthGrid(anchor)),
    };
  }, [anchor, view]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    platform.calendarEvents(range.start, range.end, propertyId || undefined)
      .then((response) => {
        if (active) setEvents(response.events || []);
      })
      .catch((reason: any) => {
        if (active) {
          setEvents([]);
          setError(
            reason?.response?.status === 403
              ? "You do not have permission to view calendar events."
              : reason?.response?.data?.detail || "Unable to load calendar events.",
          );
        }
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [range.start, range.end, propertyId]);

  const eventMap = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const event of events) {
      const list = map.get(event.date) || [];
      list.push(event);
      map.set(event.date, list);
    }
    return map;
  }, [events]);

  const visibleDates = useMemo(() => {
    if (view === "day") return [anchor];
    if (view === "week") {
      const first = startOfWeek(anchor);
      return Array.from({ length: 7 }, (_, index) => addDays(first, index));
    }
    const first = startOfMonthGrid(anchor);
    return Array.from({ length: 42 }, (_, index) => addDays(first, index));
  }, [anchor, view]);

  const selectedEvents = eventMap.get(selectedDate) || [];
  const title = view === "month"
    ? formatDate(anchor, { month: "long", year: "numeric" })
    : view === "week"
      ? `${formatDate(visibleDates[0], { day: "numeric", month: "short" })} – ${formatDate(visibleDates[6], { day: "numeric", month: "short", year: "numeric" })}`
      : formatDate(anchor, { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  function movePeriod(amount: number) {
    const next = view === "month"
      ? new Date(anchor.getFullYear(), anchor.getMonth() + amount, 1, 12)
      : addDays(anchor, amount * (view === "week" ? 7 : 1));
    setAnchor(next);
    setSelectedDate(isoDate(next));
  }

  function goToday() {
    setAnchor(new Date());
    setSelectedDate(isoDate(new Date()));
  }

  function openEvent(event: CalendarEvent) {
    if (event.href && event.href.startsWith("/")) navigate(event.href);
  }

  const weekdays = Array.from({ length: 7 }, (_, index) =>
    formatDate(addDays(new Date(2024, 0, 7, 12), index), { weekday: "short" }),
  );
  const money = (amount: number) =>
    new Intl.NumberFormat(numberLocale(), {
      style: "currency",
      currency: "SAR",
      maximumFractionDigits: 0,
    }).format(amount);

  return (
    <div className="wameed-calendar space-y-5">
      <PageHead
        icon={CalendarDays}
        title={tr("Calendar")}
        description={tr("Your property schedule in one place.")}
      />

      <section className="wameed-calendar-toolbar">
        <div className="wameed-calendar-toolbar-main">
          <div className="flex items-center gap-1">
            <button
              type="button"
              className="wameed-calendar-control"
              aria-label={tr("Previous period")}
              onClick={() => movePeriod(-1)}
            >
              {direction() === "rtl" ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}
            </button>
            <button
              type="button"
              className="wameed-calendar-control"
              aria-label={tr("Next period")}
              onClick={() => movePeriod(1)}
            >
              {direction() === "rtl" ? <ChevronLeft size={17} /> : <ChevronRight size={17} />}
            </button>
          </div>
          <button type="button" className="wameed-calendar-control" onClick={goToday}>
            {tr("Today")}
          </button>
          <h2 className="min-w-0 px-2 text-base font-bold sm:text-lg" aria-live="polite">
            {title}
          </h2>
        </div>

        <div className="wameed-calendar-toolbar-filters">
          <select
            className="wameed-calendar-select"
            value={propertyId}
            onChange={(event) => setPropertyId(event.target.value)}
            aria-label={tr("Select property")}
          >
            <option value="">{tr("No property filter")}</option>
            {properties.map((property) => (
              <option key={property.id} value={String(property.id)}>{property.name}</option>
            ))}
          </select>
          <div className="flex items-center gap-1">
            {(["month", "week", "day"] as CalendarView[]).map((item) => (
              <button
                type="button"
                key={item}
                className={`wameed-calendar-control ${view === item ? "is-active" : ""}`}
                aria-pressed={view === item}
                onClick={() => setView(item)}
              >
                {tr(item === "month" ? "Month" : item === "week" ? "Week" : "Day")}
              </button>
            ))}
          </div>
        </div>
      </section>

      {error && <Notice message={error} error />}
      {loading ? (
        <Loading />
      ) : (
        <>
          <section className="wameed-calendar-surface overflow-hidden" aria-label={tr("Calendar events")}>
            <div className="wameed-calendar-grid">
              {weekdays.map((weekday, index) => (
                <div className="wameed-calendar-weekday" key={`${weekday}-${index}`}>{weekday}</div>
              ))}
            </div>
            <div className="wameed-calendar-grid">
              {visibleDates.map((date) => {
                const key = isoDate(date);
                const dayEvents = eventMap.get(key) || [];
                const isOutside = view === "month" && date.getMonth() !== anchor.getMonth();
                const isSelected = selectedDate === key;
                const isToday = key === isoDate(new Date());
                return (
                  <button
                    type="button"
                    key={key}
                    className={[
                      "wameed-calendar-cell",
                      isOutside ? "is-outside" : "",
                      isSelected ? "is-selected" : "",
                      isToday ? "is-today" : "",
                    ].join(" ")}
                    onClick={() => {
                      setSelectedDate(key);
                      if (view === "day") setAnchor(date);
                    }}
                    aria-label={`${formatDate(date, { dateStyle: "full" })}, ${dayEvents.length} ${tr("Calendar events")}`}
                    aria-pressed={isSelected}
                  >
                    <span className="wameed-calendar-date">{formatDate(date, { day: "numeric" })}</span>
                    {dayEvents.slice(0, view === "month" ? 3 : 5).map((event) => (
                      <span
                        key={event.id}
                        role="button"
                        tabIndex={0}
                        className={`wameed-calendar-event wameed-calendar-event--${eventKind(event)}`}
                        title={`${eventLabel(event)}${event.subtitle ? ` · ${event.subtitle}` : ""}`}
                        onClick={(click) => {
                          click.stopPropagation();
                          openEvent(event);
                        }}
                        onKeyDown={(keyEvent) => {
                          if (keyEvent.key === "Enter" || keyEvent.key === " ") {
                            keyEvent.preventDefault();
                            keyEvent.stopPropagation();
                            openEvent(event);
                          }
                        }}
                      >
                        {eventLabel(event)}
                      </span>
                    ))}
                    {dayEvents.length > (view === "month" ? 3 : 5) && (
                      <span className="wameed-calendar-more">
                        +{dayEvents.length - (view === "month" ? 3 : 5)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="wameed-calendar-day-panel">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold">{tr("Events for selected day")}</h3>
              <span className="muted text-sm">{formatDate(fromISO(selectedDate), { dateStyle: "full" })}</span>
            </div>
            {selectedEvents.length === 0 ? (
              <p className="muted py-5 text-center text-sm">{tr("No events on this day.")}</p>
            ) : (
              <div>
                {selectedEvents.map((event) => {
                  const Icon = eventIcon(event);
                  return (
                    <button
                      type="button"
                      key={event.id}
                      className="wameed-calendar-event-row"
                      onClick={() => openEvent(event)}
                    >
                      <span className={`wameed-calendar-event-dot ${eventKind(event) === "contract" ? "" : `wameed-calendar-event-dot--${eventKind(event)}`}`} />
                      <Icon className="mt-0.5 shrink-0 opacity-65" size={18} />
                      <span className="min-w-0 flex-1">
                        <span className="wameed-calendar-event-title block text-sm font-bold">{eventLabel(event)}</span>
                        {event.subtitle && <span className="wameed-calendar-event-subtitle muted mt-1 block truncate text-xs">{event.subtitle}</span>}
                      </span>
                      {event.amount !== null && (
                        <span className="shrink-0 text-sm font-bold tabular-nums">{money(event.amount)}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
