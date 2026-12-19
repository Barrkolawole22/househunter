/**
 * In-memory version of buildSearchFilter (routes/listings.ts) for one listing:
 * "would this listing show up for these filters?". Used to check a newly approved
 * listing against saved searches without one database query per saved search.
 * Kept field-for-field in step with buildSearchFilter; tests/listingMatch.test.ts pins
 * the behaviour down.
 */
export interface MatchFilters {
  q?: string;
  area?: string;
  state?: string;
  bedrooms?: string;
  minPrice?: number;
  maxPrice?: number;
  verifiedOnly?: "true" | "false";
  hasVideo?: "true" | "false";
}

export interface MatchableListing {
  title: string;
  description?: string;
  areaTag: string;
  state?: string;
  bedrooms: string;
  price: number;
  poster: { ninVerified: boolean };
  video?: { url?: string } | null;
}

function contains(haystack: string | undefined, needle: string): boolean {
  return (haystack ?? "").toLowerCase().includes(needle.trim().slice(0, 80).toLowerCase());
}

export function listingMatches(listing: MatchableListing, f: MatchFilters): boolean {
  if (f.q?.trim()) {
    const hit = [listing.title, listing.areaTag, listing.state, listing.description].some((v) => contains(v, f.q!));
    if (!hit) return false;
  }
  if (f.area && !contains(listing.areaTag, f.area)) return false;
  if (f.state && listing.state !== f.state) return false;
  if (f.bedrooms) {
    const values = f.bedrooms.split(",").map((v) => v.trim()).filter(Boolean);
    if (values.length > 0 && !values.includes(listing.bedrooms)) return false;
  }
  if (f.minPrice != null && listing.price < f.minPrice) return false;
  if (f.maxPrice != null && listing.price > f.maxPrice) return false;
  if (f.verifiedOnly === "true" && !listing.poster.ninVerified) return false;
  if (f.hasVideo === "true" && !listing.video?.url) return false;
  return true;
}
