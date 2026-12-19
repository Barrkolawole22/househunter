import { apiFetch } from "@/lib/api-client";

export interface AppNotification {
  id: string;
  type: string;
  title: string;
  message: string;
  listingId?: string;
  applicationId?: string;
  read: boolean;
  createdAt: string;
}

/** GET /api/notifications */
export async function getNotifications(): Promise<{
  unreadCount: number;
  notifications: AppNotification[];
}> {
  return apiFetch("/api/notifications");
}

/** POST /api/notifications/:id/read */
export async function markNotificationRead(id: string): Promise<{ success: boolean }> {
  return apiFetch(`/api/notifications/${id}/read`, { method: "POST" });
}

/** POST /api/notifications/read-all */
export async function markAllNotificationsRead(): Promise<{ success: boolean }> {
  return apiFetch("/api/notifications/read-all", { method: "POST" });
}
