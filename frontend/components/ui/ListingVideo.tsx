import { resolveUploadUrl } from "@/lib/api-client";

/** A listing video. The id is a file URL (R2) or a Cloudflare Stream id (no slash). */
export function ListingVideo({ id, className = "aspect-video" }: { id: string; className?: string }) {
  const frame = `w-full rounded-[var(--radius-control)] bg-black ${className}`;
  return id.includes("/") ? (
    <video src={resolveUploadUrl(id)} controls playsInline preload="metadata" className={frame} />
  ) : (
    <iframe
      src={`https://iframe.videodelivery.net/${id}`}
      title="Listing video"
      allow="fullscreen; encrypted-media; picture-in-picture"
      allowFullScreen
      className={`border-0 ${frame}`}
    />
  );
}
