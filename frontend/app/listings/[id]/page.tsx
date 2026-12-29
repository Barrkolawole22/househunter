"use client";

import { PhoneGate } from "@/components/app/PhoneGate";
import { use, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppScreen } from "@/components/app/AppScreen";
import { PriceBreakdownCard } from "@/components/app/PriceBreakdownCard";
import { MapPreview } from "@/components/app/MapPreview";
import { ListingVideo } from "@/components/ui/ListingVideo";
import { RealMap } from "@/components/app/RealMap";
import { ListingDetailSkeleton } from "@/components/ui/Skeleton";
import { useCachedData } from "@/lib/use-cached-data";
import { getListing, applyToListing, bookInspectionSlot, reportListing, reportUser, blockUser } from "@/lib/api/listings";
import { RatingDisplay } from "@/components/ui/StarRating";
import { ChatIcon } from "@/components/icons/Icons";
import { KebabMenu } from "@/components/ui/KebabMenu";
import { addToWatchlist, removeFromWatchlist } from "@/lib/api/watchlist";
import { useAuth } from "@/lib/auth-context";
import { formatNaira } from "@/lib/format";
import { ApiError, resolveUploadUrl } from "@/lib/api-client";
import { BEDROOM_TYPE_LABELS } from "@/lib/listing-taxonomy";
import type { Listing } from "@/lib/types";
import { usePublicConfig } from "@/lib/api/config";


/**
 * Listing detail, rebuilt to the redesign mockup. All the behaviour is unchanged:
 * visibility tiers, apply / book / message-first, watchlist, report and block,
 * contact unlock. What changed is the layout:
 *  - full-width photo with back, share and save on top of it
 *  - price first, then title; the poster's description is finally shown
 *  - "What you pay" explains the deposit-then-balance order
 *  - inspection slots as large tap targets, taken ones crossed out
 *  - one clear booking bar at the bottom on phones; a sticky side panel on desktop
 *  - the "Response time ~3 hrs" tile is gone: the server sent that same made-up
 *    figure for every listing, so it told renters nothing true
 */
export default function ListingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { viewingDeposit } = usePublicConfig();
  const { id } = use(params);
  const router = useRouter();
  const { isLoggedIn, user } = useAuth();
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  const [watchlisted, setWatchlisted] = useState(false);
  const [reported, setReported] = useState(false);
  const [userReported, setUserReported] = useState(false);
  const [userBlocked, setUserBlocked] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [activePhoto, setActivePhoto] = useState(0);
  const [shared, setShared] = useState(false);
  // Declared with the other hooks because of the early return below (Rules of Hooks).
  const [messagingFirst, setMessagingFirst] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const { data: listing, isLoading, refresh } = useCachedData<Listing | null>(`listing-${id}`, () =>
    getListing(id)
  );

  // Reset the gallery and the saved state when a different listing (or fresh data)
  // arrives. Done during render rather than in an effect, as React recommends.
  const syncKey = listing ? `${listing.id}:${listing.isWatchlisted}` : "";
  const [lastSyncKey, setLastSyncKey] = useState("");
  if (listing && syncKey !== lastSyncKey) {
    if (!lastSyncKey.startsWith(`${listing.id}:`)) setActivePhoto(0);
    setLastSyncKey(syncKey);
    setWatchlisted(listing.isWatchlisted);
  }

  if (isLoading || !listing) {
    return (
      <AppScreen wide>
        <ListingDetailSkeleton />
      </AppScreen>
    );
  }

  // Tier 2: registered (any role). Tier 3: registered AND holds the viewing deposit.
  // Tier 1 (neither) sees only what the backend already stripped the response down to.
  const isRegistered = isLoggedIn;
  // A deposit already in use on open applications ("held") still counts: one
  // top-up covers every listing (same rule as hasViewingDeposit on the backend).
  const heldDeposit = user?.walletBreakdown?.held_for_inspections ?? 0;
  const hasViewingAccess =
    listing.isOwner || (isLoggedIn && (user?.walletBalance ?? 0) + heldDeposit >= viewingDeposit);

  const defaultSlot = listing.inspectionSlots.find((s) => !s.taken && !s.expired)?.id ?? null;
  const activeSlot = selectedSlot ?? defaultSlot;
  const activeSlotLabel = listing.inspectionSlots.find((s) => s.id === activeSlot)?.label;
  const photos = listing.photoUrls ?? [];
  const scheduled = Boolean(listing.myApplicationId && listing.hasContactAccess);

  const handleScheduleClick = () => {
    if (!isLoggedIn) {
      router.push(`/login?redirect=${encodeURIComponent(`/listings/${id}`)}`);
      return;
    }
    if (!hasViewingAccess) {
      router.push(`/listings/${id}/unlock`);
      return;
    }
  };

  const handleApply = async () => {
    setApplyError(null);
    setApplying(true);
    try {
      // Already applied (deposit already committed): book the chosen slot on the
      // existing application instead of applying a second time.
      if (listing.myApplicationId && activeSlot) {
        await bookInspectionSlot(id, activeSlot);
        router.push(`/listings/${id}/confirmed`);
        return;
      }
      const res = await applyToListing(id, activeSlot ?? undefined);
      if (!res.slotBooked) {
        setApplyError(`${res.slotMessage ?? "That slot was just taken"}. Pick another and try again.`);
        setApplying(false);
        // The application (and its deposit) now exist even though no slot got
        // booked; reload so the next tap books a slot instead of re-applying.
        refresh();
        return;
      }
      router.push(`/listings/${id}/confirmed`);
    } catch (err) {
      setApplyError(err instanceof ApiError ? err.message : "Something went wrong. Try again.");
      setApplying(false);
    }
  };

  const posterFirstName = listing?.poster?.name?.trim().split(/\s+/)[0] || "the poster";

  const handleMessageFirst = async () => {
    setApplyError(null);
    setMessagingFirst(true);
    try {
      const res = await applyToListing(id, undefined);
      router.push(`/inspection/${res.applicationId}/chat`);
    } catch (err) {
      setApplyError(err instanceof ApiError ? err.message : "Something went wrong. Try again.");
      setMessagingFirst(false);
    }
  };

  const toggleWatchlist = async () => {
    if (!isLoggedIn) {
      router.push(`/login?redirect=${encodeURIComponent(`/listings/${id}`)}`);
      return;
    }
    const next = !watchlisted;
    setWatchlisted(next);
    try {
      if (next) await addToWatchlist(id);
      else await removeFromWatchlist(id);
    } catch {
      setWatchlisted(!next);
    }
  };

  const handleShare = async () => {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: listing.title, url });
        return;
      } catch {
        // cancelled: fall back to copying
      }
    }
    await navigator.clipboard.writeText(url);
    setShared(true);
    setTimeout(() => setShared(false), 2500);
  };

  const handleReport = async () => {
    const reason = window.prompt("What's wrong with this listing?");
    if (!reason) return;
    await reportListing(id, reason);
    setReported(true);
  };

  const handleReportUser = async () => {
    const reason = window.prompt(`What's wrong with ${listing.poster.name || "this user"}'s conduct?`);
    if (!reason) return;
    await reportUser(listing.poster.userId, reason);
    setUserReported(true);
  };

  const handleBlockUser = async () => {
    if (!window.confirm(`Block ${listing.poster.name || "this user"}? You won't see each other's listings.`)) return;
    await blockUser(listing.poster.userId);
    setUserBlocked(true);
  };

  const primaryBtn =
    "pressable flex h-[54px] items-center justify-center gap-2 rounded-[var(--radius-control)] bg-primary px-6 text-body font-semibold text-on-primary disabled:opacity-50";

  // The one action that matters for this visitor right now.
  let action: ReactNode;
  let actionContext: ReactNode = (
    <>
      <span className="block text-caption text-muted">Annual rent</span>
      <span className="block text-body font-bold tabular-nums text-accent-ink">{formatNaira(listing.price)}</span>
    </>
  );
  if (listing.isOwner) {
    actionContext = (
      <>
        <span className="block text-caption capitalize text-muted">{listing.status.replace(/_/g, " ")}</span>
        <span className="block text-body font-semibold">{listing.applicantsCount ?? 0} applicants</span>
      </>
    );
    action = (
      <Link href={`/post/edit/${listing.id}`} className={primaryBtn}>
        Edit listing
      </Link>
    );
  } else if (listing.status !== "live") {
    action = <span className="text-meta text-muted">Applications are closed</span>;
  } else if (hasViewingAccess) {
    actionContext = (
      <>
        <span className="block text-caption text-muted">{scheduled ? "Booked" : "Inspection slot"}</span>
        <span className="block text-body font-semibold">{activeSlotLabel ?? "Pick a time below"}</span>
      </>
    );
    action = (
      <button onClick={handleApply} disabled={applying || !activeSlot || scheduled} className={primaryBtn}>
        {scheduled
          ? "Inspection booked"
          : listing.myApplicationId
            ? applying
              ? "Booking…"
              : "Book this slot"
            : applying
              ? "Booking…"
              : "Book inspection"}
      </button>
    );
  } else {
    action = (
      <button onClick={handleScheduleClick} className={primaryBtn}>
        {isLoggedIn ? "Unlock viewing" : "Log in to book"}
      </button>
    );
  }

  const unlockNote =
    !listing.isOwner && listing.status === "live" && !hasViewingAccess
      ? isLoggedIn
        ? `Fund ${formatNaira(viewingDeposit)} once to unlock the address, map and inspection times on every listing.`
        : "Create a free account to see who's moving out and to book an inspection."
      : null;

  const bookingPanel = (
    <div className="flex flex-col gap-3">
      <PhoneGate returnTo={`/listings/${id}`} />
      {applyError && (
        <p role="alert" className="rounded-[var(--radius-control)] bg-red-soft px-3.5 py-2.5 text-meta text-red">
          {applyError}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="min-w-[150px] flex-1">{actionContext}</div>
        {action}
      </div>
      {unlockNote && <p className="text-caption text-muted">{unlockNote}</p>}
    </div>
  );

  return (
    <AppScreen
      wide
      cta={<div className="pb-safe border-t border-line bg-card/95 px-5 pt-3.5 backdrop-blur-lg lg:hidden">{bookingPanel}</div>}
    >
      <div className="lg:flex lg:items-start lg:gap-10 lg:px-8 lg:pt-6">
        <div className="lg:min-w-0 lg:flex-1">
          {listing.status !== "live" && (
            <div role="status" className="mx-4 mb-3 mt-4 rounded-[var(--radius-control)] bg-accent-soft px-4 py-3 text-meta lg:mx-0 lg:mt-0">
              {listing.status === "leased"
                ? "This home has been leased and is no longer accepting applications."
                : "This listing isn't active right now: it's under review or was taken down. If you already applied, any money committed to it is protected and will come back to you."}
            </div>
          )}

          {/* ---- Photo gallery ---- */}
          <div
            className="relative aspect-[4/3] max-h-[60dvh] w-full overflow-hidden bg-paper-2 sm:aspect-[16/10] lg:max-h-[520px] lg:rounded-[var(--radius-card)]"
            onTouchStart={(e) => {
              touchStartX.current = e.touches[0].clientX;
            }}
            onTouchEnd={(e) => {
              if (touchStartX.current === null) return;
              const deltaX = e.changedTouches[0].clientX - touchStartX.current;
              if (Math.abs(deltaX) > 40 && photos.length > 1) {
                setActivePhoto((i) => (deltaX < 0 ? (i + 1) % photos.length : (i - 1 + photos.length) % photos.length));
              }
              touchStartX.current = null;
            }}
          >
            {photos[activePhoto] && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={resolveUploadUrl(photos[activePhoto])}
                alt={`${listing.title}, photo ${activePhoto + 1} of ${photos.length}`}
                className="absolute inset-0 h-full w-full object-cover"
              />
            )}

            <div className="pt-safe absolute inset-x-0 top-0 flex items-start justify-between p-3">
              <button
                type="button"
                onClick={() => (window.history.length > 1 ? router.back() : router.push("/"))}
                aria-label="Back"
                className="pressable flex h-11 w-11 items-center justify-center rounded-full bg-card/95 text-ink"
              >
                <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m15 18-6-6 6-6" />
                </svg>
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleShare}
                  aria-label={shared ? "Link copied" : "Share listing"}
                  className="pressable flex h-11 items-center justify-center gap-1.5 rounded-full bg-card/95 px-3 text-meta font-semibold text-ink"
                >
                  <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 3v13M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" />
                  </svg>
                  {shared && <span>Copied</span>}
                </button>
                {!listing.isOwner && (
                  <button
                    type="button"
                    onClick={toggleWatchlist}
                    aria-pressed={watchlisted}
                    aria-label={watchlisted ? "Remove from saved" : "Save listing"}
                    className="pressable flex h-11 w-11 items-center justify-center rounded-full bg-card/95"
                  >
                    <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill={watchlisted ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" className={watchlisted ? "text-red" : "text-ink"}>
                      <path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7Z" />
                    </svg>
                  </button>
                )}
              </div>
            </div>

            {photos.length > 1 && (
              <>
                <button
                  aria-label="Previous photo"
                  onClick={() => setActivePhoto((i) => (i - 1 + photos.length) % photos.length)}
                  className="absolute left-3 top-1/2 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-card/90 text-ink lg:flex"
                >
                  <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="m15 18-6-6 6-6" />
                  </svg>
                </button>
                <button
                  aria-label="Next photo"
                  onClick={() => setActivePhoto((i) => (i + 1) % photos.length)}
                  className="absolute right-3 top-1/2 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-card/90 text-ink lg:flex"
                >
                  <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="m9 6 6 6-6 6" />
                  </svg>
                </button>
                <span className="absolute bottom-9 right-4 rounded-full bg-[rgba(26,26,26,0.72)] px-3 py-1.5 text-meta font-semibold text-white lg:bottom-4">
                  {activePhoto + 1} / {photos.length}
                </span>
              </>
            )}
          </div>

          {/* ---- Main content ---- */}
          <div className="relative -mt-6 rounded-t-[24px] bg-card px-5 pb-8 pt-6 lg:mt-6 lg:rounded-none lg:bg-transparent lg:px-0">
            <div className="flex items-baseline gap-1.5">
              <span className="text-display font-bold tracking-tight text-accent-ink tabular-nums">{formatNaira(listing.price)}</span>
              <span className="text-body text-muted">/ year</span>
            </div>
            <h1 className="mt-1 font-display text-heading font-semibold tracking-tight lg:text-display">{listing.title}</h1>
            <p className="mt-1 text-body text-muted">
              {listing.location || listing.areaTag}
              {listing.availableFromLabel ? ` · ${listing.availableFromLabel}` : ""}
            </p>

            <div className="mt-4 flex flex-wrap gap-2">
              {listing.verified && (
                <span className="flex h-8 items-center gap-1 rounded-full bg-primary-soft px-3 text-meta font-semibold text-primary-ink">
                  <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                  NIN-verified poster
                </span>
              )}
              <span className="flex h-8 items-center rounded-full bg-paper px-3 text-meta font-medium">
                {BEDROOM_TYPE_LABELS[listing.bedrooms] ?? listing.bedrooms}
              </span>
              {listing.hasVideo && (
                <span className="flex h-8 items-center rounded-full bg-paper px-3 text-meta font-medium">
                  Video tour · {listing.durationLabel}
                </span>
              )}
              {listing.tags.map((tag) => (
                <span key={tag} className="flex h-8 items-center rounded-full bg-paper px-3 text-meta font-medium">
                  {tag}
                </span>
              ))}
            </div>

            {isRegistered && (
              <div className="mt-5 grid grid-cols-2 gap-3">
                <div className="rounded-[var(--radius-control)] border border-line p-3.5">
                  <div className="text-meta text-muted">Applicants so far</div>
                  <div className="text-title font-bold">{listing.applicantsCount}</div>
                </div>
                <div className="rounded-[var(--radius-control)] border border-line p-3.5">
                  <div className="text-meta text-muted">Listed</div>
                  <div className="text-title font-bold">
                    {listing.postedDaysAgo === 0 ? "Today" : `${listing.postedDaysAgo} day${listing.postedDaysAgo === 1 ? "" : "s"} ago`}
                  </div>
                </div>
              </div>
            )}

            {listing.description?.trim() && (
              <p className="mt-5 whitespace-pre-line text-body text-ink/85">{listing.description.trim()}</p>
            )}

            {listing.videoIds?.length ? (
              <>
                <h2 className="mb-3 mt-7 text-title font-semibold">Video tour</h2>
                <div className="space-y-3">
                  {listing.videoIds.map((videoId) => (
                    <ListingVideo key={videoId} id={videoId} />
                  ))}
                </div>
              </>
            ) : null}

            <div className="mt-7 lg:hidden">
              <PriceBreakdownCard listing={listing} showSavings={!hasViewingAccess && !listing.isOwner} />
              <WalletNote listing={listing} hasViewingAccess={hasViewingAccess} balance={user?.walletBalance} loggedIn={isLoggedIn} />
            </div>

            {/* ---- Location ---- */}
            <h2 className="mb-3 mt-7 text-title font-semibold">Location</h2>
            {hasViewingAccess ? (
              listing.gps ? (
                <RealMap lat={listing.gps.lat} lng={listing.gps.lng} heightClassName="h-[220px]" roundedClassName="rounded-[var(--radius-card)]" />
              ) : (
                <MapPreview variant="approximate" />
              )
            ) : (
              <div className="flex min-h-[170px] flex-col items-center justify-center rounded-[var(--radius-card)] bg-paper-2 px-6 py-6 text-center">
                <svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-primary">
                  <rect x="4" y="11" width="16" height="10" rx="2" />
                  <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                </svg>
                <p className="mt-2 text-body font-semibold">Exact address unlocks with viewing access</p>
                <p className="mt-0.5 max-w-xs text-meta text-muted">
                  Around {listing.areaTag}. The street and map appear once your wallet holds the viewing deposit.
                </p>
              </div>
            )}

            {/* ---- Inspection slots ---- */}
            {hasViewingAccess && !listing.isOwner && listing.status === "live" && (
              <>
                <h2 className="mb-3 mt-7 text-title font-semibold">Choose an inspection time</h2>
                <div role="radiogroup" aria-label="Inspection times" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {listing.inspectionSlots.map((slot) => {
                    const disabled = slot.taken || slot.expired;
                    const on = activeSlot === slot.id && !disabled;
                    return (
                      <button
                        key={slot.id}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        disabled={disabled}
                        onClick={() => setSelectedSlot(slot.id)}
                        title={slot.expired ? "This time has already passed" : slot.taken ? "Already booked" : undefined}
                        className={`pressable min-h-[52px] rounded-[var(--radius-control)] border px-3 py-2 text-meta font-medium ${
                          on
                            ? "border-primary bg-primary text-on-primary"
                            : disabled
                              ? "border-dashed border-line text-muted line-through"
                              : "border-line bg-field text-ink"
                        }`}
                      >
                        {slot.label}
                      </button>
                    );
                  })}
                </div>
                {listing.inspectionSlots.some((s) => s.taken || s.expired) && (
                  <p className="mt-2 text-caption text-muted">Crossed-out times are booked or have passed.</p>
                )}
                {listing.inspectionSlots.every((s) => s.taken || s.expired) && (
                  <p className="mt-2 text-meta text-muted">
                    No upcoming times right now.{" "}
                    <a href="#chat-with-poster" className="font-semibold text-primary underline underline-offset-2">
                      Message {posterFirstName}
                    </a>{" "}
                    to ask when they&apos;re next available.
                  </p>
                )}
              </>
            )}

            {/* ---- Who's moving out ---- */}
            <h2 className="mb-3 mt-7 text-title font-semibold">Who&apos;s moving out</h2>
            {isRegistered ? (
              <div className="flex items-center gap-3.5 rounded-[var(--radius-card)] border border-line p-4">
                {listing.poster.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={resolveUploadUrl(listing.poster.avatarUrl)} alt="" className="h-[52px] w-[52px] flex-none rounded-full object-cover" />
                ) : (
                  <span className="flex h-[52px] w-[52px] flex-none items-center justify-center rounded-full bg-primary-soft text-title font-bold text-primary">
                    {(listing.poster.name || "?").charAt(0).toUpperCase()}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <Link href={`/users/${listing.poster.userId}`} className="block truncate text-body font-semibold hover:underline">
                    {listing.poster.name}
                  </Link>
                  <div className="flex flex-wrap items-center gap-x-2 text-meta text-muted">
                    <span>
                      {listing.poster.role}
                      {listing.poster.movingOutLabel ? ` · ${listing.poster.movingOutLabel}` : ""}
                    </span>
                    <RatingDisplay average={listing.posterRating} count={listing.posterRatingCount} />
                  </div>
                  {(listing.poster.ninVerified || listing.poster.emailVerified || listing.poster.phoneVerified) && (
                    <div className="mt-0.5 text-meta font-semibold text-primary">
                      {[
                        listing.poster.emailVerified && "Email",
                        listing.poster.phoneVerified && "phone",
                        listing.poster.ninVerified && "NIN",
                      ]
                        .filter(Boolean)
                        .join(", ")
                        .replace(/^./, (c) => c.toUpperCase())}{" "}
                      verified
                    </div>
                  )}
                </div>
                {hasViewingAccess && !listing.isOwner && (
                  <KebabMenu
                    items={[
                      { label: userReported ? "User reported" : "Report this user", icon: "flag", onClick: handleReportUser },
                      { label: userBlocked ? "Blocked" : "Block this user", icon: "block", danger: true, onClick: handleBlockUser },
                    ]}
                  />
                )}
              </div>
            ) : (
              <div className="rounded-[var(--radius-card)] border border-dashed border-line p-4 text-center text-meta text-muted">
                <Link href="/register" className="font-semibold text-primary underline underline-offset-2">
                  Create a free account
                </Link>{" "}
                to see who&apos;s moving out, their verification and how many people have applied.
              </div>
            )}
            {/* ---- Chat with the poster ----
                Used to be a plain outlined button reading "Not ready to book? Message the
                poster first", tucked under the inspection times, which didn't read as a
                way to chat. Now it's a card with a chat icon right under the poster,
                named after them, saying what it's for. Once a conversation exists the
                same card opens it. */}
            {(listing.myApplicationId || (hasViewingAccess && !listing.isOwner && listing.status === "live")) && (
              <section
                id="chat-with-poster"
                aria-labelledby="chat-with-poster-title"
                className="mt-3 flex scroll-mt-24 items-start gap-3.5 rounded-[var(--radius-card)] bg-primary-soft p-4"
              >
                <span className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-primary text-on-primary">
                  <ChatIcon width={22} height={22} />
                </span>
                <div className="min-w-0 flex-1">
                  <h3 id="chat-with-poster-title" className="text-body font-semibold text-primary-ink">
                    {listing.myApplicationId ? `Your chat with ${posterFirstName}` : `Questions? Chat with ${posterFirstName}`}
                  </h3>
                  <p className="mt-0.5 text-meta text-primary-ink/80">
                    {listing.myApplicationId
                      ? "Pick up where you left off, or arrange your inspection."
                      : "Ask about power, water, the landlord or anything else before you book. Messages stay in GoodNeighbour."}
                  </p>
                  {listing.myApplicationId ? (
                    <Link
                      href={`/inspection/${listing.myApplicationId}/chat`}
                      className="pressable mt-3 inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] bg-primary px-4 text-meta font-semibold text-on-primary hover:bg-primary-hover"
                    >
                      <ChatIcon width={18} height={18} />
                      Open chat
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={handleMessageFirst}
                      disabled={messagingFirst}
                      className="pressable mt-3 inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] bg-primary px-4 text-meta font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-60"
                    >
                      <ChatIcon width={18} height={18} />
                      {messagingFirst ? "Opening chat…" : `Message ${posterFirstName}`}
                    </button>
                  )}
                </div>
              </section>
            )}

            {listing.hasContactAccess &&
              (listing.poster.phone || listing.poster.email || listing.poster.instagram || listing.poster.facebook || listing.poster.x) && (
                <div className="mt-3 rounded-[var(--radius-card)] border border-line p-4">
                  <div className="mb-2 text-body font-semibold">Contact details</div>
                  {listing.poster.phone && (
                    <a href={`tel:${listing.poster.phone}`} className="block py-1 text-body text-primary underline underline-offset-2">
                      {listing.poster.phone}
                    </a>
                  )}
                  {listing.poster.email && (
                    <a href={`mailto:${listing.poster.email}`} className="block break-all py-1 text-body text-primary underline underline-offset-2">
                      {listing.poster.email}
                    </a>
                  )}
                  <div className="mt-3 flex gap-2">
                    {listing.poster.whatsapp && (
                      <SocialIconLink href={`https://wa.me/${listing.poster.whatsapp.replace(/\D/g, "")}`} label="WhatsApp" color="#1E8E4A" icon={<WhatsAppGlyph />} />
                    )}
                    {listing.poster.instagram && (
                      <SocialIconLink
                        href={listing.poster.instagram.startsWith("http") ? listing.poster.instagram : `https://instagram.com/${listing.poster.instagram.replace(/^@/, "")}`}
                        label="Instagram"
                        color="#C13584"
                        icon={<InstagramGlyph />}
                      />
                    )}
                    {listing.poster.facebook && (
                      <SocialIconLink
                        href={listing.poster.facebook.startsWith("http") ? listing.poster.facebook : `https://facebook.com/${listing.poster.facebook}`}
                        label="Facebook"
                        color="#1877F2"
                        icon={<FacebookGlyph />}
                      />
                    )}
                    {listing.poster.x && (
                      <SocialIconLink
                        href={listing.poster.x.startsWith("http") ? listing.poster.x : `https://x.com/${listing.poster.x.replace(/^@/, "")}`}
                        label="X"
                        color="#000000"
                        icon={<XGlyph />}
                      />
                    )}
                  </div>
                </div>
              )}

            {isLoggedIn && hasViewingAccess && !listing.hasContactAccess && !listing.isOwner && (
              <p className="mt-3 rounded-[var(--radius-control)] bg-paper px-4 py-3 text-meta text-muted">
                Book an inspection to unlock the poster&apos;s phone number and email.
              </p>
            )}

            {hasViewingAccess && !listing.isOwner && (
              <div className="mt-8 flex justify-center">
                <button type="button" onClick={handleReport} className="h-11 text-meta text-muted underline underline-offset-2">
                  {reported ? "Reported. Thanks for telling us." : "Report this listing"}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* ---- Desktop side panel ---- */}
        <aside className="hidden lg:sticky lg:top-8 lg:block lg:w-[360px] lg:flex-none">
          <div className="flex flex-col gap-4">
            <PriceBreakdownCard listing={listing} showSavings={!hasViewingAccess && !listing.isOwner} />
            <WalletNote listing={listing} hasViewingAccess={hasViewingAccess} balance={user?.walletBalance} loggedIn={isLoggedIn} />
            <div className="rounded-[var(--radius-card)] border border-line bg-card p-4">{bookingPanel}</div>
          </div>
        </aside>
      </div>
    </AppScreen>
  );
}

/** Shown to logged-in renters who haven't funded viewing access yet. */
function WalletNote({
  listing,
  hasViewingAccess,
  balance,
  loggedIn,
}: {
  listing: Listing;
  hasViewingAccess: boolean;
  balance?: number;
  loggedIn: boolean;
}) {
  const { viewingDeposit } = usePublicConfig();
  if (!loggedIn || hasViewingAccess || listing.isOwner || balance === undefined) return null;
  return (
    <div className="mb-4 flex items-center justify-between gap-3 rounded-[var(--radius-control)] bg-accent-soft px-4 py-3">
      <span className="text-meta">
        Your balance is <b className="tabular-nums">{formatNaira(balance)}</b>. Viewing access needs{" "}
        <b className="tabular-nums">{formatNaira(viewingDeposit)}</b>.
      </span>
      <Link href={`/listings/${listing.id}/unlock`} className="flex-none text-meta font-semibold text-primary underline underline-offset-2">
        Top up
      </Link>
    </div>
  );
}

function SocialIconLink({
  href,
  label,
  color,
  icon,
}: {
  href: string;
  label: string;
  color: string;
  icon: ReactNode;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      className="pressable flex h-11 w-11 items-center justify-center rounded-full text-white"
      style={{ backgroundColor: color }}
    >
      {icon}
    </a>
  );
}

function WhatsAppGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21h.01c5.46 0 9.91-4.45 9.91-9.91C21.96 6.45 17.5 2 12.04 2Zm5.8 14.09c-.24.68-1.4 1.3-1.94 1.38-.5.08-1.12.11-1.8-.11-.42-.13-.96-.31-1.65-.6-2.9-1.25-4.8-4.17-4.94-4.36-.14-.19-1.18-1.57-1.18-3s.75-2.13 1.02-2.42c.27-.29.58-.36.78-.36.19 0 .39 0 .56.01.18.01.42-.07.65.5.24.58.82 2 .89 2.15.07.15.12.32.02.51-.1.19-.15.31-.29.48-.15.17-.31.38-.44.51-.15.15-.3.31-.13.6.17.29.76 1.25 1.63 2.03 1.12 1 2.06 1.31 2.35 1.46.29.15.46.13.63-.08.17-.21.72-.84.91-1.13.19-.29.39-.24.65-.14.27.1 1.69.8 1.98.94.29.15.48.22.55.34.07.13.07.72-.17 1.4Z" />
    </svg>
  );
}

function InstagramGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

function FacebookGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
      <path d="M13.5 21v-7.5h2.5l.5-3h-3V8.5c0-.87.24-1.46 1.49-1.46h1.6V4.36C15.87 4.24 14.98 4 13.94 4c-2.44 0-4.11 1.49-4.11 4.22v2.28H7v3h2.83V21h3.67Z" />
    </svg>
  );
}

function XGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
      <path d="M18.9 2H22l-7.6 8.7L23 22h-6.9l-5.4-6.9L4.4 22H1.3l8.1-9.3L1 2h7l4.9 6.3L18.9 2Zm-1.2 18h1.9L7.4 4H5.3l12.4 16Z" />
    </svg>
  );
}
