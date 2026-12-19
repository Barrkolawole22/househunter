import { Schema, model, Types } from "mongoose";

export type ApplicationStatus =
  | "awaiting_inspection"
  | "proceeding"
  | "passed_valid_fault"
  | "passed_no_fault"
  | "lost_queue_refunded"
  | "accepted"
  | "forfeited"
  // Inspection came and went with no response (no "proceed", no dispute filed).
  // Deposit is auto-released to locked_to_reuse so it isn't stuck in limbo — see
  // autoReleaseStaleDeposits in scheduledJobs.ts.
  | "expired_released";

export interface IApplication {
  _id: Types.ObjectId;
  listingId: Types.ObjectId;
  renterId: Types.ObjectId;
  slotId?: Types.ObjectId;
  slotLabel?: string;
  depositAmount: number;
  status: ApplicationStatus;
  applicantNumber: number;
  appliedAt: Date;
  paidAt?: Date;
  balancePaidAt?: Date;
  disposition?: {
    proceed: boolean;
    reason?: string;
    tier: "valid_fault" | "no_fault" | null;
    evidenceUrls: string[];
    decidedAt: Date;
  };
  disputeId?: Types.ObjectId;
  // Debounce for chat-message emails on this application's thread (routes/messages.ts)
  // — keyed by which side last got emailed, so an active back-and-forth doesn't send
  // one email per message. Purely a cooldown timestamp, not read anywhere else.
  posterLastMsgEmailAt?: Date;
  applicantLastMsgEmailAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const applicationSchema = new Schema<IApplication>(
  {
    listingId: { type: Schema.Types.ObjectId, ref: "Listing", required: true, index: true },
    renterId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    slotId: { type: Schema.Types.ObjectId },
    slotLabel: String,
    posterLastMsgEmailAt: { type: Date },
    applicantLastMsgEmailAt: { type: Date },
    depositAmount: { type: Number, required: true },
    status: {
      type: String,
      enum: [
        "awaiting_inspection",
        "proceeding",
        "passed_valid_fault",
        "passed_no_fault",
        "lost_queue_refunded",
        "accepted",
        "forfeited",
      ],
      default: "awaiting_inspection",
      index: true,
    },
    applicantNumber: { type: Number, required: true },
    appliedAt: { type: Date, default: () => new Date() },
    paidAt: Date,
    balancePaidAt: Date,
    disposition: {
      proceed: Boolean,
      reason: String,
      tier: { type: String, enum: ["valid_fault", "no_fault", null], default: null },
      evidenceUrls: { type: [String], default: [] },
      decidedAt: Date,
    },
    disputeId: { type: Schema.Types.ObjectId, ref: "Dispute" },
  },
  { timestamps: true }
);

applicationSchema.index({ listingId: 1, renterId: 1 });

export const ApplicationModel = model<IApplication>("Application", applicationSchema);

export const VALID_TIER1_REASONS = [
  "Bedroom count didn't match the video",
  "No functioning water source",
  "Rent demanded differs from listing",
  "Structural damage not shown in video",
  "Landlord wasn't available to confirm",
  "Location doesn't match the map pin",
];

export const NO_FAULT_REASONS = [
  "Just not what I'm looking for",
  "Already found another house",
  "Other",
];
