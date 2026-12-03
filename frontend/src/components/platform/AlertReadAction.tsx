import { useState } from "react";
import { Mail, MailOpen } from "lucide-react";
import { useLanguage } from "../../contexts/LanguageContext";
import { platform } from "../../services/platform";

export default function AlertReadAction({
  alertId,
  isRead,
}: {
  alertId: string;
  isRead: boolean;
}) {
  const { tr } = useLanguage();
  const [busy, setBusy] = useState(false);

  async function toggleRead() {
    if (busy) return;
    setBusy(true);
    try {
      if (isRead) await platform.markAlertUnread(alertId);
      else await platform.markAlertRead(alertId);
      window.dispatchEvent(new Event("wameed:alerts-updated"));
    } catch {
      // Keep the current state if the request fails.
    } finally {
      setBusy(false);
    }
  }

  const label = tr(isRead ? "Mark as unread" : "Mark as read");
  const Icon = isRead ? MailOpen : Mail;

  return (
    <button
      type="button"
      disabled={busy}
      aria-label={label}
      title={label}
      onClick={toggleRead}
      className="btn mt-3 inline-flex h-9 w-9 shrink-0 items-center justify-center p-0"
    >
      <Icon size={16} aria-hidden="true" />
    </button>
  );
}
