// A real Google Map (actual streets, buildings, labeled businesses), via the Maps
// Embed API. Needs NEXT_PUBLIC_GOOGLE_MAPS_API_KEY — see .env.example. This key is
// safe to expose client-side; it's meant to be public and secured via HTTP-referrer
// restrictions in Google Cloud Console, not secrecy (unlike the backend's server-side
// GOOGLE_MAPS_API_KEY used for reverse geocoding, which stays server-only).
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
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

  if (!apiKey) {
    return (
      <div
        className={`flex ${heightClassName} items-center justify-center ${roundedClassName} bg-paper px-4 text-center text-meta text-muted`}
      >
        Map unavailable — NEXT_PUBLIC_GOOGLE_MAPS_API_KEY isn&apos;t set.
      </div>
    );
  }

  const src = `https://www.google.com/maps/embed/v1/place?key=${apiKey}&q=${lat},${lng}&zoom=${zoom}&maptype=roadmap`;

  return (
    <div className={`overflow-hidden ${roundedClassName} ${heightClassName}`}>
      <iframe
        title="Location map"
        src={src}
        width="100%"
        height="100%"
        style={{ border: 0 }}
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
      />
    </div>
  );
}
