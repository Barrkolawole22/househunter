"use client";

import { use, useState } from "react";
import { useRouter } from "next/navigation";
import { AppScreen } from "@/components/app/AppScreen";
import { RequireAuth } from "@/components/app/RequireAuth";
import { useCachedData } from "@/lib/use-cached-data";
import { getListing } from "@/lib/api/listings";
import { payDeposit } from "@/lib/api/listings";
import { CheckIcon, RefreshIcon } from "@/components/icons/Icons";
import { ListingDetailSkeleton } from "@/components/ui/Skeleton";
import { formatNaira } from "@/lib/format";
import type { Listing } from "@/lib/types";

const STEPS = [
  {
    title: "Pay the deposit",
    sub: "Held by GoodNeighbour, not released to anyone yet.",
  },
  {
    title: "Get contact details",
    sub: "Occupant and landlord numbers are shared with you directly.",
  },
  {
    title: "Inspect the property",
    sub: "Visit in person and confirm it matches the listing.",
  },
  {
    title: "Confirm or request refund",
    sub: "Take the house, or get your deposit back if something material was missing.",
  },
];

function ApplyPageContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [agreed, setAgreed] = useState(false);
  const [paying, setPaying] = useState(false);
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

  const handlePay = async () => {
    setPaying(true);
    await payDeposit(id);
    router.push(`/listings/${id}/confirmed`);
  };

  return (
    <AppScreen
      cta={
        <div className="pb-safe border-t border-line bg-card/95 px-5 pt-3.5 backdrop-blur-lg">
          <button
            onClick={() => setAgreed((v) => !v)}
            className="mb-3 flex w-full items-start gap-2.5 text-left"
          >
            <span
              className={`mt-0.5 flex h-[18px] w-[18px] flex-shrink-0 items-center justify-center rounded-md border-[1.5px] ${
                agreed ? "border-blue bg-blue" : "border-blue"
              }`}
            >
              {agreed && <CheckIcon size={11} className="text-white" />}
            </span>
            <span className="text-caption leading-tight text-ink/60">
              I agree to GoodNeighbour&apos;s <span className="font-semibold text-primary">Terms & Conditions</span>,
              including the refund policy for viewing deposits.
            </span>
          </button>
          <button
            onClick={handlePay}
            disabled={!agreed || paying}
            className="pressable w-full rounded-[var(--radius-control)] bg-primary py-3.5 text-center text-body font-semibold text-on-primary disabled:opacity-40 min-h-[52px] hover:bg-primary-hover"
          >
            {paying ? "Processing…" : `Pay ${formatNaira(listing.viewingDeposit)} & continue`}
          </button>
        </div>
      }
    >
      <div className="rounded-b-[26px] bg-blue-deep px-[22px] pb-[22px] pt-[26px] text-white">
        <div className="font-data text-caption tracking-wide text-white/60">VIEWING DEPOSIT</div>
        <div className="my-1.5 font-display text-display font-semibold">{formatNaira(listing.viewingDeposit)}</div>
        <div className="mt-3 inline-flex items-center gap-1.5 rounded-[10px] bg-green/25 px-2.5 py-1.5 text-caption font-semibold text-[#B9E08A]">
          <RefreshIcon size={12} />
          Fully refundable if listing doesn&apos;t match
        </div>
      </div>

      <div className="px-5 py-[22px]">
        {STEPS.map((step, i) => (
          <div key={step.title} className="relative flex gap-3.5 pb-[22px]">
            {i < STEPS.length - 1 && (
              <div className="absolute bottom-0 left-[13px] top-7 w-[1.5px] bg-line" />
            )}
            <div
              className={`z-10 flex h-[26px] w-[26px] flex-shrink-0 items-center justify-center rounded-full font-data text-caption font-semibold ${
                i === 0 ? "bg-green-accent text-white" : "bg-paper-2 text-ink"
              }`}
            >
              {i + 1}
            </div>
            <div>
              <div className="mb-0.5 text-meta font-semibold">{step.title}</div>
              <div className="text-caption leading-snug text-muted">{step.sub}</div>
            </div>
          </div>
        ))}
      </div>
    </AppScreen>
  );
}

export default function ApplyPage(props: { params: Promise<{ id: string }> }) {
  return (
    <RequireAuth>
      <ApplyPageContent {...props} />
    </RequireAuth>
  );
}
