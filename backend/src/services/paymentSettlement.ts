import { Types } from "mongoose";
import { verifyTransaction } from "./paystack.js";
import { fundWallet } from "./walletService.js";
import { ListingModel } from "../models/Listing.js";
import { WalletTransactionModel } from "../models/WalletTransaction.js";
import { UserModel } from "../models/User.js";

export type SettlementResult =
  | { settled: true; alreadyProcessed: boolean; type: string }
  | { settled: false; reason: string };

/**
 * Verifies a Paystack reference directly with Paystack (never trusts the caller) and
 * credits the wallet / marks the commitment fee paid — exactly what the webhook does.
 * Shared so both the webhook (routes/payments.ts) and the callback-verify endpoint
 * (same file, /api/payments/verify) apply identical, idempotent logic. Safe to call
 * twice for the same reference — the WalletTransactionModel existence check below
 * means whichever of (webhook, callback-verify) gets there first wins; the other is a
 * no-op.
 */
export async function settlePaystackReference(reference: string): Promise<SettlementResult> {
  const verified = await verifyTransaction(reference);
  if (!verified.data || verified.data.status !== "success") {
    return { settled: false, reason: "Payment was not successful" };
  }

  const metadata = verified.data.metadata as Record<string, string>;
  const amount = verified.data.amount / 100;

  const already = await WalletTransactionModel.exists({ paystackRef: verified.data.reference });
  if (already) {
    return { settled: true, alreadyProcessed: true, type: metadata.type ?? "unknown" };
  }

  switch (metadata.type) {
    case "wallet_funding": {
      await fundWallet(new Types.ObjectId(metadata.userId), amount, verified.data.reference);
      break;
    }
    case "commitment_fee": {
      const listing = await ListingModel.findByIdAndUpdate(metadata.listingId, { $set: { commitmentFeePaid: true } }, { new: true });
      // Batch 21: keep a ledger row so the fee shows in revenue and in the poster's
      // transaction history. Paid by card, so it doesn't touch their wallet balance.
      // The paystackRef also makes a second webhook for the same payment a no-op.
      if (listing) {
        const poster = await UserModel.findById(listing.occupantId).select("name");
        await WalletTransactionModel.create({
          userId: listing.occupantId,
          userName: poster?.name ?? "Poster",
          type: "commitment_fee",
          listingId: listing._id,
          listingTitle: listing.title,
          amount: -amount,
          state: "completed",
          paystackRef: verified.data.reference,
        });
      }
      break;
    }
    default:
      return { settled: false, reason: "Unrecognized payment type" };
  }

  return { settled: true, alreadyProcessed: false, type: metadata.type };
}
