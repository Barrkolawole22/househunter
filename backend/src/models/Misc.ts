import { Schema, model, Types } from "mongoose";

// Renter "report this listing" action.
export interface IListingReport {
  _id: Types.ObjectId;
  listingId: Types.ObjectId;
  reportedById: Types.ObjectId;
  reason: string;
  status: "open" | "reviewed";
  // Batch 16: who handled the report and what was done.
  resolution?: "dismissed" | "listing_taken_down" | "user_suspended" | "user_flagged";
  resolutionNote?: string;
  reviewedBy?: Types.ObjectId;
  reviewedByName?: string;
  reviewedAt?: Date;
  createdAt: Date;
}
const listingReportSchema = new Schema<IListingReport>(
  {
    listingId: { type: Schema.Types.ObjectId, ref: "Listing", required: true, index: true },
    reportedById: { type: Schema.Types.ObjectId, ref: "User", required: true },
    reason: { type: String, required: true },
    status: { type: String, enum: ["open", "reviewed"], default: "open", index: true },
    resolution: { type: String, enum: ["dismissed", "listing_taken_down", "user_suspended", "user_flagged"] },
    resolutionNote: String,
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User" },
    reviewedByName: String,
    reviewedAt: Date,
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
export const ListingReportModel = model<IListingReport>("ListingReport", listingReportSchema);

// Withdrawal requests (§11.5 approval queue -> Paystack payout).
export type WithdrawalStatus = "pending" | "approved" | "rejected" | "paid";
export interface IWithdrawalRequest {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  userName: string;
  amount: number;
  bankAccount: { bankCode: string; accountNumber: string; accountName: string };
  status: WithdrawalStatus;
  reason: "withdrawal" | "account_closure";
  paystackTransferRef?: string;
  // A-fix: audit trail — who approved/rejected this and when, distinct from paid-out
  // confirmation (paystackTransferRef only gets set once the transfer actually executes).
  reviewedBy?: Types.ObjectId;
  reviewedByName?: string;
  reviewedAt?: Date;
  rejectionReason?: string;
  createdAt: Date;
  updatedAt: Date;
}
const withdrawalRequestSchema = new Schema<IWithdrawalRequest>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    userName: { type: String, required: true },
    amount: { type: Number, required: true },
    bankAccount: {
      bankCode: { type: String, required: true },
      accountNumber: { type: String, required: true },
      accountName: { type: String, required: true },
    },
    status: { type: String, enum: ["pending", "approved", "rejected", "paid"], default: "pending", index: true },
    reason: { type: String, enum: ["withdrawal", "account_closure"], default: "withdrawal" },
    paystackTransferRef: String,
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User" },
    reviewedByName: String,
    reviewedAt: Date,
    rejectionReason: String,
  },
  { timestamps: true }
);
export const WithdrawalRequestModel = model<IWithdrawalRequest>(
  "WithdrawalRequest",
  withdrawalRequestSchema
);

// Occupant incentive payout, gated on doc §10's two renter confirmations.
export interface IOccupantPayout {
  _id: Types.ObjectId;
  occupantId: Types.ObjectId;
  occupantName: string;
  listingId: Types.ObjectId;
  listingTitle: string;
  applicationId: Types.ObjectId;
  amount: number;
  landlordIntroConfirmed: boolean;
  handoverSupportConfirmed: boolean;
  status: "held" | "payable" | "paid";
  // B2: appeal path for occupants whose payout is stuck on a renter's subjective
  // confirmation with no objective recourse.
  appealStatus: "none" | "pending" | "resolved";
  appealNote?: string;
  appealedAt?: Date;
  adminOverrideReason?: string;
  adminOverrideBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}
const occupantPayoutSchema = new Schema<IOccupantPayout>(
  {
    occupantId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    occupantName: { type: String, required: true },
    listingId: { type: Schema.Types.ObjectId, ref: "Listing", required: true },
    listingTitle: { type: String, required: true },
    applicationId: { type: Schema.Types.ObjectId, ref: "Application", required: true },
    amount: { type: Number, required: true },
    landlordIntroConfirmed: { type: Boolean, default: false },
    handoverSupportConfirmed: { type: Boolean, default: false },
    status: { type: String, enum: ["held", "payable", "paid"], default: "held", index: true },
    appealStatus: { type: String, enum: ["none", "pending", "resolved"], default: "none" },
    appealNote: { type: String },
    appealedAt: { type: Date },
    adminOverrideReason: { type: String },
    adminOverrideBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);
export const OccupantPayoutModel = model<IOccupantPayout>("OccupantPayout", occupantPayoutSchema);

// A user reporting another user (poster or applicant) for bad conduct — separate from
// ListingReport above, which is about a listing's content, not a person's behaviour.
export interface IUserReport {
  _id: Types.ObjectId;
  reportedById: Types.ObjectId;
  reportedUserId: Types.ObjectId;
  reason: string;
  status: "open" | "reviewed";
  // Batch 16: who handled the report and what was done.
  resolution?: "dismissed" | "listing_taken_down" | "user_suspended" | "user_flagged";
  resolutionNote?: string;
  reviewedBy?: Types.ObjectId;
  reviewedByName?: string;
  reviewedAt?: Date;
  createdAt: Date;
}
const userReportSchema = new Schema<IUserReport>(
  {
    reportedById: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    reportedUserId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    reason: { type: String, required: true },
    status: { type: String, enum: ["open", "reviewed"], default: "open", index: true },
    resolution: { type: String, enum: ["dismissed", "listing_taken_down", "user_suspended", "user_flagged"] },
    resolutionNote: String,
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User" },
    reviewedByName: String,
    reviewedAt: Date,
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
export const UserReportModel = model<IUserReport>("UserReport", userReportSchema);

// One-directional block: blockerId doesn't want to see or be seen by blockedId.
// Filtering treats it as mutual (see routes/users.ts / routes/listings.ts) — if either
// side blocked the other, listings and applications between them are hidden either way.
export interface IBlockedUser {
  _id: Types.ObjectId;
  blockerId: Types.ObjectId;
  blockedId: Types.ObjectId;
  createdAt: Date;
}
const blockedUserSchema = new Schema<IBlockedUser>(
  {
    blockerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    blockedId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
blockedUserSchema.index({ blockerId: 1, blockedId: 1 }, { unique: true });
export const BlockedUserModel = model<IBlockedUser>("BlockedUser", blockedUserSchema);
