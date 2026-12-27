"use client";

import { useEffect, useRef, useState } from "react";

// A real Google Map via the Maps JavaScript API (the Embed API is not covered by the
// Maps Demo Key). NEXT_PUBLIC_GOOGLE_MAPS_API_KEY is public by design: restrict it in
// Google Cloud Console. The backend uses its own GOOGLE_MAPS_API_KEY.
// Demo keys allow 100 requests a day per API, and every map shown counts as one.

type LatLng = { lat: number; lng: number };

interface MapsApi {
  importLibrary(name: "maps"): Promise<{ Map: new (el: HTMLElement, options: object) => unknown }>;
  importLibrary(name: "marker"): Promise<{ AdvancedMarkerElement: new (options: object) => unknown }>;
}

type MapsWindow = Window & {
  google?: { maps?: MapsApi };
  __hhMapsReady?: () => void;
  gm_authFailure?: () => void;
};

const MAP_ID = process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID || "DEMO_MAP_ID";

let loader: Promise<MapsApi> | null = null;
let authFailed = false;
const authListeners = new Set<() => void>();

// The script must be added only once per page, however many maps are shown.
function loadMaps(apiKey: string): Promise<MapsApi> {
  if (loader) return loader;
  loader = new Promise<MapsApi>((resolve, reject) => {
    const w = window as MapsWindow;
    w.gm_authFailure = () => {
      authFailed = true;
      authListeners.forEach((notify) => notify());
    };
    w.__hhMapsReady = () => resolve(w.google!.maps!);
    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&v=weekly&loading=async&callback=__hhMapsReady`;
    script.async = true;
    script.onerror = () => {
      loader = null;
      script.remove();
      reject(new Error("Google Maps failed to load"));
    };
    document.head.appendChild(script);
  });
  return loader;
}

export function RealMap({
  lat,
  lng,
  zoom = 17,
  heightClassName = "h-[260px]",
  roundedClassName = "rounded-2xl",
}: LatLng & {
  zoom?: number;
  heightClassName?: string;
  roundedClassName?: string;
}) {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const containerRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!apiKey) return;
    let cancelled = false;
    const fail = () => {
      if (!cancelled) setFailed(true);
    };
    authListeners.add(fail);

    (async () => {
      try {
        const maps = await loadMaps(apiKey);
        const [{ Map }, { AdvancedMarkerElement }] = await Promise.all([
          maps.importLibrary("maps"),
          maps.importLibrary("marker"),
        ]);
        if (cancelled || !containerRef.current) return;
        if (authFailed) return fail();
        const position = { lat, lng };
        const map = new Map(containerRef.current, {
          center: position,
          zoom,
          mapId: MAP_ID,
          streetViewControl: false,
          mapTypeControl: false,
        });
        new AdvancedMarkerElement({ map, position });
      } catch (err) {
        console.error(err);
        fail();
      }
    })();

    return () => {
      cancelled = true;
      authListeners.delete(fail);
    };
  }, [apiKey, lat, lng, zoom]);

  if (!apiKey || failed) {
    return (
      <div
        className={`flex ${heightClassName} items-center justify-center ${roundedClassName} bg-paper px-4 text-center text-meta text-muted`}
      >
        <a
          href={`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`}
          target="_blank"
          rel="noreferrer"
          className="underline"
        >
          Map unavailable. Open this location in Google Maps
        </a>
      </div>
    );
  }

  return (
    <div className={`overflow-hidden ${roundedClassName} ${heightClassName}`}>
      <div ref={containerRef} role="region" aria-label="Location map" className="h-full w-full" />
    </div>
  );
}
