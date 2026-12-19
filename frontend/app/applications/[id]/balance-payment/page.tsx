"use client";

import { use, useState } from "react";
import { useRouter } from "next/navigation";
import { AppScreen } from "@/components/app/AppScreen";
import { RequireAuth } from "@/components/app/RequireAuth";
import { useCachedData, isObjectWith, orNull } from "@/lib/use-cached-data";
import { getApplication } from "@/lib/api/applications";
import { getListing, payBalance } from "@/lib/api/listings";
import { acceptListing } from "@/lib/api/applications";
import { CheckIcon, LockIcon } from "@/components/icons/Icons";
import { ListingDetailSkeleton } from "@/components/ui/Skeleton";
import { formatNaira } from "@/lib/format";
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

function BalancePaymentContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [paying, setPaying] = useState(false);

  const { data, isLoading } = useCachedData<{ application: Application; listing: Listing } | null>(
    `application-balance-${id}`,
    () => loadApplicationAndListing(id),
    { validate: orNull(isObjectWith("application", "listing")) }
  );

  if (isLoading || !data) {
    return (
      <AppScreen>
        <ListingDetailSkeleton />
      </AppScreen>
    );
  }

  const { application, listing } = data;

  const handlePay = async () => {
    setPaying(true);
    await payBalance(listing.id, application.id);
    await acceptListing(application.id);
    router.push(`/applications/${id}/accepted`);
  };

  return (
    <AppScreen
      cta={
        <div className="pb-safe border-t border-line bg-card/95 px-5 pt-3.5 backdrop-blur-lg">
          <button
            onClick={handlePay}
            disabled={paying}
            className="pressable w-full rounded-[var(--radius-control)] bg-primary py-3.5 text-center text-body font-semibold text-on-primary disabled:opacity-60 min-h-[52px] hover:bg-primary-hover"
          >
            {paying ? "Processing…" : `Pay ${formatNaira(listing.balancePayment)} & secure the house`}
          </button>
        </div>
      }
    >
      <div className="rounded-b-[26px] bg-blue-deep px-[22px] pb-[22px] pt-[26px] text-white">
        <div className="font-data text-caption tracking-wide text-white/60">BALANCE PAYMENT</div>
        <div className="my-1.5 font-display text-display font-semibold">
          {formatNaira(listing.balancePayment)}
        </div>
        <div className="mt-3 inline-flex items-center gap-1.5 rounded-[10px] bg-white/15 px-2.5 py-1.5 text-caption font-semibold text-white/85">
          <LockIcon size={12} />
          Completes the service fee, split from your {formatNaira(listing.viewingDeposit)} deposit
        </div>
      </div>

      <div className="px-5 py-[22px]">
        <div className="mb-3.5 rounded-2xl border border-line p-4">
          <div className="mb-1 text-meta font-semibold">{listing.title}</div>
          <div className="text-caption text-muted">{listing.location}</div>
        </div>
        <div className="flex items-start gap-3 rounded-2xl bg-paper p-3.5">
          <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-[10px] bg-green-accent">
            <CheckIcon size={16} className="text-white" />
          </div>
          <div>
            <div className="text-meta font-semibold">What happens next</div>
            <div className="text-caption leading-relaxed text-muted">
              Once paid, this listing is marked leased to you, and other applicants&apos; deposits
              are automatically refunded from the queue.
            </div>
          </div>
        </div>
      </div>
    </AppScreen>
  );
}

export default function BalancePaymentPage(props: { params: Promise<{ id: string }> }) {
  return (
    <RequireAuth>
      <BalancePaymentContent {...props} />
    </RequireAuth>
  );
}
