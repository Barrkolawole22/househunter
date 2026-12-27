import { env } from "../config/env.js";

interface GeocodeV4Response {
  results?: {
    formattedAddress?: string;
    addressComponents?: { longText: string; types?: string[] }[];
  }[];
}

const UNKNOWN = { areaTag: "Unknown area", formattedAddress: "Unknown location" };

/** Geocoding API v4 (the version the Maps Demo Key supports). Never throws. */
export async function reverseGeocode(
  lat: number,
  lng: number
): Promise<{ areaTag: string; formattedAddress: string; state?: string }> {
  if (!env.googleMapsApiKey) return UNKNOWN;

  try {
    const res = await fetch(`https://geocode.googleapis.com/v4/geocode/location/${lat},${lng}`, {
      headers: {
        "X-Goog-Api-Key": env.googleMapsApiKey,
        "X-Goog-FieldMask": "results.formattedAddress,results.addressComponents",
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      console.error(`Reverse geocoding failed (${res.status}): ${(await res.text()).slice(0, 300)}`);
      return UNKNOWN;
    }

    const data = (await res.json()) as GeocodeV4Response;
    const first = data.results?.[0];
    if (!first?.formattedAddress) return UNKNOWN;

    const find = (type: string) => first.addressComponents?.find((c) => c.types?.includes(type))?.longText;

    return {
      areaTag: [find("neighborhood"), find("locality")].filter(Boolean).join(", ") || first.formattedAddress,
      formattedAddress: first.formattedAddress,
      state: find("administrative_area_level_1"),
    };
  } catch (err) {
    console.error("Reverse geocoding failed:", err instanceof Error ? err.message : err);
    return UNKNOWN;
  }
}
