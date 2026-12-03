import api from "./api";
export const base = "/api/real-estate";
export type Range = {
  preset: string;
  start: string;
  end: string;
  property_id: string;
  status?: string;
  category?: string;
};
export const initialRange: Range = {
  preset: "6",
  start: "",
  end: "",
  property_id: "",
};
export const rangeQuery = (r: Range) =>
  new URLSearchParams(
    Object.fromEntries(Object.entries(r).filter(([, v]) => v !== "")),
  ).toString();
export type CalendarEvent = {
  id: string;
  type: "contract_start" | "contract_end" | "rent_due" | "maintenance" | string;
  date: string;
  title: string;
  subtitle: string;
  property_id: number | null;
  property_name: string;
  amount: number | null;
  status: string;
  href: string;
};

export type CalendarEventsResponse = {
  start: string;
  end: string;
  events: CalendarEvent[];
  count: number;
};

export const platform = {
  calendarEvents: (start: string, end: string, propertyId?: string) => {
    const params = new URLSearchParams({ start, end });
    if (propertyId) params.set("property_id", propertyId);
    return api.get<CalendarEventsResponse>(
      `${base}/calendar/events?${params.toString()}`,
    );
  },
  analytics: (r: Range) =>
    api.get<any>(`${base}/dashboard/analytics?${rangeQuery(r)}`),
  followUpAlerts: () => api.get<any>(`${base}/alerts`),
  alerts: () => api.get<any>(`${base}/dashboard/alerts`),
  markAlertRead: (alertId: string) =>
    api.post<{ ok: boolean; is_read: boolean }>(`${base}/alerts/read`, {
      alert_id: alertId,
    }),
  markAlertUnread: (alertId: string) =>
    api.post<{ ok: boolean; is_read: boolean }>(`${base}/alerts/unread`, {
      alert_id: alertId,
    }),
  property: (id: string) => api.get<any>(`${base}/properties/${id}/overview`),
  unitsByProperty: (id: string) =>
    api.get<any[]>(`${base}/units?property_id=${encodeURIComponent(id)}`),
  unit: (id: string) => api.get<any>(`${base}/units/${id}`),
  tenant: (id: string) => api.get<any>(`${base}/tenants/${id}/overview`),
  contract: (id: string) => api.get<any>(`${base}/contracts/${id}/overview`),
  permissions: () =>
    api.get<Record<string, Record<string, boolean>>>(`${base}/permissions`),
  report: (kind: string, r: Range) =>
    api.get<any>(`${base}/reports/data?kind=${kind}&${rangeQuery(r)}`),
  maintenance: (archived = false) =>
    api.get<any[]>(`${base}/maintenance${archived ? "?archived=true" : ""}`),
};
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
