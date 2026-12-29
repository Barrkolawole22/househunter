"use client";

import { PhoneGate } from "@/components/app/PhoneGate";
import { use, useState } from "react";
import Link from "next/link";
import { AppScreen } from "@/components/app/AppScreen";
import { RequireAuth } from "@/components/app/RequireAuth";
import { useCachedData } from "@/lib/use-cached-data";
import { getListing } from "@/lib/api/listings";
import { fundWallet, acceptViewingTerms } from "@/lib/api/wallet";
import { formatNaira } from "@/lib/format";
import { ApiError } from "@/lib/api-client";
import { ListingDetailSkeleton } from "@/components/ui/Skeleton";
import { LockIcon } from "@/components/icons/Icons";
import type { Listing } from "@/lib/types";
import { BankAccountCard } from "@/components/app/BankAccountCard";
import { usePublicConfig } from "@/lib/api/config";


function UnlockViewingContent({ params }: { params: Promise<{ id: string }> }) {
  const { viewingDeposit } = usePublicConfig();
  const { id } = use(params);
  const [agreed, setAgreed] = useState(false);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
    if (!agreed) return;
    setError(null);
    setPaying(true);
    try {
      await acceptViewingTerms();
      const res = await fundWallet(viewingDeposit, `/listings/${id}`);
      window.location.href = res.authorizationUrl;
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't start payment. Try again.");
      setPaying(false);
    }
  };

  return (
    <AppScreen
      cta={
        <div className="pb-safe border-t border-line bg-card/95 px-5 pt-3.5 backdrop-blur-lg">
          <button
            onClick={handlePay}
            disabled={!agreed || paying}
            className="pressable w-full rounded-[var(--radius-control)] bg-primary py-3.5 text-center text-body font-semibold text-on-primary disabled:opacity-40 min-h-[52px] hover:bg-primary-hover"
          >
            {paying ? "Redirecting to payment…" : `Pay ${formatNaira(viewingDeposit)} to unlock`}
          </button>
        </div>
      }
    >
      <div className="px-5 pt-9">
        <div className="mb-3.5 flex h-12 w-12 items-center justify-center rounded-full bg-blue/10">
          <LockIcon size={22} className="text-blue" />
        </div>
        <div className="mb-2 font-display text-heading font-semibold tracking-tight">Unlock full listing access</div>
        <div className="mb-6 text-body leading-relaxed text-muted">
          One payment of {formatNaira(viewingDeposit)} unlocks contact details, exact
          address, and inspection scheduling on <strong>every</strong> listing on GoodNeighbour —
          not just this one. It&apos;s reusable across listings until you accept a house.
        </div>
      </div>

      <div className="mx-5 mb-4 rounded-2xl border border-line p-4 text-meta leading-relaxed text-ink/65">
        <div className="mb-2 text-meta font-semibold text-ink">Viewing deposit terms</div>
        <ul className="list-disc space-y-1.5 pl-4">
          <li>{formatNaira(viewingDeposit)} unlocks viewing access across all listings.</li>
          <li>If you accept a house, this amount counts toward the total service fee.</li>
          <li>
            If you inspect a property and walk away without a valid, documented reason, the
            deposit becomes non-refundable — it converts to platform credit you can keep using
            on other listings, but it can&apos;t be withdrawn as cash.
          </li>
          <li>If a listing turns out unavailable through no fault of yours, you&apos;re refunded in full.</li>
        </ul>
        <Link href="/refund-policy" className="mt-2.5 inline-block text-caption font-semibold text-primary">
          Read the full refund &amp; deposit policy →
        </Link>
      </div>

      <div className="mx-5 mb-4">
        <label className="flex items-start gap-2.5 text-meta text-ink/70">
          <input
            type="checkbox"
            name="agreeViewingTerms"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            className="mt-0.5"
          />
          I have read and agree to the viewing deposit terms above.
        </label>
      </div>

      <PhoneGate returnTo={`/listings/${id}/unlock`} />
      {/* Money can't be added until there's an account to refund it to. */}
      <div className="mx-5">
        <BankAccountCard />
      </div>

      {error && (
        <div className="mx-5 mb-4 rounded-2xl bg-red-soft px-3.5 py-3 text-meta text-red">{error}</div>
      )}
    </AppScreen>
  );
}

export default function UnlockViewingPage(props: { params: Promise<{ id: string }> }) {
  return (
    <RequireAuth>
      <UnlockViewingContent {...props} />
    </RequireAuth>
  );
}
