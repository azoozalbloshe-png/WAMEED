import apiClient from "./api";

export type UserSession = {
  id: number;
  device_name: string | null;
  browser: string | null;
  ip_address: string | null;
  created_at: string;
  last_seen_at: string;
  expires_at: string;
  is_current: boolean;
};

export const sessionService = {
  list(): Promise<UserSession[]> {
    return apiClient.get<UserSession[]>("/api/auth/sessions");
  },

  revoke(sessionId: number): Promise<{ message: string }> {
    return apiClient.delete<{ message: string }>(
      `/api/auth/sessions/${sessionId}`,
    );
  },

  revokeOthers(): Promise<{
    message: string;
    revoked_count: number;
  }> {
    return apiClient.post<{
      message: string;
      revoked_count: number;
    }>("/api/auth/sessions/revoke-others");
  },
};
