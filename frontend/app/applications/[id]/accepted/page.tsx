"use client";

import { use, useState } from "react";
import Link from "next/link";
import { AppScreen } from "@/components/app/AppScreen";
import { RequireAuth } from "@/components/app/RequireAuth";
import { useCachedData, isObjectWith, orNull } from "@/lib/use-cached-data";
import { getApplication, confirmHandover } from "@/lib/api/applications";
import { getListing } from "@/lib/api/listings";
import { CheckIcon } from "@/components/icons/Icons";
import { ListingDetailSkeleton } from "@/components/ui/Skeleton";
import type { Application, Listing } from "@/lib/types";

async function loadApplicationAndListing(
  id: string
): Promise<{ application: Application; listing: Listing } | null> {
  const application = await getApplication(id);
  if (!application) return null;
  const listing = await getListing(application.listingId);
  if (!listing) return null;
  return { application, listing };
}

function AcceptedPageContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data, isLoading } = useCachedData<{ application: Application; listing: Listing } | null>(
    `application-accepted-${id}`,
    () => loadApplicationAndListing(id),
    {
      validate: orNull(
        (d) => isObjectWith("application", "listing")(d) && isObjectWith("title")((d as { listing: unknown }).listing)
      ),
    }
  );
  const [landlordIntro, setLandlordIntro] = useState(false);
  const [handoverSupport, setHandoverSupport] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmedAt, setConfirmedAt] = useState(false);

  if (isLoading || !data) {
    return (
      <AppScreen>
        <ListingDetailSkeleton />
      </AppScreen>
    );
  }

  const { listing } = data;

  const handleConfirmHandover = async () => {
    setSubmitting(true);
    try {
      await confirmHandover(id, { landlordIntro, handoverSupport });
      setConfirmedAt(true);
    } finally {
      setSubmitting(false);
    }
  };

  // The poster block can be missing on an old cached copy; never crash on it.
  const posterFirstName = listing.poster?.name?.split(" ")[0];
  return (
    <AppScreen
      cta={
        <div className="pb-safe border-t border-line bg-card/95 px-5 pt-3.5 backdrop-blur-lg">
          <Link
            href="/"
            className="pressable block w-full rounded-[var(--radius-control)] bg-primary py-3.5 text-center text-body font-semibold text-on-primary min-h-[52px] hover:bg-primary-hover"
          >
            Back to home
          </Link>
        </div>
      }
    >
      <div className="px-5 pb-2 pt-9 text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green">
          <CheckIcon size={28} className="text-white" />
        </div>
        <div className="mb-2 font-display text-heading font-semibold tracking-tight">You got the house!</div>
        <div className="mx-auto mb-[22px] max-w-[260px] text-meta leading-relaxed text-muted">
          {listing.title} is now leased to you. {posterFirstName ?? "The poster"} has been
          notified, and every other applicant in the queue has had their deposit refunded
          automatically.
        </div>
      </div>

      <div className="mx-5 mb-4 rounded-[var(--radius-card)] border border-line bg-card p-4">
        <div className="mb-1 text-meta font-semibold">{listing.title}</div>
        <div className="text-caption text-muted">{listing.location}</div>
      </div>

      <div className="mx-5 mb-4 rounded-[var(--radius-card)] border border-line bg-card p-4">
        <div className="mb-1 text-meta font-semibold">Confirm handover</div>
        <div className="mb-3 text-caption leading-relaxed text-muted">
          This releases the occupant&apos;s incentive payout once both are confirmed.
        </div>
        <label className="mb-2.5 flex items-center gap-2.5 text-meta">
          <input
            type="checkbox"
            checked={landlordIntro}
            onChange={(e) => setLandlordIntro(e.target.checked)}
            disabled={confirmedAt}
          />
          The occupant introduced me to the landlord/agent
        </label>
        <label className="mb-3.5 flex items-center gap-2.5 text-meta">
          <input
            type="checkbox"
            checked={handoverSupport}
            onChange={(e) => setHandoverSupport(e.target.checked)}
            disabled={confirmedAt}
          />
          The occupant supported the handover as expected
        </label>
        <button
          onClick={handleConfirmHandover}
          disabled={submitting || confirmedAt || (!landlordIntro && !handoverSupport)}
          className="pressable w-full rounded-[var(--radius-control)] bg-primary py-3 text-center text-body font-semibold text-on-primary disabled:opacity-40 hover:bg-primary-hover"
        >
          {confirmedAt ? "Confirmation sent ✓" : submitting ? "Submitting…" : "Confirm handover"}
        </button>
      </div>

      <div className="mx-5 rounded-2xl bg-paper p-3.5 text-caption leading-relaxed text-ink/60">
        Keep coordinating move-in details with {posterFirstName ?? "the poster"} directly using
        the contact details from your earlier inspection confirmation.
      </div>
    </AppScreen>
  );
}

export default function AcceptedPage(props: { params: Promise<{ id: string }> }) {
  return (
    <RequireAuth>
      <AcceptedPageContent {...props} />
    </RequireAuth>
  );
}
