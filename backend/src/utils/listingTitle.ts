import type { BedroomType } from "./listingTaxonomy.js";

const TITLE_LABELS: Record<BedroomType, string> = {
  room: "Self-contained Room",
  studio: "Studio",
  "1_bed": "1 Bedroom",
  "2_bed": "2 Bedroom",
  "3_bed": "3 Bedroom",
  "4plus_bed": "4+ Bedroom",
  duplex: "Duplex",
};

/** Titles are generated, so they can't name a different place or size. */
export function listingTitle(bedrooms: BedroomType, areaTag: string): string {
  return `${TITLE_LABELS[bedrooms]} in ${areaTag}`;
}
