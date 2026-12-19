import { apiFetch } from "@/lib/api-client";
import type { filtersToSavedSearch } from "@/lib/listing-filters";

export type SavedSearchFilters = ReturnType<typeof filtersToSavedSearch>;

export interface SavedSearch {
  id: string;
  name: string;
  filters: SavedSearchFilters;
  alertsEnabled: boolean;
  lastMatchedAt: string | null;
  createdAt: string;
}

export function getSavedSearches(): Promise<{ savedSearches: SavedSearch[] }> {
  return apiFetch("/api/saved-searches");
}

export function createSavedSearch(input: { name: string; filters: SavedSearchFilters }): Promise<SavedSearch> {
  return apiFetch("/api/saved-searches", { method: "POST", body: input });
}

export function updateSavedSearch(id: string, patch: { name?: string; alertsEnabled?: boolean }): Promise<SavedSearch> {
  return apiFetch(`/api/saved-searches/${id}`, { method: "PATCH", body: patch });
}

export function deleteSavedSearch(id: string): Promise<void> {
  return apiFetch(`/api/saved-searches/${id}`, { method: "DELETE" });
}
