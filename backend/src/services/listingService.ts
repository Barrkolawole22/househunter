import { IListing, isVerificationComplete, ListingModel } from "../models/Listing.js";
import { env } from "../config/env.js";
import { badRequest } from "../utils/errors.js";
import { liveMediaProblem, type MediaSet } from "../utils/liveMedia.js";

export function listingMediaSet(listing: IListing): MediaSet {
  return {
    pin: listing.gps,
    photoUrls: listing.photoUrls ?? [],
    videoId: listing.video?.streamId,
    meta: listing.mediaMeta ?? [],
  };
}

/**
 * Fee model (as specified by the founder):
 * - Viewing deposit is a hardcoded ₦30,000 (env.viewingDepositAmount) — same for every
 *   listing regardless of rent. Never a percentage of anything.
 * - Below env.lowRentThreshold (₦150,000/yr): the Service Fee IS the deposit itself —
 *   nothing further is collected on acceptance (balancePayment = 0). The poster's
 *   incentive is the flat env.occupantIncentiveAmount (₦25,000), same as any other
 *   listing, via platformOccupantSplit(); the platform keeps the rest.
 * - At or above the threshold: Service Fee = env.serviceFeePercentOfRent% of rent
 *   (capped at 20%). The ₦30,000 already paid as the viewing deposit counts toward
 *   it; balancePayment is whatever's left, collected on acceptance.
 *   (20% of exactly ₦150,000 = ₦30,000 — balancePayment is 0 right at the boundary,
 *   which is intentional, not a bug.)
 */
export function computeFees(params: { price: number }) {
  const viewingDeposit = env.viewingDepositAmount;
  if (params.price < env.lowRentThreshold) {
    return { serviceFee: viewingDeposit, viewingDeposit, balancePayment: 0 };
  }
  const serviceFee = Math.round(params.price * (env.serviceFeePercentOfRent / 100));
  const balancePayment = Math.max(serviceFee - viewingDeposit, 0);
  return { serviceFee, viewingDeposit, balancePayment };
}

export function platformOccupantSplit(serviceFee: number) {
  // Flat amount, never a percentage — and never more than the fee actually collected.
  const occupantIncentive = Math.min(env.occupantIncentiveAmount, serviceFee);
  const platformShare = serviceFee - occupantIncentive;
  return { platformShare, occupantIncentive };
}

/**
 * The current frontend post flow (v2) never collects a move-out date from the occupant,
 * so it's defaulted here to the doc §4 maximum (30 days out) rather than left unset.
 * Flagged to Mike: if a real move-out date matters for lifecycle check-ins, the frontend
 * needs a field added back.
 */
export function defaultMoveOutDate(): Date {
  const d = new Date();
  d.setDate(d.getDate() + env.moveOutMaxDays);
  return d;
}

/** Sets the next lifecycle check-in due date (3 days before move-out, doc §4). */
export function computeCheckInDueDate(moveOutDate: Date): Date {
  const due = new Date(moveOutDate);
  due.setDate(due.getDate() - env.lifecycleCheckinDaysBefore);
  return due;
}

/** Gate for occupant's draft -> pending_review submission (doc §4's checklist, minus the
 *  landlord call which is an admin-side step performed during review, not before submission).
 *  NIN is intentionally not part of this gate — see isVerificationComplete's docstring. */
export function assertReadyForReview(listing: IListing) {
  if (!listing.commitmentFeePaid) {
    throw badRequest("The commitment fee must be paid before submitting for review");
  }
  if (!isVerificationComplete(listing)) {
    throw badRequest("A tenancy agreement and at least one photo are required before submitting");
  }
  const media = liveMediaProblem(listingMediaSet(listing));
  if (media) throw badRequest(media);
}
