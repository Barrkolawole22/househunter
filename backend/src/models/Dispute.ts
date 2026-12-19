import { Schema, model, Types } from "mongoose";

export type DisputeStatus = "open" | "approved" | "denied" | "more_evidence_requested";

export interface IDispute {
  _id: Types.ObjectId;
  claimNumber: string;
  applicationId: Types.ObjectId;
  listingId: Types.ObjectId;
  listingTitle: string;
  renterId: Types.ObjectId;
  renterName: string;
  reason: string;
  evidenceUrls: string[];
  depositAmount: number;
  status: DisputeStatus;
  submittedAt: Date;
  slaDeadline: Date;
  decidedBy?: Types.ObjectId;
  decidedAt?: Date;
  decisionNote?: string;
  // Set once staff have been alerted that this claim passed its review target. The
  // deposit stays held either way — this only stops the alert repeating every hour.
  overdueNotifiedAt?: Date;
  auditLog: { action: string; by?: Types.ObjectId; at: Date; note?: string }[];
  createdAt: Date;
  updatedAt: Date;
}

const disputeSchema = new Schema<IDispute>(
  {
    claimNumber: { type: String, required: true, unique: true },
    applicationId: { type: Schema.Types.ObjectId, ref: "Application", required: true },
    listingId: { type: Schema.Types.ObjectId, ref: "Listing", required: true },
    listingTitle: { type: String, required: true },
    renterId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    renterName: { type: String, required: true },
    reason: { type: String, required: true },
    evidenceUrls: { type: [String], default: [] },
    depositAmount: { type: Number, required: true },
    status: {
      type: String,
      enum: ["open", "approved", "denied", "more_evidence_requested"],
      default: "open",
      index: true,
    },
    submittedAt: { type: Date, default: () => new Date() },
    slaDeadline: { type: Date, required: true },
    decidedBy: { type: Schema.Types.ObjectId, ref: "User" },
    decidedAt: Date,
    decisionNote: String,
    overdueNotifiedAt: Date,
    auditLog: {
      type: [
        {
          action: String,
          by: { type: Schema.Types.ObjectId, ref: "User" },
          at: { type: Date, default: () => new Date() },
          note: String,
        },
      ],
      default: [],
    },
  },
  { timestamps: true }
);

export const DisputeModel = model<IDispute>("Dispute", disputeSchema);
