"use client";

import { Suspense, useEffect, useState } from "react";
import { StepProgress } from "@/components/ui/StepProgress";
import { RequireAuth } from "@/components/app/RequireAuth";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { AppScreen } from "@/components/app/AppScreen";
import { payCommitmentFee, submitListingForReview } from "@/lib/api/post";
import { verifyPayment } from "@/lib/api/wallet";
import { getMyListings } from "@/lib/api/post";
import { CheckIcon, LockIcon } from "@/components/icons/Icons";
import { formatNaira } from "@/lib/format";
import { useAuth } from "@/lib/auth-context";
import { VerifyPhoneCard } from "@/components/app/VerifyPhoneCard";
import { usePublicConfig } from "@/lib/api/config";


function ReviewContent() {
  const { commitmentFee } = usePublicConfig();
  const router = useRouter();
  const searchParams = useSearchParams();
  const listingId = searchParams.get("listingId") ?? "draft-listing";

  const [feePaid, setFeePaid] = useState(false);
  const [paying, setPaying] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const returnReference = searchParams.get("reference") ?? searchParams.get("trxref");
  // Coming back from Paystack checkout: start in the "checking" state straight away.
  const [checkingReturn, setCheckingReturn] = useState(Boolean(returnReference));
  const [error, setError] = useState<string | null>(null);
  // People can skip adding a phone at sign-in; it's required from here on.
  const { user } = useAuth();
  const phoneMissing = Boolean(user && !user.phoneVerified);

  // Paystack's callback_url for this fee is this exact page (see routes/post.ts's
  // commitment-fee route) — so on return from checkout, `reference` shows up here.
  useEffect(() => {
    if (!returnReference) return;
    verifyPayment(returnReference)
      .then((res) => {
        if (res.success) setFeePaid(true);
        else setError(res.reason ?? "Payment could not be verified.");
      })
      .catch(() => setError("Something went wrong verifying the payment."))
      .finally(() => setCheckingReturn(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Opening this step for a listing that was already submitted (back button, old tab,
  // Paystack return) goes straight to the confirmation.
  useEffect(() => {
    getMyListings()
      .then((mine) => {
        const status = mine.find((l) => l.id === listingId)?.status;
        if (status === "pending_review" || status === "live") router.replace("/post/submitted");
      })
      .catch(() => {});
  }, [listingId, router]);

  const handlePayFee = async () => {
    setError(null);
    setPaying(true);
    try {
      const res = await payCommitmentFee(listingId);
      window.location.href = res.authorizationUrl; // actually go to Paystack checkout
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "Couldn't start payment. Try again.");
      setPaying(false);
    }
  };

  const handleSubmit = async () => {
    if (!feePaid) return;
    setError(null);
    setSubmitting(true);
    try {
      await submitListingForReview(listingId);
      // replace, not push: "back" must not reopen this step.
      router.replace("/post/submitted");
    } catch (err) {
      // Used to have no catch: a failed submit left the button stuck on "Submitting…".
      setError(err instanceof Error && err.message ? err.message : "Couldn't submit. Try again.");
      setSubmitting(false);
    }
  };

  return (
    <AppScreen
      cta={
        <div className="pb-safe border-t border-line bg-card/95 px-5 pt-3.5 backdrop-blur-lg">
          {checkingReturn ? (
            <div className="py-3.5 text-center text-meta text-muted">Confirming payment…</div>
          ) : phoneMissing ? (
            <div className="py-3.5 text-center text-meta text-muted">Verify your phone number above to continue.</div>
          ) : !feePaid ? (
            <button
              onClick={handlePayFee}
              disabled={paying}
              className="pressable w-full rounded-[var(--radius-control)] bg-primary py-3.5 text-center text-body font-semibold text-on-primary disabled:opacity-60 min-h-[52px] hover:bg-primary-hover"
            >
              {paying ? "Redirecting to payment…" : `Pay ${formatNaira(commitmentFee)} commitment fee`}
            </button>
          ) : (
            <button
              onClick={handleSubmit}
              disabled={submitting}
              className="pressable w-full rounded-[var(--radius-control)] bg-primary py-3.5 text-center text-body font-semibold text-on-primary disabled:opacity-60 min-h-[52px] hover:bg-primary-hover"
            >
              {submitting ? "Submitting…" : "Submit for review"}
            </button>
          )}
        </div>
      }
    >
      <div className="px-5 pt-5">
        <StepProgress step={5} total={5} />
        <div className="mb-2 font-display text-heading font-semibold tracking-tight">Activate your listing</div>
        <div className="mb-5 text-body leading-relaxed text-muted">
          A small, non-refundable fee keeps listings on GoodNeighbour genuine and current.
        </div>
      </div>

      {phoneMissing && <VerifyPhoneCard returnTo={`/post/review?listingId=${encodeURIComponent(listingId)}`} />}
      {user?.phoneVerified && (
        <div className="mx-5 mb-4 flex items-center gap-2 text-meta text-muted">
          <CheckIcon size={14} className="text-green" />
          Phone verified: {user.phone}
        </div>
      )}

      <div className="mx-5 mb-4 rounded-[var(--radius-card)] border border-line bg-card p-4">
        <div className="flex justify-between py-1.5 text-meta">
          <span>Occupant commitment fee</span>
          <span className="font-data font-semibold text-accent-ink">{formatNaira(commitmentFee)}</span>
        </div>
        <div className="mt-1 text-caption text-muted">
          Flat, one-time, non-refundable. Doesn&apos;t touch your rent, service fee, or wallet.
          This just sends the listing for review.
        </div>
      </div>

      {error && (
        <div role="alert" className="mx-5 mb-4 rounded-2xl bg-red-soft px-3.5 py-3 text-meta text-red">
          {error}
          {/camera|live|pin/i.test(error) && (
            <Link href={`/post/photos?listingId=${encodeURIComponent(listingId)}`} className="mt-1 block font-semibold underline">
              Add live photos and video
            </Link>
          )}
        </div>
      )}

      {feePaid && (
        <div className="mx-5 mb-4 flex items-center gap-3 rounded-2xl bg-green/12 p-3.5">
          <div className="flex h-[30px] w-[30px] flex-shrink-0 items-center justify-center rounded-full bg-green">
            <CheckIcon size={14} className="text-white" />
          </div>
          <div>
            <div className="text-meta font-semibold">Commitment fee paid</div>
            <div className="text-caption text-ink/60">
              Ready to submit — our team typically reviews within a few hours.
            </div>
          </div>
        </div>
      )}

      <div className="mx-5 flex items-start gap-3 rounded-2xl bg-paper p-3.5">
        <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-[10px] bg-blue">
          <LockIcon size={16} className="text-white" />
        </div>
        <div>
          <div className="text-meta font-semibold">What happens after you submit</div>
          <div className="text-caption text-muted">
            Your NIN match, photos, tenancy agreement, and location pin are reviewed together.
            You&apos;ll be notified once your listing goes live.
          </div>
        </div>
      </div>
    </AppScreen>
  );
}

export default function ReviewPage() {
  return (
    <RequireAuth>
      <Suspense fallback={null}>
        <ReviewContent />
      </Suspense>
    </RequireAuth>
  );
}
