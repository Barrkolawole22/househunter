export interface Fix {
  lat: number;
  lng: number;
  accuracy: number;
}

/**
 * A fresh location reading. Waits for one accurate to `target` metres; after the
 * timeout it returns the best it got, and the caller decides if that's good enough.
 */
export function getFix(target = 100, timeoutMs = 20_000): Promise<Fix> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      reject(new Error("This browser can't share your location. Open GoodNeighbour in Chrome or Safari."));
      return;
    }
    let best: Fix | null = null;
    const finish = (error?: GeolocationPositionError) => {
      clearTimeout(timer);
      navigator.geolocation.clearWatch(watch);
      if (best) resolve(best);
      else {
        reject(
          new Error(
            error?.code === 1
              ? "Location is blocked. Allow location for this site in your browser settings, then try again."
              : "Couldn't get your location. Turn location on, move near a window and try again."
          )
        );
      }
    };
    const timer = setTimeout(() => finish(), timeoutMs);
    const watch = navigator.geolocation.watchPosition(
      ({ coords }) => {
        const fix = { lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy };
        if (!best || fix.accuracy < best.accuracy) best = fix;
        if (fix.accuracy <= target) finish();
      },
      (error) => {
        if (error.code === 1) finish(error);
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: timeoutMs }
    );
  });
}

/** For an early warning on the phone only; the server makes the real decision. */
export function distanceMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h)));
}
