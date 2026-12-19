import { ArrowUpRightIcon } from "@/components/icons/Icons";

interface MapPreviewProps {
  variant?: "approximate" | "exact";
  mapsUrl?: string;
}

/**
 * Stylized map preview matching the mockup's hand-drawn grid + road +
 * pin treatment (no real map tiles at this size). "approximate" shows
 * the pre-deposit blur note; "exact" is used post-deposit / on the
 * post-a-house pin-location screen.
 */
export function MapPreview({ variant = "approximate", mapsUrl = "https://maps.google.com" }: MapPreviewProps) {
  return (
    <a
      href={variant === "exact" ? mapsUrl : undefined}
      target={variant === "exact" ? "_blank" : undefined}
      rel="noreferrer"
      className="relative mb-4 block h-[140px] overflow-hidden rounded-2xl"
      style={{
        background:
          "repeating-linear-gradient(0deg, transparent, transparent 28px, rgba(23,24,28,0.08) 28px, rgba(23,24,28,0.08) 30px), repeating-linear-gradient(90deg, transparent, transparent 28px, rgba(23,24,28,0.08) 28px, rgba(23,24,28,0.08) 30px), #E4E0D2",
      }}
    >
      <div className="absolute left-0 right-0 top-[44%] h-2.5 bg-[#D7CBAE]" />
      <div className="absolute bottom-0 top-0 left-[62%] w-2.5 bg-[#D7CBAE]" />
      <div
        className="absolute h-[22px] w-[22px] rounded-[50%_50%_50%_0] bg-green-accent shadow-[0_3px_8px_rgba(0,0,0,0.25)]"
        style={{ left: "62%", top: "44%", transform: "translate(-50%, -100%) rotate(-45deg)" }}
      />
      {variant === "approximate" ? (
        <div className="absolute left-2.5 top-2.5 rounded-lg bg-ink/65 px-2 py-1 font-data text-caption text-white">
          APPROX. AREA UNTIL DEPOSIT PAID
        </div>
      ) : (
        <div className="absolute right-2.5 bottom-2.5 flex items-center gap-1 rounded-[9px] bg-white/92 px-2.5 py-1.5 text-caption font-semibold text-blue">
          <ArrowUpRightIcon size={13} />
          Open in Google Maps
        </div>
      )}
    </a>
  );
}
