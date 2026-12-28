"use client";

import { useState } from "react";
import { resolveUploadUrl } from "@/lib/api-client";

/**
 * A listing video, shaped like the recording (phones usually record upright).
 * The id is a file URL (R2) or a Cloudflare Stream id (no slash).
 */
export function ListingVideo({ id }: { id: string }) {
  const [ratio, setRatio] = useState(9 / 16);
  // Width is capped so a tall video never runs past 70% of the screen height.
  const style = { aspectRatio: ratio, maxWidth: `calc(70dvh * ${ratio})` };
  const frame = "mx-auto block w-full rounded-[var(--radius-control)] bg-black";

  return id.includes("/") ? (
    <video
      src={resolveUploadUrl(id)}
      controls
      playsInline
      preload="metadata"
      onLoadedMetadata={(e) => {
        const { videoWidth, videoHeight } = e.currentTarget;
        if (videoWidth && videoHeight) setRatio(videoWidth / videoHeight);
      }}
      style={style}
      className={frame}
    />
  ) : (
    <iframe
      src={`https://iframe.videodelivery.net/${id}`}
      title="Listing video"
      allow="fullscreen; encrypted-media; picture-in-picture"
      allowFullScreen
      style={style}
      className={`border-0 ${frame}`}
    />
  );
}
