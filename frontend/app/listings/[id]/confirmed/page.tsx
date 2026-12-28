"use client";

import { use } from "react";
import Link from "next/link";
import { AppScreen } from "@/components/app/AppScreen";
import { RequireAuth } from "@/components/app/RequireAuth";
import { useCachedData } from "@/lib/use-cached-data";
import { getListing } from "@/lib/api/listings";
import { CheckIcon, WhatsAppIcon, PhoneIcon, EmailIcon, WarningIcon } from "@/components/icons/Icons";
import { ListingDetailSkeleton } from "@/components/ui/Skeleton";
import { formatNaira } from "@/lib/format";
import type { Listing } from "@/lib/types";

function ConfirmedPageContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data: listing, isLoading } = useCachedData<Listing | null>(`listing-${id}`, () =>
    getListing(id)
  );

  if (isLoading || !listing) {
    return (
      <AppScreen>
        <ListingDetailSkeleton />
      </AppScreen>
    );
  }

  const slot = listing.inspectionSlots.find((s) => !s.taken)?.label ?? "your chosen slot";

  return (
    <AppScreen
      cta={
        <div className="pb-safe border-t border-line bg-card/95 px-5 pt-3.5 backdrop-blur-lg">
          {listing.myApplicationId ? (
            <Link
              href={`/inspection/${listing.myApplicationId}/chat`}
              className="pressable block w-full rounded-[var(--radius-control)] bg-primary py-3.5 text-center text-body font-semibold text-on-primary min-h-[52px] hover:bg-primary-hover"
            >
              Message {listing.poster.name.split(" ")[0]}
            </Link>
          ) : (
            <Link
              href={`/listings/${listing.id}`}
              className="pressable block w-full rounded-[var(--radius-control)] bg-primary py-3.5 text-center text-body font-semibold text-on-primary min-h-[52px] hover:bg-primary-hover"
            >
              View listing
            </Link>
          )}
        </div>
      }
    >
      <div className="px-5 pb-2 pt-9 text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green">
          <CheckIcon size={28} className="text-white" />
        </div>
        <div className="mb-2 font-display text-heading font-semibold tracking-tight">Payment successful</div>
        <div className="mx-auto mb-[22px] max-w-[240px] text-meta leading-relaxed text-muted">
          {formatNaira(listing.viewingDeposit)} held in escrow. Inspection scheduled for {slot}. Here&apos;s
          how to reach {listing.poster.name.split(" ")[0]} directly.
        </div>
      </div>

      <div className="mb-3 mx-5 flex items-center gap-3 rounded-2xl border border-line p-3.5">
        <div className="flex h-[38px] w-[38px] flex-shrink-0 items-center justify-center rounded-[11px] bg-green">
          <WhatsAppIcon size={18} className="text-white" />
        </div>
        <div>
          <div className="font-data text-caption text-muted">WHATSAPP</div>
          <div className="text-meta font-semibold">{listing.poster.whatsapp}</div>
        </div>
      </div>
      <div className="mb-3 mx-5 flex items-center gap-3 rounded-2xl border border-line p-3.5">
        <div className="flex h-[38px] w-[38px] flex-shrink-0 items-center justify-center rounded-[11px] bg-blue">
          <PhoneIcon size={16} className="text-white" />
        </div>
        <div>
          <div className="font-data text-caption text-muted">PHONE</div>
          <div className="text-meta font-semibold">{listing.poster.phone}</div>
        </div>
      </div>
      <div className="mb-4 mx-5 flex items-center gap-3 rounded-2xl border border-line p-3.5">
        <div className="flex h-[38px] w-[38px] flex-shrink-0 items-center justify-center rounded-[11px] bg-green-accent">
          <EmailIcon size={16} className="text-white" />
        </div>
        <div>
          <div className="font-data text-caption text-muted">EMAIL</div>
          <div className="text-meta font-semibold">{listing.poster.email}</div>
        </div>
      </div>

      <div className="mx-5 mt-2 flex items-start gap-3 rounded-2xl bg-paper p-3.5">
        <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-[10px] bg-blue">
          <WarningIcon size={14} className="text-white" />
        </div>
        <div>
          <div className="text-meta font-semibold">
            Keep contact through GoodNeighbour where possible
          </div>
          <div className="text-caption text-muted">
            This protects your escrow and refund rights if something goes wrong.
          </div>
        </div>
      </div>
    </AppScreen>
  );
}

export default function ConfirmedPage(props: { params: Promise<{ id: string }> }) {
  return (
    <RequireAuth>
      <ConfirmedPageContent {...props} />
    </RequireAuth>
  );
}
