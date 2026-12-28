import { env } from "../config/env.js";

/**
 * Turns a live pin into the listing's address. The poster never types it.
 * Google Geocoding v4 first, OpenStreetMap (Nominatim, light use) if that fails.
 * Returns null when neither can name the place, so callers can refuse to publish.
 */
export interface PinAddress {
  areaTag: string; // neighbourhood level only: shown to everyone, so never the street
  formattedAddress: string; // hidden until a renter has viewing access
  state?: string;
}

function build(area: (string | undefined)[], formattedAddress: string, state?: string): PinAddress | null {
  const cleanState = state?.replace(/ State$/i, "");
  const parts = [...new Set([...area, cleanState].filter((p): p is string => Boolean(p)))];
  if (!parts.length || !formattedAddress) return null;
  return { areaTag: parts.slice(0, 2).join(", "), formattedAddress, state: cleanState };
}

async function getJson(url: string, headers: Record<string, string>): Promise<any> {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

async function fromGoogle(lat: number, lng: number): Promise<PinAddress | null> {
  if (!env.googleMapsApiKey) return null;
  const data = await getJson(`https://geocode.googleapis.com/v4/geocode/location/${lat},${lng}`, {
    "X-Goog-Api-Key": env.googleMapsApiKey,
    "X-Goog-FieldMask": "results.formattedAddress,results.addressComponents",
  });
  const first = data.results?.[0];
  if (!first) return null;
  const find = (...types: string[]): string | undefined =>
    first.addressComponents?.find((c: any) => c.types?.some((t: string) => types.includes(t)))?.longText;
  return build(
    [find("neighborhood", "sublocality"), find("locality", "administrative_area_level_2")],
    first.formattedAddress,
    find("administrative_area_level_1")
  );
}

async function fromOpenStreetMap(lat: number, lng: number): Promise<PinAddress | null> {
  const data = await getJson(
    `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18&accept-language=en`,
    { "User-Agent": "GoodNeighbour/1.0 (househunter.ng)" }
  );
  const a = data.address;
  if (!a) return null;
  return build(
    [a.neighbourhood ?? a.suburb ?? a.quarter, a.city ?? a.town ?? a.village ?? a.county],
    data.display_name,
    a.state
  );
}

export async function reverseGeocode(lat: number, lng: number): Promise<PinAddress | null> {
  for (const source of [fromGoogle, fromOpenStreetMap]) {
    try {
      const found = await source(lat, lng);
      if (found) return found;
    } catch (err) {
      console.error("Reverse geocoding failed:", err instanceof Error ? err.message : err);
    }
  }
  return null;
}
