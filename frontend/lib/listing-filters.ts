import { BEDROOM_TYPES, type BedroomType } from "@/lib/listing-taxonomy";

/**
 * One shape for "what the renter is looking for", shared by the home feed, the
 * filter sheet, the map, saved searches and the URL. Lives in the URL query string
 * so a search can be bookmarked, shared on WhatsApp, or restored on back/refresh.
 */
export interface ListingFilters {
  q: string;
  state: string;
  area: string;
  bedrooms: BedroomType[];
  minPrice: number | null;
  maxPrice: number | null;
  verifiedOnly: boolean;
  hasVideo: boolean;
  sort: "newest" | "price_asc" | "price_desc";
}

export const EMPTY_FILTERS: ListingFilters = {
  q: "",
  state: "",
  area: "",
  bedrooms: [],
  minPrice: null,
  maxPrice: null,
  verifiedOnly: false,
  hasVideo: false,
  sort: "newest",
};

export const SORT_LABELS: Record<ListingFilters["sort"], string> = {
  newest: "Newest",
  price_asc: "Price: low to high",
  price_desc: "Price: high to low",
};

const num = (v: string | null) => {
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

export function filtersFromSearchParams(sp: URLSearchParams): ListingFilters {
  const sort = sp.get("sort");
  return {
    q: sp.get("q") ?? "",
    state: sp.get("state") ?? "",
    area: sp.get("area") ?? "",
    bedrooms: (sp.get("bedrooms") ?? "")
      .split(",")
      .filter((b): b is BedroomType => (BEDROOM_TYPES as readonly string[]).includes(b)),
    minPrice: num(sp.get("minPrice")),
    maxPrice: num(sp.get("maxPrice")),
    verifiedOnly: sp.get("verifiedOnly") === "true",
    hasVideo: sp.get("hasVideo") === "true",
    sort: sort === "price_asc" || sort === "price_desc" ? sort : "newest",
  };
}

/** Only non-default values, so URLs stay short and readable. */
export function filtersToSearchParams(f: ListingFilters): URLSearchParams {
  const sp = new URLSearchParams();
  if (f.q.trim()) sp.set("q", f.q.trim());
  if (f.state) sp.set("state", f.state);
  if (f.area.trim()) sp.set("area", f.area.trim());
  if (f.bedrooms.length) sp.set("bedrooms", f.bedrooms.join(","));
  if (f.minPrice != null) sp.set("minPrice", String(f.minPrice));
  if (f.maxPrice != null) sp.set("maxPrice", String(f.maxPrice));
  if (f.verifiedOnly) sp.set("verifiedOnly", "true");
  if (f.hasVideo) sp.set("hasVideo", "true");
  if (f.sort !== "newest") sp.set("sort", f.sort);
  return sp;
}

/** Number shown on the Filters button. Search text and sort don't count. */
export function activeFilterCount(f: ListingFilters): number {
  return (
    (f.state ? 1 : 0) +
    (f.area.trim() ? 1 : 0) +
    (f.bedrooms.length ? 1 : 0) +
    (f.minPrice != null || f.maxPrice != null ? 1 : 0) +
    (f.verifiedOnly ? 1 : 0) +
    (f.hasVideo ? 1 : 0)
  );
}

/** The saved-search API takes the same field names as the search endpoint. */
export function filtersToSavedSearch(f: ListingFilters) {
  return {
    q: f.q.trim() || undefined,
    state: f.state || undefined,
    area: f.area.trim() || undefined,
    bedrooms: f.bedrooms.length ? f.bedrooms.join(",") : undefined,
    minPrice: f.minPrice ?? undefined,
    maxPrice: f.maxPrice ?? undefined,
    verifiedOnly: f.verifiedOnly ? ("true" as const) : undefined,
    hasVideo: f.hasVideo ? ("true" as const) : undefined,
  };
}

/** A readable default name for a saved search, e.g. "2 Bedroom in Lagos under ₦1.5M". */
export function describeFilters(f: ListingFilters, bedroomLabel: (b: BedroomType) => string): string {
  const parts: string[] = [];
  if (f.bedrooms.length) parts.push(f.bedrooms.map(bedroomLabel).join(" or "));
  else parts.push("Homes");
  const where = [f.area.trim(), f.state].filter(Boolean).join(", ");
  if (where) parts.push(`in ${where}`);
  if (f.q.trim()) parts.push(`matching "${f.q.trim()}"`);
  const money = (n: number) => (n >= 1_000_000 ? `₦${+(n / 1_000_000).toFixed(1)}M` : `₦${Math.round(n / 1000)}K`);
  if (f.maxPrice != null && f.minPrice != null) parts.push(`${money(f.minPrice)}–${money(f.maxPrice)}`);
  else if (f.maxPrice != null) parts.push(`under ${money(f.maxPrice)}`);
  else if (f.minPrice != null) parts.push(`over ${money(f.minPrice)}`);
  return parts.join(" ").slice(0, 80);
}
