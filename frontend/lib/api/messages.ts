import { apiFetch } from "@/lib/api-client";

export interface ChatMessage {
  id: string;
  senderId: string;
  mine: boolean;
  body: string;
  createdAt: string;
  // On messages you sent: deliveredAt = their app received it, readAt = they opened
  // the thread. Both null = sent, not yet delivered.
  deliveredAt: string | null;
  readAt: string | null;
}

/** GET /api/inspections/:applicationId/messages */
export function getMessages(applicationId: string): Promise<{ party: "poster" | "applicant"; messages: ChatMessage[] }> {
  return apiFetch(`/api/inspections/${applicationId}/messages`);
}

/** POST /api/inspections/:applicationId/messages { body } */
export function sendMessage(applicationId: string, body: string): Promise<{ id: string; createdAt: string }> {
  return apiFetch(`/api/inspections/${applicationId}/messages`, { method: "POST", body: { body } });
}

/** GET /api/inspections/unread-count — total unread messages across all of this
 *  user's chat threads. Drives the nav badge. */
export function getUnreadMessageCount(): Promise<{ count: number }> {
  return apiFetch("/api/inspections/unread-count");
}

export interface ChatThread {
  applicationId: string;
  listingId: string;
  listingTitle: string;
  otherPartyName: string;
  party: "poster" | "applicant";
  slotLabel: string;
  lastMessage: { body: string; createdAt: string; mine: boolean } | null;
  unreadCount: number;
  activityAt: string;
}

/** GET /api/inspections/threads — every chat thread this user is part of, for the
 *  Messages tab/inbox. */
export function getThreads(): Promise<{ threads: ChatThread[] }> {
  return apiFetch("/api/inspections/threads");
}
