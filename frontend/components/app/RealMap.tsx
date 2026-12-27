"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";
import type { Map as LeafletMap } from "leaflet";

// A real map with OpenStreetMap tiles (Leaflet): no API key, billing or daily cap.
// The same tile settings as MapView; point NEXT_PUBLIC_MAP_TILE_URL at a tile
// provider when traffic grows.
const TILE_URL = process.env.NEXT_PUBLIC_MAP_TILE_URL || "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
const TILE_ATTRIBUTION =
  process.env.NEXT_PUBLIC_MAP_TILE_ATTRIBUTION || '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

const PIN_HTML =
  '<span style="display:block;width:22px;height:22px;border-radius:50% 50% 50% 0;background:#3F6614;border:2px solid #fff;box-shadow:0 3px 8px rgba(0,0,0,.3);transform:rotate(-45deg)"></span>';

export function RealMap({
  lat,
  lng,
  zoom = 17,
  heightClassName = "h-[260px]",
  roundedClassName = "rounded-2xl",
}: {
  lat: number;
  lng: number;
  zoom?: number;
  heightClassName?: string;
  roundedClassName?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);

  // Leaflet touches `window`, so it is loaded only in the browser.
  useEffect(() => {
    let disposed = false;
    let map: LeafletMap | null = null;
    (async () => {
      const L = await import("leaflet");
      if (disposed || !containerRef.current) return;
      map = L.map(containerRef.current, { scrollWheelZoom: false }).setView([lat, lng], zoom);
      L.tileLayer(TILE_URL, { attribution: TILE_ATTRIBUTION, maxZoom: 19 }).addTo(map);
      const icon = L.divIcon({ className: "", html: PIN_HTML, iconSize: [26, 26], iconAnchor: [13, 31] });
      L.marker([lat, lng], { icon, keyboard: false }).addTo(map);
    })();
    return () => {
      disposed = true;
      map?.remove();
    };
  }, [lat, lng, zoom]);

  return (
    // "isolate" keeps Leaflet's high z-index layers from covering the page's bottom bar.
    <div className={`relative isolate overflow-hidden ${roundedClassName} ${heightClassName}`}>
      <div ref={containerRef} role="region" aria-label="Location map" className="h-full w-full bg-paper-2" />
      <a
        href={`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`}
        target="_blank"
        rel="noreferrer"
        className="absolute right-2 top-2 z-[1000] rounded-lg bg-white/90 px-2.5 py-1.5 text-caption font-semibold text-black shadow"
      >
        Open in Google Maps
      </a>
    </div>
  );
}
