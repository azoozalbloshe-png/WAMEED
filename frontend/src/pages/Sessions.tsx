import { useCallback, useEffect, useState } from "react";
import {
  Clock3,
  Globe2,
  Laptop,
  MapPin,
  MonitorSmartphone,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  XCircle,
} from "lucide-react";
import { useLanguage } from "../contexts/LanguageContext";
import { tr, direction, dateLocale } from "../i18n/runtime";
import { sessionService, UserSession } from "../services/sessionService";
import {
  Empty,
  Loading,
  Notice,
  PageHead,
} from "../components/platform/UI";

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(dateLocale(), {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export default function SessionsPage() {
  useLanguage();

  const [sessions, setSessions] = useState<UserSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | "others" | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadSessions = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setSessions(await sessionService.list());
    } catch {
      setError("Unable to load active sessions. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  async function revokeSession(session: UserSession) {
    if (session.is_current || busyId !== null) return;

    if (!window.confirm(tr("Are you sure you want to sign out this device?"))) {
      return;
    }

    setBusyId(session.id);
    setError("");
    setMessage("");

    try {
      await sessionService.revoke(session.id);
      setSessions((items) => items.filter((item) => item.id !== session.id));
      setMessage("The device session has been signed out.");
    } catch {
      setError("Unable to sign out this device. Please try again.");
    } finally {
      setBusyId(null);
    }
  }

  async function revokeOthers() {
    if (
      busyId !== null ||
      !sessions.some((session) => !session.is_current)
    ) return;

    if (!window.confirm(tr(
      "This will sign out all other devices. Your current device will stay signed in."
    ))) return;

    setBusyId("others");
    setError("");
    setMessage("");

    try {
      const result = await sessionService.revokeOthers();
      setSessions((items) => items.filter((item) => item.is_current));
      setMessage(
        `${tr("Other device sessions ended")}: ${result.revoked_count}`
      );
    } catch {
      setError("Unable to sign out other devices. Please try again.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section
      className="quiet-workspace mx-auto max-w-7xl space-y-5"
      dir={direction()}
    >
      <PageHead
        icon={MonitorSmartphone}
        title={tr("Devices and active sessions")}
        description={tr(
          "Review the devices signed in to your account and end sessions you do not recognize."
        )}
      >
        <button
          type="button"
          className="btn inline-flex items-center gap-2"
          onClick={() => void loadSessions()}
          disabled={loading || busyId !== null}
        >
          <RefreshCw size={16} />
          {tr("Refresh")}
        </button>
      </PageHead>

      <Notice message={error} error />
      <Notice message={message} />

      <div className="panel space-y-4 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">{tr("Signed-in devices")}</h2>
            <p className="muted mt-1 text-sm">
              {tr("Active sessions on your account")}
            </p>
          </div>

          <button
            type="button"
            className="btn inline-flex items-center gap-2"
            onClick={() => void revokeOthers()}
            disabled={
              loading ||
              busyId !== null ||
              !sessions.some((item) => !item.is_current)
            }
          >
            <XCircle size={16} />
            {tr("Sign out all other devices")}
          </button>
        </div>

        {loading ? (
          <Loading />
        ) : sessions.length === 0 ? (
          <Empty>{tr("No active sessions were found.")}</Empty>
        ) : (
          <div className="space-y-3">
            {sessions.map((session) => {
              const mobile = /iphone|android|mobile/i.test(
                session.device_name || ""
              );

              return (
                <article
                  key={session.id}
                  className="rounded-2xl border border-[var(--wameed-border)] p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex min-w-0 items-start gap-3">
                      <div className="rounded-xl bg-emerald-500/10 p-3">
                        {mobile ? <Smartphone size={23} /> : <Laptop size={23} />}
                      </div>

                      <div className="min-w-0 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-bold">
                            {session.device_name || tr("Unknown device")}
                          </h3>
                          {session.is_current && (
                            <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                              <ShieldCheck size={13} className="mr-1 inline" />
                              {tr("Current device")}
                            </span>
                          )}
                        </div>

                        <p className="muted flex items-center gap-2 text-sm">
                          <Globe2 size={15} />
                          {session.browser || tr("Unknown browser")}
                        </p>

                        <p className="muted flex items-center gap-2 text-sm">
                          <MapPin size={15} />
                          {tr("IP address")}: {session.ip_address || "—"}
                        </p>

                        <p className="muted flex items-center gap-2 text-sm">
                          <Clock3 size={15} />
                          {tr("Last activity")}: {formatDate(session.last_seen_at)}
                        </p>

                        <p className="muted text-xs">
                          {tr("Signed in")}: {formatDate(session.created_at)}
                          {" · "}
                          {tr("Expires")}: {formatDate(session.expires_at)}
                        </p>
                      </div>
                    </div>

                    {!session.is_current && (
                      <button
                        type="button"
                        className="btn inline-flex items-center gap-2"
                        onClick={() => void revokeSession(session)}
                        disabled={busyId !== null}
                      >
                        <XCircle size={16} />
                        {busyId === session.id
                          ? tr("Signing out...")
                          : tr("Sign out")}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
