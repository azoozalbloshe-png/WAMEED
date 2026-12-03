import { useEffect, useState } from "react";
import Pagination from "../components/platform/Pagination";
import {
  Activity,
  RefreshCw,
  Building2,
  DoorOpen,
  Users,
  FileText,
  Wallet,
  Receipt,
  Wrench,
} from "lucide-react";
import { useLanguage } from "../contexts/LanguageContext";
import { dateLocale, direction, tr } from "../i18n/runtime";
import {
  ActivityLogResponse,
  RecentActivityRecord,
  realEstateService,
} from "../services/realEstateService";
import {
  Empty,
  Loading,
  Notice,
  PageHead,
  errorText,
} from "../components/platform/UI";

import type { PageSize } from "../components/platform/Pagination";

const actionLabels: Record<string, string> = {
  "property.create": "Created property",
  "property.update": "Updated property",
  "property.delete": "Deleted property",
  "property.archive": "Archived property",
  "property.restore": "Restored property",
  "unit.create": "Created unit",
  "unit.update": "Updated unit",
  "unit.delete": "Deleted unit",
  "unit.archive": "Archived unit",
  "unit.restore": "Restored unit",
  "tenant.create": "Created tenant",
  "tenant.update": "Updated tenant",
  "tenant.delete": "Deleted tenant",
  "tenant.archive": "Archived tenant",
  "tenant.restore": "Restored tenant",
  "contract.create": "Created contract",
  "contract.unit": "Linked unit to contract",
  "contract.renew": "Renewed contract",
  "contract.delete": "Deleted contract",
  "contract.archive": "Archived contract",
  "contract.restore": "Restored contract",
  "payment.create": "Recorded payment",
  "payment.update": "Updated payment",
  "payment.delete": "Deleted payment",
  "payment.archive": "Archived payment",
  "payment.restore": "Restored payment",
  "expense.create": "Recorded expense",
  "expense.update": "Updated expense",
  "expense.delete": "Deleted expense",
  "expense.archive": "Archived expense",
  "expense.restore": "Restored expense",
  "maintenance.create": "Created maintenance request",
  "maintenance.update": "Updated maintenance request",
  "maintenance.archive": "Archived maintenance request",
  "maintenance.restore": "Restored maintenance request",
  "maintenance.permanent_delete": "Permanently deleted maintenance request",
};

function ActivityRow({ item }: { item: RecentActivityRecord }) {
  const timestamp = new Date(item.created_at);
  const validDate = !Number.isNaN(timestamp.getTime());

  const dateLabel = validDate
    ? new Intl.DateTimeFormat(dateLocale(), {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Riyadh",
      }).format(timestamp)
    : "—";

  const timeLabel = validDate
    ? new Intl.DateTimeFormat(dateLocale(), {
        hour: "numeric",
        minute: "2-digit",
        timeZone: "Asia/Riyadh",
      }).format(timestamp)
    : "—";

  const action = item.action || "";
  const resource = action.split(".")[0];

  const ResourceIcon =
    resource === "property" ? Building2 :
    resource === "unit" ? DoorOpen :
    resource === "tenant" ? Users :
    resource === "contract" ? FileText :
    resource === "payment" ? Wallet :
    resource === "expense" ? Receipt :
    resource === "maintenance" ? Wrench :
    Activity;

  // Keep one consistent icon for each resource, regardless of action.
  const OperationIcon = ResourceIcon;

  const tone =
    action.includes("delete") ? "danger" :
    action.endsWith(".archive") ? "warning" :
    action.endsWith(".create") || action.endsWith(".restore") ? "success" :
    "info";

  return (
    <li className={`activity-entry activity-entry--${tone}`}>
      <span className="activity-entry-icon" aria-hidden="true">
        <OperationIcon size={19} strokeWidth={1.8} />
      </span>

      <div className="activity-entry-content">
        <p className="activity-entry-title">
          {tr(actionLabels[action] || "Updated record")}
        </p>

        <p className="activity-entry-target">
          {item.target_name || tr("Record")}
        </p>

        {item.actor_name && (
          <p className="activity-entry-actor">
            {tr("Performed by")}: <strong>{item.actor_name}</strong>
          </p>
        )}
      </div>

      <time
        className="activity-entry-time"
        dateTime={item.created_at}
      >
        <strong>{timeLabel}</strong>
        <span>{dateLabel}</span>
      </time>
    </li>
  );
}

export default function ActivityLog() {
  useLanguage();

  const [limit, setLimit] = useState<PageSize>(20);
  const [page, setPage] = useState(0);
  const [data, setData] = useState<ActivityLogResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState("");
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let live = true;
    setLoading(true);
    setFailure("");

    realEstateService
      .getActivityLog({ skip: page * limit, limit })
      .then((result) => {
        if (live) setData(result);
      })
      .catch((error: unknown) => {
        if (live) setFailure(errorText(error));
      })
      .finally(() => {
        if (live) setLoading(false);
      });

    return () => {
      live = false;
    };
  }, [page, limit, revision]);

  const total = data?.total ?? 0;

  return (
    <section
      className="quiet-workspace activity-log-workspace mx-auto max-w-7xl space-y-5"
      dir={direction()}
    >
      <PageHead
        icon={Activity}
        title={tr("Activity log")}
        description={tr("All recorded activity in your portfolio.")}
      >
        <button
          type="button"
          className="btn inline-flex items-center gap-2"
          onClick={() => setRevision((value) => value + 1)}
          disabled={loading}
        >
          <RefreshCw size={16} />
          {tr("Refresh")}
        </button>
      </PageHead>

      <Notice message={failure} error />



      {loading ? (
        <Loading />
      ) : data && data.items.length > 0 ? (
        <div className="activity-log-panel">
          <ul className="activity-log-list">
            {data.items.map((item) => (
              <ActivityRow key={item.id} item={item} />
            ))}
          </ul>
        </div>
      ) : (
        <Empty>{tr("No activity records found.")}</Empty>
      )}

      <Pagination
        page={page + 1}
        pageSize={limit}
        total={total}
        loading={loading}
        onPageChange={(nextPage) => setPage(nextPage - 1)}
        onPageSizeChange={(size) => {
          setLimit(size);
          setPage(0);
        }}
      />
    </section>
  );
}
