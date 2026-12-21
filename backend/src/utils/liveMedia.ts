/**
 * Rules for live (in-app camera) listing media. Pure functions, so the accept/reject
 * behaviour can be tested without a database.
 *
 * A web page cannot prove where a phone is: browser location can be faked. These
 * checks stop casual fakes; staff flags catch more.
 */
export const LIVE_RULES = {
  maxDistanceMeters: 150,
  maxAccuracyMeters: 100,
  maxAgeMs: 2 * 60_000,
  maxFutureSkewMs: 30_000,
  minLivePhotos: 3,
  minLiveVideos: 1,
  maxPhotos: 12,
  maxVideoSeconds: 90,
} as const;

export interface Fix {
  lat: number;
  lng: number;
  accuracyMeters: number;
  capturedAt: Date;
}

export interface MediaMeta {
  key: string; // photo URL, or Cloudflare Stream id for a video
  kind: "photo" | "video";
  source: "live" | "uploaded";
  lat?: number;
  lng?: number;
  accuracyMeters?: number;
  capturedAt?: Date;
  addedAt?: Date;
}

export function distanceMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Accuracy and freshness of one location fix. Returns the error to show, or null. */
export function checkFix(fix: Fix, now: number): string | null {
  const { lat, lng, accuracyMeters } = fix;
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat === 0 && lng === 0)) {
    return "Your phone didn't give a usable location. Turn location on and try again.";
  }
  if (!Number.isFinite(accuracyMeters) || accuracyMeters <= 0) {
    return "Your phone didn't say how accurate its location is. Try again.";
  }
  if (accuracyMeters > LIVE_RULES.maxAccuracyMeters) {
    return `Your location is only accurate to ${Math.round(accuracyMeters)} m. We need ${LIVE_RULES.maxAccuracyMeters} m or better: move near a window or outside and try again.`;
  }
  const age = now - fix.capturedAt.getTime();
  if (!Number.isFinite(age) || age > LIVE_RULES.maxAgeMs) return "That capture is more than 2 minutes old. Capture it again.";
  if (age < -LIVE_RULES.maxFutureSkewMs) return "The capture time is in the future. Reload the page and try again.";
  return null;
}

/** A live capture: a good fix that is also at the property. */
export function checkCapture(fix: Fix, pin: { lat: number; lng: number }, now: number): string | null {
  const bad = checkFix(fix, now);
  if (bad) return bad;
  const d = distanceMeters(fix, pin);
  if (d > LIVE_RULES.maxDistanceMeters) {
    return `You're ${Math.round(d)} m from the listing location. Go to the property to record.`;
  }
  return null;
}

type Pin = { lat?: number | null; lng?: number | null; capturedAt?: Date | null } | null | undefined;

/** A pin counts only if it was taken live (older pins have no capture time). */
export function isLivePin(pin: Pin): pin is { lat: number; lng: number; capturedAt: Date } {
  return Boolean(pin && pin.capturedAt && typeof pin.lat === "number" && typeof pin.lng === "number");
}

export interface MediaSet {
  pin: Pin;
  photoUrls: string[];
  videoId?: string | null;
  meta: MediaMeta[];
}

export function liveCounts(set: MediaSet): { photos: number; videos: number } {
  const { pin, meta } = set;
  if (!isLivePin(pin)) return { photos: 0, videos: 0 };
  const live = new Set(
    meta
      .filter(
        (m) =>
          m.source === "live" &&
          typeof m.lat === "number" &&
          typeof m.lng === "number" &&
          distanceMeters({ lat: m.lat, lng: m.lng }, pin) <= LIVE_RULES.maxDistanceMeters
      )
      .map((m) => m.key)
  );
  return {
    photos: set.photoUrls.filter((u) => live.has(u)).length,
    videos: set.videoId && live.has(set.videoId) ? 1 : 0,
  };
}

/** Why the listing's media isn't ready yet, or null. Also the gallery unlock rule. */
export function liveMediaProblem(set: MediaSet): string | null {
  if (!isLivePin(set.pin)) return "Pin the property's location while you're there first.";
  const c = liveCounts(set);
  const need: string[] = [];
  const photos = LIVE_RULES.minLivePhotos - c.photos;
  if (photos > 0) need.push(`${photos} more live photo${photos === 1 ? "" : "s"}`);
  if (c.videos < LIVE_RULES.minLiveVideos) need.push("a live video");
  return need.length ? `Still needed from the in-app camera: ${need.join(" and ")}.` : null;
}

export interface ReviewItem {
  kind: "photo" | "video";
  url?: string;
  videoId?: string;
  source: "live" | "uploaded";
  distanceMeters?: number;
  accuracyMeters?: number;
  capturedAt?: Date;
  lat?: number;
  lng?: number;
  flags: string[];
}

/** What staff see for each photo and video. Anything without a record is "uploaded". */
export function reviewItems(set: MediaSet & { uploadedVideoId?: string | null }): ReviewItem[] {
  const byKey = new Map(set.meta.map((m) => [m.key, m]));
  const one = (kind: "photo" | "video", key: string): ReviewItem => {
    const m = byKey.get(key);
    const item: ReviewItem = { kind, source: m?.source ?? "uploaded", flags: [] };
    if (kind === "photo") item.url = key;
    else item.videoId = key;
    if (m?.source !== "live" || typeof m.lat !== "number" || typeof m.lng !== "number") return item;
    Object.assign(item, { lat: m.lat, lng: m.lng, accuracyMeters: m.accuracyMeters, capturedAt: m.capturedAt });
    if (isLivePin(set.pin)) {
      item.distanceMeters = Math.round(distanceMeters({ lat: m.lat, lng: m.lng }, set.pin));
      if (item.distanceMeters > LIVE_RULES.maxDistanceMeters) item.flags.push("Too far from the pin");
    }
    if ((m.accuracyMeters ?? 99) < 3) item.flags.push("Unusually precise location (possible fake)");
    return item;
  };
  return [
    ...set.photoUrls.map((u) => one("photo", u)),
    ...(set.videoId ? [one("video", set.videoId)] : []),
    ...(set.uploadedVideoId ? [one("video", set.uploadedVideoId)] : []),
  ];
}

export function listingFlags(items: ReviewItem[], othersAtSamePoint: number): string[] {
  const flags: string[] = [];
  if (othersAtSamePoint > 0) {
    flags.push(`Identical coordinates appear on ${othersAtSamePoint} listing(s) by other people`);
  }
  const live = items.filter((i) => i.source === "live" && i.lat !== undefined);
  if (live.length >= 4 && new Set(live.map((i) => `${i.lat},${i.lng}`)).size === 1) {
    flags.push("Every live capture reports exactly the same point");
  }
  return flags;
}
