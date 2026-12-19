import { apiFetch } from "@/lib/api-client";
import type { Listing } from "@/lib/types";

/** GET /api/watchlist */
export async function getWatchlist(): Promise<Listing[]> {
  return apiFetch<Listing[]>("/api/watchlist");
}

/** POST /api/watchlist/:listingId */
export async function addToWatchlist(listingId: string): Promise<{ success: boolean }> {
  return apiFetch(`/api/watchlist/${listingId}`, { method: "POST" });
}

/** DELETE /api/watchlist/:listingId */
export async function removeFromWatchlist(listingId: string): Promise<{ success: boolean }> {
  return apiFetch(`/api/watchlist/${listingId}`, { method: "DELETE" });
}

export type WatchlistNotificationPrefs = { email: boolean; push: boolean };

/** GET /api/watchlist/notification-prefs */
export async function getNotificationPrefs(): Promise<WatchlistNotificationPrefs> {
  return apiFetch<WatchlistNotificationPrefs>("/api/watchlist/notification-prefs");
}

/** PATCH /api/watchlist/notification-prefs { email, push } */
export async function updateNotificationPrefs(prefs: {
  email: boolean;
  push: boolean;
}): Promise<{ success: boolean }> {
  return apiFetch("/api/watchlist/notification-prefs", { method: "PATCH", body: prefs });
}
