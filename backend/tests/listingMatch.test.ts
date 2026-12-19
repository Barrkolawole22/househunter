import { describe, it, expect } from "vitest";
import { listingMatches, type MatchableListing } from "../src/utils/listingMatch.js";

const listing: MatchableListing = {
  title: "2 bedroom flat, Sabo",
  description: "Quiet street near the railway",
  areaTag: "Sabo, Yaba",
  state: "Lagos",
  bedrooms: "2_bed",
  price: 1_500_000,
  poster: { ninVerified: true },
  video: null,
};

describe("listingMatches (saved-search alerts)", () => {
  it("matches with no filters", () => expect(listingMatches(listing, {})).toBe(true));
  it("text search covers title, area, state and description", () => {
    expect(listingMatches(listing, { q: "sabo" })).toBe(true);
    expect(listingMatches(listing, { q: "railway" })).toBe(true);
    expect(listingMatches(listing, { q: "lagos" })).toBe(true);
    expect(listingMatches(listing, { q: "lekki" })).toBe(false);
  });
  it("bedrooms accepts a comma list", () => {
    expect(listingMatches(listing, { bedrooms: "1_bed,2_bed" })).toBe(true);
    expect(listingMatches(listing, { bedrooms: "3_bed" })).toBe(false);
  });
  it("price range is inclusive at both ends", () => {
    expect(listingMatches(listing, { minPrice: 1_500_000, maxPrice: 1_500_000 })).toBe(true);
    expect(listingMatches(listing, { maxPrice: 1_499_999 })).toBe(false);
    expect(listingMatches(listing, { minPrice: 1_500_001 })).toBe(false);
  });
  it("state is exact, area is substring", () => {
    expect(listingMatches(listing, { state: "Lagos" })).toBe(true);
    expect(listingMatches(listing, { state: "Oyo" })).toBe(false);
    expect(listingMatches(listing, { area: "yaba" })).toBe(true);
  });
  it("verified-only and has-video", () => {
    expect(listingMatches(listing, { verifiedOnly: "true" })).toBe(true);
    expect(listingMatches({ ...listing, poster: { ninVerified: false } }, { verifiedOnly: "true" })).toBe(false);
    expect(listingMatches(listing, { hasVideo: "true" })).toBe(false);
    expect(listingMatches({ ...listing, video: { url: "https://x" } }, { hasVideo: "true" })).toBe(true);
  });
  it("regex syntax in a saved query is literal", () => {
    expect(listingMatches(listing, { q: ".*" })).toBe(false);
  });
});
