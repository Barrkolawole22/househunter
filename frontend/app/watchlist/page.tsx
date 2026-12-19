"use client";

import { useState } from "react";
import Link from "next/link";
import { AppScreen } from "@/components/app/AppScreen";
import { TopBar } from "@/components/app/TopBar";
import { BottomNav } from "@/components/app/BottomNav";
import { VerificationSeal } from "@/components/ui/VerificationSeal";
import { HomeFeedSkeleton } from "@/components/ui/Skeleton";
import { useCachedData, isList, isObjectWith } from "@/lib/use-cached-data";
import {
  getWatchlist,
  getNotificationPrefs,
  updateNotificationPrefs,
  type WatchlistNotificationPrefs,
} from "@/lib/api/watchlist";
import { formatNaira } from "@/lib/format";
import { resolveUploadUrl } from "@/lib/api-client";
import type { Listing } from "@/lib/types";
import { RequireAuth } from "@/components/app/RequireAuth";
import { ActivityTabs } from "@/components/app/ActivityTabs";

function Toggle({
  on,
  onClick,
  label,
  disabled,
}: {
  on: boolean;
  onClick: () => void;
  label: string;
  disabled?: boolean;
}) {
  // 44px tap area around a 40x24 switch; role="switch" so screen readers say on/off.
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className="-m-2.5 flex-shrink-0 p-2.5 disabled:opacity-50"
    >
      <span className={`relative block h-6 w-10 rounded-full transition-colors ${on ? "bg-primary" : "bg-paper-2"}`}>
        <span
          className={`absolute top-[3px] h-[18px] w-[18px] rounded-full bg-white shadow-sm transition-all ${
            on ? "right-[3px]" : "left-[3px]"
          }`}
        />
      </span>
    </button>
  );
}

function WatchlistPage() {
  const { data: listings, isLoading } = useCachedData<Listing[]>("watchlist", getWatchlist, { validate: isList });
  // The toggles used to start "on" every time, whatever the user had saved. Now they
  // load the saved prefs, show the change straight away, and roll back if the save fails.
  const { data: savedPrefs } = useCachedData<WatchlistNotificationPrefs>(
    "watchlist-prefs",
    getNotificationPrefs,
    { validate: isObjectWith("email", "push"), onError: "return" }
  );
  const [override, setOverride] = useState<WatchlistNotificationPrefs | null>(null);
  const [saving, setSaving] = useState(false);
  const [prefsError, setPrefsError] = useState("");
  const prefs = override ?? savedPrefs;

  const setPref = async (key: keyof WatchlistNotificationPrefs) => {
    if (!prefs || saving) return;
    const previous = prefs;
    const next = { ...prefs, [key]: !prefs[key] };
    setOverride(next);
    setSaving(true);
    setPrefsError("");
    try {
      await updateNotificationPrefs(next);
    } catch {
      setOverride(previous);
      setPrefsError("Couldn't save that change. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppScreen bottomNav={<BottomNav />}>
      <TopBar locationLabel={`Watching (${listings?.length ?? "…"})`} />
      <ActivityTabs />

      {isLoading || !listings ? (
        <HomeFeedSkeleton />
      ) : (
        <>
          {listings.length === 0 ? (
            <div className="px-5 py-8 text-center text-meta text-muted">
              Nothing on your watchlist yet — tap the watchlist button on any listing to save it here.
            </div>
          ) : (
            listings.map((listing) => (
              <Link
                key={listing.id}
                href={`/listings/${listing.id}`}
                className="pressable mx-5 mb-3 flex items-center gap-3 rounded-[var(--radius-card)] border border-line bg-card p-3"
              >
                <div
                  className={`relative h-[72px] w-[72px] flex-shrink-0 overflow-hidden rounded-[var(--radius-control)] bg-paper-2 ${
                    listing.photoUrls?.[0] ? "" : listing.thumbnailGradient
                  }`}
                >
                  {listing.photoUrls?.[0] && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={resolveUploadUrl(listing.photoUrls[0])}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="absolute inset-0 h-full w-full object-cover"
                    />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-body font-semibold">{listing.title}</div>
                  <div className="truncate text-meta text-muted">{listing.areaTag}</div>
                  <div className="mt-0.5 text-meta font-semibold text-accent-ink">
                    {formatNaira(listing.price)}/yr
                  </div>
                </div>
                {listing.verified && <VerificationSeal size="sm" color="green" />}
              </Link>
            ))
          )}

          <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
            <div>
              <div className="text-meta font-medium">Email me updates</div>
              <div className="mt-0.5 text-caption text-muted">
                When the rent changes or the place is taken
              </div>
            </div>
            <Toggle on={prefs?.email ?? false} onClick={() => setPref("email")} label="Email me updates" disabled={!prefs || saving} />
          </div>
          <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
            <div>
              <div className="text-meta font-medium">Web push notifications</div>
              <div className="mt-0.5 text-caption text-muted">
                The same alerts, plus a reminder 2 days before move-out and on the day
              </div>
            </div>
            <Toggle on={prefs?.push ?? false} onClick={() => setPref("push")} label="Web push notifications" disabled={!prefs || saving} />
          </div>
          {prefsError && (
            <p role="alert" className="px-5 pt-3 text-meta text-red">
              {prefsError}
            </p>
          )}
        </>
      )}
    </AppScreen>
  );
}

export default function WatchlistPageWrapper() {
  return (
    <RequireAuth>
      <WatchlistPage />
    </RequireAuth>
  );
}
