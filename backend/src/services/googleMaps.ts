import { env } from "../config/env.js";

export async function reverseGeocode(
  lat: number,
  lng: number
): Promise<{ areaTag: string; formattedAddress: string; state?: string }> {
  if (!env.googleMapsApiKey) return { areaTag: "Unknown area", formattedAddress: "Unknown location" };
  const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${env.googleMapsApiKey}`;
  const res = await fetch(url);
  if (!res.ok) return { areaTag: "Unknown area", formattedAddress: "Unknown location" };
  const data = (await res.json()) as {
    results: { formatted_address: string; address_components: { long_name: string; types: string[] }[] }[];
  };
  const first = data.results?.[0];
  if (!first) return { areaTag: "Unknown area", formattedAddress: "Unknown location" };
  const neighborhood = first.address_components.find((c) => c.types.includes("neighborhood"));
  const locality = first.address_components.find((c) => c.types.includes("locality"));
  const state = first.address_components.find((c) => c.types.includes("administrative_area_level_1"));
  return {
    areaTag: [neighborhood?.long_name, locality?.long_name].filter(Boolean).join(", ") || first.formatted_address,
    formattedAddress: first.formatted_address,
    state: state?.long_name,
  };
}
