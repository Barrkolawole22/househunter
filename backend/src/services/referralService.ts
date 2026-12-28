import { randomBytes } from "node:crypto";
import type { Types } from "mongoose";
import { UserModel } from "../models/User.js";
import { WalletTransactionModel } from "../models/WalletTransaction.js";
import { notify } from "./notificationService.js";
import { env } from "../config/env.js";

// No 0/O, 1/I/L: codes get read aloud and typed from WhatsApp messages.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function generateReferralCode(length = 8): string {
  const bytes = randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
}

/** Returns the user's code, creating it on first use. Retries on the rare collision. */
export async function ensureReferralCode(userId: Types.ObjectId | string): Promise<string> {
  const existing = await UserModel.findById(userId, { referralCode: 1 });
  if (existing?.referralCode) return existing.referralCode;
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateReferralCode();
    try {
      const updated = await UserModel.findOneAndUpdate(
        { _id: userId, referralCode: { $exists: false } },
        { $set: { referralCode: code } },
        { new: true }
      );
      if (updated?.referralCode) return updated.referralCode;
      const again = await UserModel.findById(userId, { referralCode: 1 });
      if (again?.referralCode) return again.referralCode; // set concurrently by another request
    } catch (err: any) {
      if (err?.code !== 11000) throw err; // duplicate code: try another
    }
  }
  throw new Error("Could not allocate a referral code");
}

/** Resolves a code typed at signup to the referrer's id, or undefined if it isn't valid. */
export async function resolveReferrer(code: string | undefined): Promise<Types.ObjectId | undefined> {
  const clean = (code ?? "").trim().toUpperCase();
  if (!/^[A-Z0-9]{6,12}$/.test(clean)) return undefined;
  const referrer = await UserModel.findOne({ referralCode: clean, deletedAt: { $exists: false }, suspended: false }, { _id: 1 });
  return referrer?._id;
}

/**
 * Called after a lease completes (services/applicationService.ts acceptApplication)
 * for both the renter and the poster. If that person was referred and this is their
 * first lease, their referrer earns env.referralRewardAmount as reusable viewing
 * credit (locked_to_reuse: spendable on deposits, never withdrawable as cash, which
 * takes the profit out of self-referral rings).
 *
 * Exactly-once per referred person: the referralRewardedAt stamp is set with a
 * conditional update, so two leases completing at the same moment can't both pay.
 * Never throws; a referral problem must not affect the lease.
 */
export async function maybeRewardReferral(referredUserId: Types.ObjectId | string): Promise<void> {
  try {
    const claimed = await UserModel.findOneAndUpdate(
      { _id: referredUserId, referredBy: { $exists: true }, referralRewardedAt: { $exists: false } },
      { $set: { referralRewardedAt: new Date() } },
      { new: true }
    );
    if (!claimed?.referredBy) return;
    if (claimed.referredBy.toString() === claimed._id.toString()) return;

    const amount = env.referralRewardAmount;
    if (!(amount > 0)) return; // tracking only

    const before = await UserModel.findById(claimed.referredBy, { wallet: 1 });
    if (!before) return;
    const wasEmpty = before.wallet.locked_to_reuse <= 0;
    const referrer = await UserModel.findByIdAndUpdate(
      claimed.referredBy,
      {
        $inc: { "wallet.locked_to_reuse": amount },
        ...(wasEmpty ? { $set: { "wallet.lockedToReuseSince": new Date() } } : {}),
      },
      { new: true }
    );
    if (!referrer) return;
    await WalletTransactionModel.create({
      userId: referrer._id,
      userName: referrer.name,
      type: "referral_credit",
      amount,
      state: "locked",
    });
    await notify({
      userId: referrer._id,
      type: "referral_reward",
      title: "You earned referral credit",
      message: `Someone you invited just completed their first lease on GoodNeighbour. Your viewing credit went up.`,
    });
  } catch (err) {
    console.error("[referral] reward failed", err);
  }
}
