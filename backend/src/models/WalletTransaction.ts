import { Schema, model, Types } from "mongoose";

export type TransactionType =
  | "wallet_funding"
  | "viewing_deposit"
  | "balance_payment"
  | "occupant_incentive"
  | "lost_queue_refund"
  | "tier1_refund"
  | "withdrawal"
  | "commitment_fee"
  | "unclaimed_funds_refund"
  | "deposit_released" // held deposit returned to usable (reusable) credit
  | "deposit_applied" // held deposit consumed toward the service fee on acceptance
  | "admin_refund" // staff refund: reusable credit made withdrawable, or a goodwill credit (batch 16)
  | "referral_credit"
  | "credit_forfeited"; // reusable credit given up when an account is closed // reusable viewing credit for referring someone who leased (services/referralService.ts)

export type TransactionState = "locked" | "completed" | "held" | "withdrawable";

export interface IWalletTransaction {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  userName: string;
  type: TransactionType;
  listingId?: Types.ObjectId;
  listingTitle?: string;
  applicationId?: Types.ObjectId;
  amount: number; // negative = debit, positive = credit
  state: TransactionState;
  paystackRef?: string;
  createdAt: Date;
}

const walletTransactionSchema = new Schema<IWalletTransaction>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    userName: { type: String, required: true },
    type: {
      type: String,
      enum: [
        "wallet_funding",
        "viewing_deposit",
        "balance_payment",
        "occupant_incentive",
        "lost_queue_refund",
        "tier1_refund",
        "withdrawal",
        "commitment_fee",
        "unclaimed_funds_refund",
        "deposit_released",
        "deposit_applied",
        "referral_credit",
        "admin_refund",
        "credit_forfeited",
      ],
      required: true,
    },
    listingId: { type: Schema.Types.ObjectId, ref: "Listing" },
    listingTitle: String,
    applicationId: { type: Schema.Types.ObjectId, ref: "Application" },
    amount: { type: Number, required: true },
    state: { type: String, enum: ["locked", "completed", "held", "withdrawable"], required: true },
    paystackRef: { type: String, index: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const WalletTransactionModel = model<IWalletTransaction>(
  "WalletTransaction",
  walletTransactionSchema
);
