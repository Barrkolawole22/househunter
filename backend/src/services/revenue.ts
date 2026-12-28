import { WalletTransactionModel } from "../models/WalletTransaction.js";
import { ListingModel } from "../models/Listing.js";
import { UserModel } from "../models/User.js";
import { OccupantPayoutModel } from "../models/Misc.js";
import { env } from "../config/env.js";

/**
 * Revenue report (batch 21), built from the money ledger.
 *
 * Earned (what GoodNeighbour keeps):
 *   service fees      deposit_applied (the held deposit spent when a renter accepts)
 *                     + balance_payment (the rest of the fee, paid on acceptance)
 *   commitment fees   commitment_fee (₦1,000 per listing, non-refundable)
 * Paid back out (costs that come off revenue):
 *   poster incentives occupant_incentive (released to posters' wallets)
 *   referral credits  referral_credit (reusable viewing credit)
 *   goodwill credits  admin_refund rows marked "Goodwill credit" (new money from us;
 *                     turning a user's own reusable credit into cash is NOT a cost)
 * Not revenue: viewing deposits while held, refunded or kept as reusable credit. That's
 * still the renter's money, shown separately as "money held for users".
 *
 * Commitment fees paid before batch 21 have no ledger row (the fee was only flagged on
 * the listing). Those are counted from listings marked paid, at the current fee, dated
 * by when the listing was created, and reported separately as an estimate.
 */

export const TZ = "Africa/Lagos";

const GOODWILL_RE = "^Goodwill credit";

/** One $group key per bucket we report, so a single aggregate serves totals and months. */
const bucketExpr = {
  $switch: {
    branches: [
      { case: { $eq: ["$type", "deposit_applied"] }, then: "serviceDeposit" },
      { case: { $eq: ["$type", "balance_payment"] }, then: "serviceBalance" },
      { case: { $eq: ["$type", "commitment_fee"] }, then: "commitment" },
      { case: { $eq: ["$type", "occupant_incentive"] }, then: "incentives" },
      { case: { $eq: ["$type", "referral_credit"] }, then: "referrals" },
      {
        case: {
          $and: [
            { $eq: ["$type", "admin_refund"] },
            { $regexMatch: { input: { $ifNull: ["$listingTitle", ""] }, regex: GOODWILL_RE } },
          ],
        },
        then: "goodwill",
      },
      { case: { $eq: ["$type", "wallet_funding"] }, then: "funding" },
      { case: { $eq: ["$type", "withdrawal"] }, then: "withdrawals" },
    ],
    default: "other",
  },
};

const TYPES = [
  "deposit_applied",
  "balance_payment",
  "commitment_fee",
  "occupant_incentive",
  "referral_credit",
  "admin_refund",
  "wallet_funding",
  "withdrawal",
];

export interface RevenueFigures {
  serviceFees: number;
  homesLet: number;
  commitmentFees: number;
  listingsPaid: number;
  commitmentFeesEstimated: number; // part of commitmentFees from before ledger tracking
  gross: number;
  incentives: number;
  referrals: number;
  goodwill: number;
  costs: number;
  net: number;
  walletFunding: number;
  withdrawals: number;
}

type Sums = Record<string, { total: number; count: number }>;

function figures(s: Sums, legacy: { count: number; total: number }): RevenueFigures {
  const v = (k: string) => Math.abs(s[k]?.total ?? 0);
  const serviceFees = v("serviceDeposit") + v("serviceBalance");
  const commitmentFees = v("commitment") + legacy.total;
  const gross = serviceFees + commitmentFees;
  const incentives = v("incentives");
  const referrals = v("referrals");
  const goodwill = v("goodwill");
  const costs = incentives + referrals + goodwill;
  return {
    serviceFees,
    homesLet: s.serviceDeposit?.count ?? 0,
    commitmentFees,
    listingsPaid: (s.commitment?.count ?? 0) + legacy.count,
    commitmentFeesEstimated: legacy.total,
    gross,
    incentives,
    referrals,
    goodwill,
    costs,
    net: gross - costs,
    walletFunding: v("funding"),
    withdrawals: v("withdrawals"),
  };
}

/** Listings marked paid that have no commitment_fee ledger row (paid before batch 21). */
async function legacyCommitmentFees(match: Record<string, unknown>, byMonth: boolean) {
  const tracked = await WalletTransactionModel.distinct("listingId", { type: "commitment_fee" });
  const rows = await ListingModel.aggregate([
    { $match: { commitmentFeePaid: true, _id: { $nin: tracked }, ...match } },
    {
      $group: {
        _id: byMonth ? { $dateToString: { format: "%Y-%m", date: "$createdAt", timezone: TZ } } : null,
        count: { $sum: 1 },
      },
    },
  ]);
  return rows.map((r: { _id: string | null; count: number }) => ({
    month: r._id,
    count: r.count,
    total: r.count * env.occupantCommitmentFee,
  }));
}

/** Lagos-midnight Date for a YYYY-MM-DD string. */
export function lagosDate(ymd: string, endOfDay = false): Date {
  const d = new Date(`${ymd}T00:00:00+01:00`);
  return endOfDay ? new Date(d.getTime() + 86400000) : d;
}

export async function revenueForRange(from: Date, to: Date): Promise<RevenueFigures> {
  const range = { createdAt: { $gte: from, $lt: to } };
  const rows = await WalletTransactionModel.aggregate([
    { $match: { type: { $in: TYPES }, ...range } },
    { $group: { _id: bucketExpr, total: { $sum: "$amount" }, count: { $sum: 1 } } },
  ]);
  const sums: Sums = Object.fromEntries(rows.map((r: { _id: string; total: number; count: number }) => [r._id, r]));
  const [legacy] = await legacyCommitmentFees(range, false);
  return figures(sums, legacy ?? { count: 0, total: 0 });
}

/** The last `months` calendar months (Lagos time), oldest first, including the current one. */
export async function revenueByMonth(months = 12): Promise<(RevenueFigures & { month: string })[]> {
  const now = new Date();
  const lagosNow = new Date(now.getTime() + 3600000); // UTC+1, no daylight saving
  const startY = lagosNow.getUTCFullYear();
  const startM = lagosNow.getUTCMonth() - (months - 1);
  const first = new Date(Date.UTC(startY, startM, 1) - 3600000); // Lagos midnight on the 1st
  const range = { createdAt: { $gte: first } };

  const rows = await WalletTransactionModel.aggregate([
    { $match: { type: { $in: TYPES }, ...range } },
    {
      $group: {
        _id: { month: { $dateToString: { format: "%Y-%m", date: "$createdAt", timezone: TZ } }, bucket: bucketExpr },
        total: { $sum: "$amount" },
        count: { $sum: 1 },
      },
    },
  ]);
  const legacy = await legacyCommitmentFees(range, true);

  const out: (RevenueFigures & { month: string })[] = [];
  for (let i = 0; i < months; i++) {
    const d = new Date(Date.UTC(startY, startM + i, 1));
    const month = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    const sums: Sums = {};
    for (const r of rows as { _id: { month: string; bucket: string }; total: number; count: number }[]) {
      if (r._id.month === month) sums[r._id.bucket] = { total: r.total, count: r.count };
    }
    const l = legacy.find((x) => x.month === month) ?? { count: 0, total: 0 };
    out.push({ month, ...figures(sums, l) });
  }
  return out;
}

/** Right now: money in users' wallets (theirs, not ours) and incentives owed to posters. */
export async function moneyHeldSnapshot() {
  const [w] = await UserModel.aggregate([
    { $match: { deletedAt: null } },
    {
      $group: {
        _id: null,
        withdrawable: { $sum: { $add: [{ $ifNull: ["$wallet.withdrawable", 0] }, { $ifNull: ["$wallet.refunded", 0] }] } },
        reusable: { $sum: { $ifNull: ["$wallet.locked_to_reuse", 0] } },
        held: { $sum: { $ifNull: ["$wallet.held", 0] } },
      },
    },
  ]);
  const [p] = await OccupantPayoutModel.aggregate([
    { $match: { status: { $in: ["held", "payable"] } } },
    { $group: { _id: null, total: { $sum: "$amount" }, count: { $sum: 1 } } },
  ]);
  const withdrawable = w?.withdrawable ?? 0;
  const reusable = w?.reusable ?? 0;
  const held = w?.held ?? 0;
  return {
    withdrawable,
    reusable,
    held,
    totalUserMoney: withdrawable + reusable + held,
    incentivesOwed: p?.total ?? 0,
    incentivesOwedCount: p?.count ?? 0,
  };
}
