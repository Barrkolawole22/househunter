export const BEDROOM_TYPES = [
  "room",
  "studio",
  "1_bed",
  "2_bed",
  "3_bed",
  "4plus_bed",
  "duplex",
] as const;

export type BedroomType = (typeof BEDROOM_TYPES)[number];

export const BEDROOM_TYPE_LABELS: Record<BedroomType, string> = {
  room: "Room (self-contain)",
  studio: "Studio",
  "1_bed": "1 Bedroom",
  "2_bed": "2 Bedroom",
  "3_bed": "3 Bedroom",
  "4plus_bed": "4+ Bedroom",
  duplex: "Duplex",
};

export function isBedroomType(value: unknown): value is BedroomType {
  return typeof value === "string" && (BEDROOM_TYPES as readonly string[]).includes(value);
}
