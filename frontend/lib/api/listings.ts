import { apiFetch } from "@/lib/api-client";
import type { Listing } from "@/lib/types";
import { filtersToSearchParams, type ListingFilters } from "@/lib/listing-filters";

/** GET /api/listings — legacy, unpaginated (capped at 200 server-side). Prefer searchListings. */
export async function getListings(filters?: {
  area?: string;
  state?: string;
  bedrooms?: string; // one value or comma-separated, matches the backend's parsing
  maxPrice?: number;
  verifiedOnly?: boolean;
}): Promise<Listing[]> {
  const params = new URLSearchParams();
  if (filters?.area) params.set("area", filters.area);
  if (filters?.state) params.set("state", filters.state);
  if (filters?.bedrooms) params.set("bedrooms", filters.bedrooms);
  if (filters?.maxPrice) params.set("maxPrice", String(filters.maxPrice));
  if (filters?.verifiedOnly) params.set("verifiedOnly", "true");
  const qs = params.toString();
  return apiFetch<Listing[]>(`/api/listings${qs ? `?${qs}` : ""}`);
}

export interface ListingSearchPage {
  items: Listing[];
  page: number;
  limit: number;
  total: number;
  hasMore: boolean;
}

/** GET /api/listings/search — server-side filtering, sorting and pagination. */
export async function searchListings(filters: ListingFilters, page = 1, limit = 20): Promise<ListingSearchPage> {
  const params = filtersToSearchParams(filters);
  params.set("page", String(page));
  params.set("limit", String(limit));
  return apiFetch<ListingSearchPage>(`/api/listings/search?${params.toString()}`);
}

export interface MapPin {
  id: string;
  title: string;
  price: number;
  bedrooms: string;
  areaTag: string;
  photoUrl?: string;
  lat: number; // area-level, rounded to ~1km on the server
  lng: number;
}

/** GET /api/listings/map — pins for the map view, same filters as search. */
export async function getMapPins(filters: ListingFilters): Promise<{ pins: MapPin[] }> {
  return apiFetch(`/api/listings/map?${filtersToSearchParams(filters).toString()}`);
}

/** GET /api/listings/:id */
export async function getListing(id: string): Promise<Listing | null> {
  try {
    return await apiFetch<Listing>(`/api/listings/${id}`);
  } catch {
    return null;
  }
}

/** POST /api/listings/:id/apply { slotId } — creates the application and, if a
 *  slot is given, books it in the same call. */
export async function applyToListing(
  id: string,
  slotId?: string
): Promise<{ success: boolean; applicationId: string; slotBooked: boolean; slotMessage?: string }> {
  return apiFetch(`/api/listings/${id}/apply`, { method: "POST", body: { slotId } });
}

/** POST /api/listings/:id/slots/:slotId/book — book/change a slot on an existing application. */
export async function bookInspectionSlot(
  id: string,
  slotId: string
): Promise<{ success: boolean; slot: { id: string; label: string; taken: boolean } }> {
  return apiFetch(`/api/listings/${id}/slots/${slotId}/book`, { method: "POST" });
}

/** POST /api/listings/:id/pay-deposit — marks this renter's application on this
 *  listing paid; the deposit itself is already committed from the wallet at apply time. */
export async function payDeposit(id: string): Promise<{ success: boolean }> {
  return apiFetch(`/api/listings/${id}/pay-deposit`, { method: "POST" });
}

/** POST /api/listings/:id/pay-balance { applicationId } — debits the wallet for the
 *  Balance Payment; call acceptListing() next to finalize acceptance. */
export async function payBalance(id: string, applicationId: string): Promise<{ success: boolean }> {
  return apiFetch(`/api/listings/${id}/pay-balance`, { method: "POST", body: { applicationId } });
}

/** POST /api/listings/:id/report { reason } */
export async function reportListing(id: string, reason: string): Promise<{ success: boolean }> {
  return apiFetch(`/api/listings/${id}/report`, { method: "POST", body: { reason } });
}

/** POST /api/users/:id/report { reason } — report a user's conduct. */
export async function reportUser(userId: string, reason: string): Promise<{ success: boolean }> {
  return apiFetch(`/api/users/${userId}/report`, { method: "POST", body: { reason } });
}

/** POST /api/users/:id/block — hide each other's listings; blocks applying to each other. */
export async function blockUser(userId: string): Promise<{ success: boolean }> {
  return apiFetch(`/api/users/${userId}/block`, { method: "POST" });
}

/** DELETE /api/users/:id/block */
export async function unblockUser(userId: string): Promise<{ success: boolean }> {
  return apiFetch(`/api/users/${userId}/block`, { method: "DELETE" });
}

/** GET /api/users/blocked */
export async function getBlockedUsers(): Promise<{ blocked: { userId: string; name: string }[] }> {
  return apiFetch(`/api/users/blocked`);
}
