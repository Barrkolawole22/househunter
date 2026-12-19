import mongoose, { ClientSession, Types } from "mongoose";
import { UserModel } from "../models/User.js";
import { WalletTransactionModel, TransactionType, TransactionState } from "../models/WalletTransaction.js";
import { env } from "../config/env.js";
import { ApplicationModel } from "../models/Application.js";
import { DisputeModel } from "../models/Dispute.js";

/*
 * ONE VIEWING DEPOSIT, SHARED BY ALL OPEN APPLICATIONS
 *
 * A renter tops up the viewing deposit (VIEWING_DEPOSIT_AMOUNT, e.g. 30,000) once.
 * The first application moves it into `held`; every further application, on any
 * listing, reuses that same held deposit instead of taking another 30,000. Held
 * money can't be withdrawn.
 *
 * It leaves `held` only when the LAST application using it ends:
 *  - no fault (renter declined, inspection lapsed, forfeited, claim denied)
 *    -> locked_to_reuse: reusable on new applications, still not withdrawable;
 *  - poster or platform at fault (poster unavailable, listing leased to someone
 *    else, claim approved) -> refunded: withdrawable, as before;
 *  - renter takes a home -> spent on that lease.
 * While other applications are still open, an ending application releases nothing:
 * the deposit is still backing them.
 *
 * Before this, every application (even "Message the poster") held its own 30,000,
 * and the held amount stopped counting as access, so a single top-up worked for
 * exactly one listing.
 */

/** Statuses during which an application relies on the held deposit. */
const DEPOSIT_IN_USE_STATUSES = ["awaiting_inspection", "proceeding", "passed_valid_fault"];

/**
 * The largest deposit any OTHER open application of this renter still needs.
 * A "passed_valid_fault" application only counts while its claim is undecided.
 */
export async function depositStillNeeded(
  renterId: Types.ObjectId,
  excludeApplicationId: Types.ObjectId,
  session?: ClientSession
): Promise<number> {
  const others = await ApplicationModel.find(
    { renterId, _id: { $ne: excludeApplicationId }, status: { $in: DEPOSIT_IN_USE_STATUSES } },
    { depositAmount: 1, status: 1 }
  ).session(session ?? null);
  const claimed = others.filter((a) => a.status === "passed_valid_fault").map((a) => a._id);
  const decided = new Set(
    claimed.length
      ? (
          await DisputeModel.find(
            { applicationId: { $in: claimed }, status: { $in: ["approved", "denied"] } },
            { applicationId: 1 }
          ).session(session ?? null)
        ).map((d) => d.applicationId.toString())
      : []
  );
  return others
    .filter((a) => a.status !== "passed_valid_fault" || !decided.has(a._id.toString()))
    .reduce((max, a) => Math.max(max, a.depositAmount ?? 0), 0);
}

/** How much of `held` can leave when an application ends: whatever the others don't need. */
export function planRelease(held: number, stillNeeded: number): number {
  return Math.max(0, held - Math.max(0, stillNeeded));
}

/** How much new money an application must put into `held`: only what's missing. */
export function planCommitTopUp(held: number, depositAmount: number): number {
  return Math.max(0, depositAmount - Math.max(0, held));
}

/**
 * Moves an ending application's share of the held deposit to `to`. Releases nothing
 * while other open applications still use it. Records a ledger row only when money moves.
 */
async function releaseHeld(
  userId: Types.ObjectId,
  applicationId: Types.ObjectId,
  to: "locked_to_reuse" | "refunded",
  ledger: { type: TransactionType; state: TransactionState },
  extra: { listingId: Types.ObjectId; listingTitle: string },
  session?: ClientSession
) {
  const current = await UserModel.findById(userId).session(session ?? null);
  if (!current) throw new InsufficientFundsError();
  const amount = planRelease(current.wallet.held ?? 0, await depositStillNeeded(userId, applicationId, session));
  if (amount <= 0) return current;

  const wasEmpty = current.wallet.locked_to_reuse <= 0;
  const user = await UserModel.findOneAndUpdate(
    { _id: userId, "wallet.held": { $gte: amount } },
    {
      $inc: { "wallet.held": -amount, [`wallet.${to}`]: amount },
      // B4: start the unclaimed-funds clock only when the bucket was empty.
      ...(to === "locked_to_reuse" && wasEmpty ? { $set: { "wallet.lockedToReuseSince": new Date() } } : {}),
    },
    { new: true, session }
  );
  if (!user) throw new InsufficientFundsError();
  await record(userId, user.name, ledger.type, amount, ledger.state, { ...extra, applicationId }, session);
  return user;
}

export class InsufficientFundsError extends Error {
  constructor() {
    super("Insufficient wallet balance in the required state");
    this.name = "InsufficientFundsError";
  }
}

async function record(
  userId: Types.ObjectId,
  userName: string,
  type: TransactionType,
  amount: number,
  state: TransactionState,
  extra: { listingId?: Types.ObjectId; listingTitle?: string; applicationId?: Types.ObjectId; paystackRef?: string } = {},
  session?: ClientSession
) {
  await WalletTransactionModel.create([{ userId, userName, type, amount, state, ...extra }], { session });
}

/** Credits withdrawable balance after a verified Paystack funding transaction. */
export async function fundWallet(userId: Types.ObjectId, amount: number, paystackRef: string) {
  const user = await UserModel.findByIdAndUpdate(
    userId,
    { $inc: { "wallet.withdrawable": amount } },
    { new: true }
  );
  if (!user) throw new Error("User not found");
  await record(userId, user.name, "wallet_funding", amount, "withdrawable", { paystackRef });
  return user;
}

/**
 * Application creation: moves `amount` from the renter's usable balance into `held`
 * (the "committed" state referenced in doc §6). Draws from `locked_to_reuse` first —
 * that bucket exists specifically to be reusable on a future application — and tops
 * up any shortfall from `withdrawable`. (Bug fix: this previously only ever debited
 * `withdrawable`, so locked_to_reuse funds could never actually be reused despite the
 * name — every application silently required fresh withdrawable balance instead.)
 */
/**
 * Cash the user can spend or withdraw = funded money (wallet.withdrawable) + refunded
 * money (wallet.refunded). Refunds (lost-queue, poster-unavailable, approved claims,
 * unclaimed-credit sweep) are credited to `refunded`, and the balance/access checks
 * already count it — but the debit paths below used to look at `withdrawable` only,
 * so refunded money showed in the balance yet could be neither spent on a new deposit
 * nor withdrawn ("I have money but have to fund again"). This plans a debit across
 * both buckets, funded money first, or returns null if there isn't enough in total.
 */
export function planCashDebit(
  wallet: { withdrawable: number; refunded: number },
  amount: number
): { fromWithdrawable: number; fromRefunded: number } | null {
  if (amount < 0 || wallet.withdrawable + wallet.refunded < amount) return null;
  const fromWithdrawable = Math.min(wallet.withdrawable, amount);
  return { fromWithdrawable, fromRefunded: amount - fromWithdrawable };
}

export async function commitDeposit(
  userId: Types.ObjectId,
  amount: number,
  listingId: Types.ObjectId,
  listingTitle: string,
  applicationId: Types.ObjectId,
  session: ClientSession
) {
  const current = await UserModel.findById(userId).session(session);
  if (!current) throw new InsufficientFundsError();

  // The deposit already held for another open application covers this one too.
  const topUp = planCommitTopUp(current.wallet.held ?? 0, amount);
  if (topUp === 0) return current;

  const fromLocked = Math.min(current.wallet.locked_to_reuse, topUp);
  const cash = planCashDebit(current.wallet, topUp - fromLocked);
  if (!cash) throw new InsufficientFundsError();
  const lockedAfter = current.wallet.locked_to_reuse - fromLocked;

  const user = await UserModel.findOneAndUpdate(
    {
      _id: userId,
      "wallet.locked_to_reuse": { $gte: fromLocked },
      "wallet.withdrawable": { $gte: cash.fromWithdrawable },
      "wallet.refunded": { $gte: cash.fromRefunded },
    },
    {
      $inc: {
        "wallet.locked_to_reuse": -fromLocked,
        "wallet.withdrawable": -cash.fromWithdrawable,
        "wallet.refunded": -cash.fromRefunded,
        "wallet.held": topUp,
      },
      // B4: bucket emptied out — clear the unclaimed-funds clock.
      ...(lockedAfter <= 0 ? { $unset: { "wallet.lockedToReuseSince": "" } } : {}),
    },
    { new: true, session }
  );
  if (!user) throw new InsufficientFundsError();
  await record(
    userId,
    user.name,
    "viewing_deposit",
    -topUp,
    "locked",
    { listingId, listingTitle, applicationId },
    session
  );
  return user;
}

/** Lost-Queue Refund: the listing went to someone else, or the poster couldn't do the
 *  inspection. Released to withdrawable (refunded) once no other application uses it. */
export async function lostQueueRefund(
  userId: Types.ObjectId,
  _amount: number,
  listingId: Types.ObjectId,
  listingTitle: string,
  applicationId: Types.ObjectId,
  session: ClientSession
) {
  return releaseHeld(
    userId,
    applicationId,
    "refunded",
    { type: "lost_queue_refund", state: "withdrawable" },
    { listingId, listingTitle },
    session
  );
}

/** No-fault end (declined, lapsed, forfeited, claim denied): released to
 *  locked_to_reuse (reusable, not withdrawable) once no other application uses it. */
export async function moveToLockedToReuse(
  userId: Types.ObjectId,
  _amount: number,
  listingId: Types.ObjectId,
  listingTitle: string,
  applicationId: Types.ObjectId,
  session?: ClientSession
) {
  return releaseHeld(
    userId,
    applicationId,
    "locked_to_reuse",
    { type: "deposit_released", state: "locked" },
    { listingId, listingTitle },
    session
  );
}

/** Confirmed Tier 1 fault (admin approved the claim): released to withdrawable
 *  (refunded) once no other application uses it. */
export async function tier1Refund(
  userId: Types.ObjectId,
  _amount: number,
  listingId: Types.ObjectId,
  listingTitle: string,
  applicationId: Types.ObjectId
) {
  return releaseHeld(
    userId,
    applicationId,
    "refunded",
    { type: "tier1_refund", state: "withdrawable" },
    { listingId, listingTitle }
  );
}

/** Denied Tier 1 claim: held -> locked_to_reuse (doc §11.4). */
export async function tier1Deny(
  userId: Types.ObjectId,
  amount: number,
  listingId: Types.ObjectId,
  listingTitle: string,
  applicationId: Types.ObjectId
) {
  return moveToLockedToReuse(userId, amount, listingId, listingTitle, applicationId);
}

/** Forfeiture (doc §9): committed funds move to locked_to_reuse regardless of source state. */
export async function forfeitToLockedToReuse(
  userId: Types.ObjectId,
  amount: number,
  listingId: Types.ObjectId,
  listingTitle: string,
  applicationId: Types.ObjectId
) {
  return moveToLockedToReuse(userId, amount, listingId, listingTitle, applicationId);
}

/** Acceptance + Balance Payment: held Viewing Deposit is consumed (spent, leaves wallet) (doc §7). */
export async function consumeDepositOnAcceptance(
  userId: Types.ObjectId,
  amount: number,
  listingId: Types.ObjectId,
  listingTitle: string,
  applicationId: Types.ObjectId,
  session: ClientSession
) {
  // The renter has taken a home: the shared deposit is spent on this lease (never
  // more than is actually held). Any other open applications no longer have one
  // behind them; a new application will need a fresh top-up.
  const current = await UserModel.findById(userId).session(session);
  const spend = Math.min(current?.wallet.held ?? 0, amount);
  const user = await UserModel.findOneAndUpdate(
    { _id: userId, "wallet.held": { $gte: spend } },
    { $inc: { "wallet.held": -spend } },
    { new: true, session }
  );
  if (!user) throw new InsufficientFundsError();
  // Informational: usable balance was already reduced when the deposit was committed,
  // so this doesn't move spendable money — it records that the held deposit was spent.
  await record(userId, user.name, "deposit_applied", spend, "completed", { listingId, listingTitle, applicationId }, session);
  return user;
}

/** Balance Payment on acceptance is a fresh debit paid via Paystack, not from wallet held funds. */
export async function recordBalancePayment(
  userId: Types.ObjectId,
  amount: number,
  listingId: Types.ObjectId,
  listingTitle: string,
  applicationId: Types.ObjectId,
  paystackRef: string
) {
  const user = await UserModel.findById(userId);
  if (!user) throw new Error("User not found");
  await record(userId, user.name, "balance_payment", -amount, "completed", {
    listingId,
    listingTitle,
    applicationId,
    paystackRef,
  });
}

/** Withdrawal: only `withdrawable` funds qualify, subject to minimum enforced by caller. */
export async function debitWithdrawable(userId: Types.ObjectId, amount: number) {
  const current = await UserModel.findById(userId);
  const plan = current ? planCashDebit(current.wallet, amount) : null;
  if (!plan) throw new InsufficientFundsError();
  const user = await UserModel.findOneAndUpdate(
    {
      _id: userId,
      "wallet.withdrawable": { $gte: plan.fromWithdrawable },
      "wallet.refunded": { $gte: plan.fromRefunded },
    },
    { $inc: { "wallet.withdrawable": -plan.fromWithdrawable, "wallet.refunded": -plan.fromRefunded } },
    { new: true }
  );
  if (!user) throw new InsufficientFundsError();
  await record(userId, user.name, "withdrawal", -amount, "withdrawable");
  return user;
}

export async function refundFailedWithdrawal(userId: Types.ObjectId, amount: number) {
  await UserModel.findByIdAndUpdate(userId, { $inc: { "wallet.withdrawable": amount } });
}

/**
 * Balance Payment funded from wallet withdrawable balance. Deviation flagged to Mike:
 * the v2 frontend's payBalance(id, applicationId, amount) call carries no Paystack
 * reference/card token, so there's no way to charge a fresh payment server-side here —
 * this debits the wallet instead. If a real second Paystack charge is wanted, the
 * frontend needs a Paystack Inline step added before this call.
 */
export async function payBalanceFromWallet(
  userId: Types.ObjectId,
  amount: number,
  listingId: Types.ObjectId,
  listingTitle: string,
  applicationId: Types.ObjectId
) {
  const current = await UserModel.findById(userId);
  const plan = current ? planCashDebit(current.wallet, amount) : null;
  if (!plan) throw new InsufficientFundsError();
  const user = await UserModel.findOneAndUpdate(
    {
      _id: userId,
      "wallet.withdrawable": { $gte: plan.fromWithdrawable },
      "wallet.refunded": { $gte: plan.fromRefunded },
    },
    { $inc: { "wallet.withdrawable": -plan.fromWithdrawable, "wallet.refunded": -plan.fromRefunded } },
    { new: true }
  );
  if (!user) throw new InsufficientFundsError();
  await record(userId, user.name, "balance_payment", -amount, "completed", {
    listingId,
    listingTitle,
    applicationId,
  });
  return user;
}

export function withTransaction<T>(fn: (session: ClientSession) => Promise<T>): Promise<T> {
  return mongoose.connection.transaction(fn);
}

/**
 * B4: an unclaimed-funds policy for locked_to_reuse balances. Without this, money
 * sitting in that bucket for a user who simply stops using the app is indefinite
 * platform liability with no resolution path. Once a day (see jobs/scheduledJobs.ts),
 * any user whose locked_to_reuse balance has sat unchanged for longer than
 * env.unclaimedFundsDays gets it auto-moved to withdrawable_refunded (so they can pull
 * it out — no processing fee taken; simplest, least user-hostile resolution) and a
 * ledger entry recorded for transparency. Returns how many accounts were swept.
 */
export async function sweepUnclaimedLockedFunds(): Promise<number> {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - env.unclaimedFundsDays);

  const staleUsers = await UserModel.find({
    "wallet.locked_to_reuse": { $gt: 0 },
    "wallet.lockedToReuseSince": { $lt: cutoff },
  });

  for (const user of staleUsers) {
    const amount = user.wallet.locked_to_reuse;
    await UserModel.findByIdAndUpdate(user._id, {
      $inc: { "wallet.locked_to_reuse": -amount, "wallet.refunded": amount },
      $unset: { "wallet.lockedToReuseSince": "" },
    });
    await record(user._id, user.name, "unclaimed_funds_refund", amount, "withdrawable", {});
  }

  return staleUsers.length;
}
