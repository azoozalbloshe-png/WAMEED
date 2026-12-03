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
import { useLanguage as useUiLanguage } from "../../contexts/LanguageContext";
import { dateLocale, tr } from "../../i18n/runtime";
import { platform, CalendarEvent } from "../../services/platform";

const pad = (value: number) => String(value).padStart(2, "0");
const isoDate = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const addDays = (date: Date, amount: number) => {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  next.setDate(next.getDate() + amount);
  return next;
};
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

export default function CalendarWidget() {
  useUiLanguage();
  const navigate = useNavigate();
  const [anchor, setAnchor] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState(() => isoDate(new Date()));
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const firstDay = useMemo(
    () => new Date(anchor.getFullYear(), anchor.getMonth(), 1, 12),
    [anchor],
  );
  const gridStart = useMemo(
    () => addDays(firstDay, -firstDay.getDay()),
    [firstDay],
  );
  const rangeStart = isoDate(gridStart);
  const rangeEnd = isoDate(addDays(gridStart, 41));

  const dates = useMemo(
    () => Array.from({ length: 42 }, (_, index) => addDays(gridStart, index)),
    [gridStart],
  );

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");

    platform.calendarEvents(rangeStart, rangeEnd)
      .then((response) => {
        if (active) setEvents(response.events || []);
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setEvents([]);
        const detail = reason as {
          response?: { data?: { detail?: unknown } };
        };
        setError(
          typeof detail?.response?.data?.detail === "string"
            ? String(detail.response.data.detail)
            : "Unable to load calendar events.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [rangeStart, rangeEnd]);

  const eventMap = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    events.forEach((event) => {
      const list = map.get(event.date) || [];
      list.push(event);
      map.set(event.date, list);
    });
    return map;
  }, [events]);

  const selectedEvents = eventMap.get(selectedDate) || [];
  const weekdays = Array.from({ length: 7 }, (_, index) =>
    formatDate(addDays(new Date(2024, 0, 7, 12), index), {
      weekday: "short",
    }),
  );

  function moveMonth(amount: number) {
    const next = new Date(anchor.getFullYear(), anchor.getMonth() + amount, 1, 12);
    setAnchor(next);
    setSelectedDate(isoDate(next));
  }

  function goToday() {
    const today = new Date();
    setAnchor(today);
    setSelectedDate(isoDate(today));
  }

  function openEvent(event: CalendarEvent) {
    if (event.href?.startsWith("/")) navigate(event.href);
  }

  return (
    <section
      className="dashboard-panel wameed-calendar-widget min-w-0 overflow-hidden rounded-2xl border"
      aria-labelledby="calendar-widget-title"
    >
      <div className="flex items-center justify-between gap-2 border-b dashboard-divider px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="dashboard-icon flex h-9 w-9 shrink-0 items-center justify-center rounded-xl">
            <CalendarDays className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 id="calendar-widget-title" className="truncate text-base font-black">
              {tr("Calendar")}
            </h2>
            <p className="dashboard-muted text-xs">
              {tr("Your property schedule in one place.")}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={goToday}
          className="dashboard-link shrink-0 rounded-lg px-2 py-1 text-xs font-bold"
        >
          {tr("Today")}
        </button>
      </div>

      <div className="flex items-center justify-between gap-2 px-3 pb-2 pt-3 sm:px-4">
        <button
          type="button"
          onClick={() => moveMonth(-1)}
          aria-label={tr("Previous month")}
          className="dashboard-button inline-flex h-8 w-8 items-center justify-center rounded-lg border"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>
        <h3 className="text-sm font-extrabold">
          {formatDate(anchor, { month: "long", year: "numeric" })}
        </h3>
        <button
          type="button"
          onClick={() => moveMonth(1)}
          aria-label={tr("Next month")}
          className="dashboard-button inline-flex h-8 w-8 items-center justify-center rounded-lg border"
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="px-3 sm:px-4">
        <div className="wameed-calendar-widget-grid">
          {weekdays.map((day, index) => (
            <div className="wameed-calendar-widget-weekday" key={`${day}-${index}`}>
              {day}
            </div>
          ))}
          {dates.map((date) => {
            const key = isoDate(date);
            const dayEvents = eventMap.get(key) || [];
            const isToday = key === isoDate(new Date());
            const isSelected = key === selectedDate;
            const isOutside = date.getMonth() !== anchor.getMonth();

            return (
              <button
                type="button"
                key={key}
                onClick={() => setSelectedDate(key)}
                aria-pressed={isSelected}
                aria-label={`${formatDate(date, { dateStyle: "full" })}, ${dayEvents.length} ${tr("Calendar events")}`}
                className={[
                  "wameed-calendar-widget-day",
                  isOutside ? "is-outside" : "",
                  isToday ? "is-today" : "",
                  isSelected ? "is-selected" : "",
                ].join(" ")}
              >
                <span>{formatDate(date, { day: "numeric" })}</span>
                {dayEvents.length > 0 && (
                  <span className="wameed-calendar-widget-dots" aria-hidden="true">
                    {dayEvents.slice(0, 3).map((event) => (
                      <i key={event.id} className={`is-${eventKind(event)}`} />
                    ))}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="border-t dashboard-divider px-4 pb-3 pt-3">
        <div className="mb-1 flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold">
            {tr("Events for selected day")}
          </h3>
          <span className="dashboard-muted text-xs">
            {formatDate(new Date(`${selectedDate}T12:00:00`), {
              day: "numeric",
              month: "short",
            })}
          </span>
        </div>

        {loading ? (
          <p className="dashboard-muted py-3 text-center text-xs">
            {tr("Loading calendar...")}
          </p>
        ) : error ? (
          <p className="dashboard-muted py-3 text-center text-xs" role="status">
            {tr(error)}
          </p>
        ) : selectedEvents.length === 0 ? (
          <p className="dashboard-muted py-3 text-center text-xs">
            {tr("No events on this day.")}
          </p>
        ) : (
          <div className="max-h-40 divide-y dashboard-divider overflow-y-auto">
            {selectedEvents.map((event) => {
              const Icon = eventIcon(event);
              return (
                <button
                  type="button"
                  key={event.id}
                  onClick={() => openEvent(event)}
                  className="dashboard-row flex w-full items-center gap-2 py-2 text-start"
                >
                  <span className={`wameed-calendar-widget-event-dot is-${eventKind(event)}`} />
                  <Icon className="h-4 w-4 shrink-0 opacity-65" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-bold">
                      {eventLabel(event)}
                    </span>
                    {event.subtitle && (
                      <span className="dashboard-muted block truncate text-[11px]">
                        {event.subtitle}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
