"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
import type { Map as LeafletMap, LayerGroup } from "leaflet";
import { getMapPins, type MapPin } from "@/lib/api/listings";
import type { ListingFilters } from "@/lib/listing-filters";
import { formatNaira } from "@/lib/format";
import { resolveUploadUrl } from "@/lib/api-client";

// OpenStreetMap's own tile server is fine to start with but asks heavy users to move
// to a tile provider. Point NEXT_PUBLIC_MAP_TILE_URL at one (MapTiler, Stadia,
// Carto...) when traffic grows; no code change needed.
const TILE_URL = process.env.NEXT_PUBLIC_MAP_TILE_URL || "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
const TILE_ATTRIBUTION =
  process.env.NEXT_PUBLIC_MAP_TILE_ATTRIBUTION || '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

const LAGOS: [number, number] = [6.5244, 3.3792];

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/**
 * Map browse. Pins sit at area level (the API rounds coordinates to ~1km), so the
 * map shows which neighbourhoods have homes without revealing any address; the
 * exact location stays behind viewing access as before. Several listings in one
 * area stack on the same spot, so each pin opens a list of what's there.
 */
export function MapView({ filters }: { filters: ListingFilters }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const layerRef = useRef<LayerGroup | null>(null);
  const [pins, setPins] = useState<MapPin[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getMapPins(filters)
      .then((res) => !cancelled && (setPins(res.pins), setError(null)))
      .catch(() => !cancelled && setError("Couldn't load the map. Check your connection and try again."));
    return () => {
      cancelled = true;
    };
  }, [filters]);

  // Leaflet touches `window`, so it is loaded only in the browser.
  useEffect(() => {
    let disposed = false;
    (async () => {
      const L = await import("leaflet");
      if (disposed || !containerRef.current || mapRef.current) return;
      const map = L.map(containerRef.current, { zoomControl: true, scrollWheelZoom: false }).setView(LAGOS, 11);
      L.tileLayer(TILE_URL, { attribution: TILE_ATTRIBUTION, maxZoom: 18 }).addTo(map);
      mapRef.current = map;
      layerRef.current = L.layerGroup().addTo(map);
    })();
    return () => {
      disposed = true;
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!pins) return;
    (async () => {
      const L = await import("leaflet");
      const map = mapRef.current;
      const layer = layerRef.current;
      if (!map || !layer) return;
      layer.clearLayers();

      const groups = new Map<string, MapPin[]>();
      for (const p of pins) {
        const key = `${p.lat},${p.lng}`;
        groups.set(key, [...(groups.get(key) ?? []), p]);
      }

      const bounds: [number, number][] = [];
      for (const group of groups.values()) {
        const { lat, lng } = group[0];
        bounds.push([lat, lng]);
        const label = group.length > 1 ? `${group.length} homes` : formatNaira(group[0].price, true);
        const icon = L.divIcon({
          className: "",
          html: `<span style="display:inline-flex;align-items:center;height:30px;padding:0 10px;border-radius:15px;background:#3F6614;color:#fff;font:600 13px/1 Inter,system-ui,sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.25);white-space:nowrap;transform:translate(-50%,-50%)">${escapeHtml(label)}</span>`,
          iconSize: [0, 0],
        });
        const list = group
          .slice(0, 8)
          .map(
            (p) =>
              `<a href="/listings/${encodeURIComponent(p.id)}" style="display:flex;gap:10px;align-items:center;padding:6px 0;color:#1A1A1A;text-decoration:none">${
                p.photoUrl
                  ? `<img src="${escapeHtml(resolveUploadUrl(p.photoUrl))}" alt="" style="width:52px;height:40px;object-fit:cover;border-radius:8px;flex:none">`
                  : ""
              }<span><b style="display:block;font-size:14px">${escapeHtml(formatNaira(p.price))}/yr</b><span style="font-size:13px">${escapeHtml(p.title)}</span></span></a>`
          )
          .join("");
        L.marker([lat, lng], { icon, keyboard: true, title: `${label}, ${group[0].areaTag}` })
          .bindPopup(
            `<div style="font-family:Inter,system-ui,sans-serif;min-width:220px"><div style="font-size:12px;color:#5C5F63;margin-bottom:4px">Around ${escapeHtml(group[0].areaTag)} · approximate area</div>${list}</div>`
          )
          .addTo(layer);
      }
      if (bounds.length) map.fitBounds(bounds, { padding: [40, 40], maxZoom: 13 });
    })();
  }, [pins]);

  return (
    <div className="relative">
      <div
        ref={containerRef}
        role="region"
        aria-label="Map of listings by area"
        className="h-[70dvh] min-h-[420px] w-full overflow-hidden rounded-[var(--radius-card)] bg-paper-2"
      />
      {pins && pins.length === 0 && (
        <div className="pointer-events-none absolute inset-x-0 top-4 mx-auto w-fit rounded-full bg-card px-4 py-2 text-meta shadow">
          No listings with a location match these filters.
        </div>
      )}
      {error && <p className="mt-3 text-center text-meta text-red">{error}</p>}
      <p className="mt-2 text-caption text-muted">
        Pins show the general area only. The exact address unlocks once you have viewing access.
      </p>
    </div>
  );
}
