"use client";

import Link from "next/link";
import { useState } from "react";
import type { Listing } from "@/lib/types";
import { formatNaira } from "@/lib/format";
import { resolveUploadUrl } from "@/lib/api-client";
import { BEDROOM_TYPE_LABELS } from "@/lib/listing-taxonomy";
import { useAuth } from "@/lib/auth-context";
import { addToWatchlist, removeFromWatchlist } from "@/lib/api/watchlist";

/**
 * Listing card, redesigned. What changed and why:
 *  - The play button and "0:00" only appear when there IS a video. Video isn't
 *    required to publish, so most cards were showing a fake play button.
 *  - Price leads, large, in accent-ink (6.1:1). It was 14px amber at 2.6:1.
 *  - 4:3 photo instead of a 150px strip, with a photo count.
 *  - Save (watchlist) right on the card, a 44px target.
 *  - The card is an <article> with a stretched title link, so the save button is a
 *    real button and not nested inside a link (invalid, and screen readers trip on it).
 *  - Photos lazy-load, so a long feed doesn't download every image up front.
 */
export function ListingCard({ listing, priority = false }: { listing: Listing; priority?: boolean }) {
  const { isLoggedIn } = useAuth();
  const [saved, setSaved] = useState(listing.isWatchlisted);
  const [saving, setSaving] = useState(false);
  const photo = listing.photoUrls?.[0];
  const hasVideo = listing.hasVideo ?? (listing.durationLabel && listing.durationLabel !== "0:00");
  const href = `/listings/${listing.id}`;

  const toggleSave = async () => {
    if (!isLoggedIn) {
      window.location.href = `/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
      return;
    }
    if (saving) return;
    const next = !saved;
    setSaved(next); // optimistic
    setSaving(true);
    try {
      if (next) await addToWatchlist(listing.id);
      else await removeFromWatchlist(listing.id);
    } catch {
      setSaved(!next);
    } finally {
      setSaving(false);
    }
  };

  return (
    <article className="pressable lift relative overflow-hidden rounded-[var(--radius-card)] bg-card shadow-[0_1px_2px_rgba(23,24,28,0.06),0_8px_24px_-12px_rgba(23,24,28,0.18)]">
      <div className={`relative aspect-[4/3] overflow-hidden bg-paper-2 ${photo ? "" : listing.thumbnailGradient}`}>
        {photo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={resolveUploadUrl(photo)}
            alt=""
            loading={priority ? "eager" : "lazy"}
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover"
          />
        )}

        {listing.verified && (
          <span className="absolute left-3 top-3 flex h-7 items-center gap-1 rounded-full bg-card/95 px-2.5 text-caption font-bold text-primary">
            <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20 6 9 17l-5-5" />
            </svg>
            NIN verified
          </span>
        )}

        <button
          type="button"
          onClick={toggleSave}
          aria-pressed={saved}
          aria-label={saved ? `Remove ${listing.title} from saved` : `Save ${listing.title}`}
          className="pressable absolute right-2 top-2 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-card/95"
        >
          <svg
            aria-hidden="true"
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill={saved ? "currentColor" : "none"}
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
            className={saved ? "text-red" : "text-ink"}
          >
            <path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7Z" />
          </svg>
        </button>

        {hasVideo && (
          <span className="absolute bottom-3 left-3 flex h-7 items-center gap-1.5 rounded-full bg-[rgba(26,26,26,0.72)] px-2.5 text-caption font-semibold text-white">
            <svg aria-hidden="true" width="11" height="11" viewBox="0 0 24 24" fill="currentColor">
              <path d="M7 4v16l13-8z" />
            </svg>
            Video tour · {listing.durationLabel}
          </span>
        )}
        {(listing.photoUrls?.length ?? 0) > 1 && (
          <span className="absolute bottom-3 right-3 flex h-7 items-center rounded-full bg-[rgba(26,26,26,0.72)] px-2.5 text-caption font-semibold text-white">
            1 / {listing.photoUrls.length}
          </span>
        )}
      </div>

      <div className="px-4 pb-4 pt-3.5">
        <div className="flex items-baseline gap-1">
          <span className="text-heading font-bold tracking-tight text-accent-ink tabular-nums">
            {formatNaira(listing.price)}
          </span>
          <span className="text-meta text-muted">/ year</span>
        </div>
        <h3 className="mt-0.5 line-clamp-2 text-body font-semibold leading-snug">
          {/* Stretched link: the whole card is clickable, but stays one link. */}
          <Link href={href} className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">
            {listing.title}
          </Link>
        </h3>
        <div className="mt-0.5 truncate text-meta text-muted">
          {BEDROOM_TYPE_LABELS[listing.bedrooms]} · {listing.location || listing.areaTag}
          {listing.availableFromLabel ? ` · ${listing.availableFromLabel}` : ""}
        </div>
        {listing.poster.name && (
          <div className="mt-3 flex items-center gap-2.5 border-t border-line pt-3 text-meta text-muted">
            {listing.poster.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={resolveUploadUrl(listing.poster.avatarUrl)}
                alt=""
                loading="lazy"
                className="h-8 w-8 rounded-full object-cover"
              />
            ) : (
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-soft text-meta font-bold text-primary">
                {listing.poster.name.charAt(0).toUpperCase()}
              </span>
            )}
            <span className="truncate">
              <b className="font-semibold text-ink">{listing.poster.name}</b> · moving out
            </span>
          </div>
        )}
      </div>
    </article>
  );
}
