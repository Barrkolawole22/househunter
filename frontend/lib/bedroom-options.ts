export const BEDROOM_OPTIONS = [
  "Room",
  "Self-contained",
  "1 Bedroom",
  "2 Bedroom",
  "3 Bedroom",
  "4+ Bedroom",
] as const;

export type BedroomOption = (typeof BEDROOM_OPTIONS)[number];
