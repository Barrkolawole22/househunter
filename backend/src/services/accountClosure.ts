import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { ApplicationModel } from "../models/Application.js";
import { ListingModel } from "../models/Listing.js";
import { OccupantPayoutModel, WithdrawalRequestModel } from "../models/Misc.js";
import { UserModel, type IUser } from "../models/User.js";
import { WalletTransactionModel } from "../models/WalletTransaction.js";
import { badRequest } from "../utils/errors.js";
import { lostQueueRefund, withTransaction } from "./walletService.js";
import { notifyAdmins } from "./notificationService.js";
import { sendEmail, accountClosedEmail, closureRefundAlertEmail } from "./email.js";
import { env } from "../config/env.js";

const OPEN = ["awaiting_inspection", "proceeding"];

/** What closing an account pays back. Reusable credit is not cash and is given up. */
export function closureRefundAmount(wallet: IUser["wallet"]) {
  return (wallet.withdrawable ?? 0) + (wallet.refunded ?? 0) + (wallet.held ?? 0);
}

/**
 * Closes an account: cancels open applications, queues all withdrawable money for
 * admin approval, then anonymises the account. Used by both the user and admin.
 * Refuses (changing nothing) when something needs a human decision first.
 */
export async function closeAccount(user: IUser): Promise<{ refundAmount: number }> {
  const userId = user._id;
  if (await ListingModel.exists({ occupantId: userId, status: { $in: ["pending_review", "live", "flagged"] } })) {
    throw badRequest("There is an active listing. Take it down first.");
  }
  if (await ApplicationModel.exists({ renterId: userId, status: "passed_valid_fault" })) {
    throw badRequest("A refund claim is still being decided. Resolve it first.");
  }
  if (await OccupantPayoutModel.exists({ occupantId: userId, status: { $in: ["held", "payable"] } })) {
    throw badRequest("A poster payment is still pending. Release it first.");
  }
  const owed = closureRefundAmount(user.wallet);
  const bank = user.bankAccount;
  if (owed > 0 && !bank) {
    throw badRequest(`₦${owed.toLocaleString()} is owed but no bank account is linked. Link one in Profile first.`);
  }

  const open = await ApplicationModel.find({ renterId: userId, status: { $in: OPEN } });
  for (const application of open) {
    const listing = await ListingModel.findById(application.listingId, { title: 1 });
    await withTransaction(async (session) => {
      const fresh = await ApplicationModel.findOne({ _id: application._id, status: { $in: OPEN } }, null, { session });
      if (!fresh) return;
      // Marked closed first, so the shared deposit is released with the last one.
      fresh.status = "lost_queue_refunded";
      await fresh.save({ session });
      await lostQueueRefund(userId, fresh.depositAmount, fresh.listingId, listing?.title ?? "Listing", fresh._id, session);
    });
    // Give the viewing slot back to the poster.
    await ListingModel.updateOne(
      { _id: application.listingId, "inspectionSlots.renterId": userId },
      { $set: { "inspectionSlots.$.status": "open" }, $unset: { "inspectionSlots.$.renterId": "" } }
    );
  }

  const current = await UserModel.findById(userId);
  if (!current) throw badRequest("Account not found");
  if ((current.wallet.held ?? 0) > 0) throw badRequest("A deposit is still held. Resolve it first.");
  const amount = closureRefundAmount(current.wallet);
  const credit = current.wallet.locked_to_reuse ?? 0;

  if (amount > 0 && bank) {
    const details = {
      userName: current.name,
      amount,
      reason: "account_closure" as const,
      bankAccount: { bankCode: bank.bankCode, accountNumber: bank.accountNumber, accountName: bank.accountName },
    };
    // A withdrawal already waiting is folded into this one, so nothing is paid twice.
    await WithdrawalRequestModel.findOneAndUpdate(
      { userId, status: "pending" },
      { $set: details },
      { upsert: true }
    );
  }
  if (credit > 0) {
    await WalletTransactionModel.create({
      userId,
      userName: current.name,
      type: "credit_forfeited",
      amount: -credit,
      state: "completed",
    });
  }

  const { email, name } = current;
  await UserModel.findByIdAndUpdate(userId, {
    $set: {
      name: "Deleted user",
      email: `deleted-${userId}@househunter.invalid`,
      phone: "",
      passwordHash: await bcrypt.hash(crypto.randomUUID(), 10),
      deletedAt: new Date(),
      "wallet.locked_to_reuse": 0,
    },
    $unset: { avatarColor: "", bankAccount: "", "wallet.lockedToReuseSince": "" },
    $inc: { tokenVersion: 1 }, // signs them out everywhere
  });

  const mail = accountClosedEmail({ name, amount });
  void sendEmail({ to: email, ...mail }).catch((err) => console.error("[closure] email failed", err));
  if (amount > 0) void alertAdmins(name, amount);
  return { refundAmount: amount };
}

async function alertAdmins(name: string, amount: number) {
  try {
    await notifyAdmins({
      type: "closure_refund",
      title: "Refund waiting for approval",
      message: `${name} closed their account. ₦${amount.toLocaleString()} to pay.`,
    });
    const admins = await UserModel.find({ role: "admin", deletedAt: { $exists: false } }, { email: 1 });
    const mail = closureRefundAlertEmail({ name, amount, url: `${env.frontendUrl}/admin/payments` });
    await Promise.allSettled(admins.map((a) => sendEmail({ to: a.email, ...mail })));
  } catch (err) {
    console.error("[closure] admin alert failed", err);
  }
}
