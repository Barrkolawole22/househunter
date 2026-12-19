import { Schema, model, Types } from "mongoose";

/**
 * Post-inspection checklist, one document per party per application.
 *  - poster: did the applicant show up, any complaint, applicant's decision as the
 *    poster saw it, any reservations about the applicant's manner.
 *  - applicant: did they show up, was the address as pinned on the map (with reason +
 *    evidence if not, so the deposit isn't forfeited), any reservations.
 * This never moves money by itself — deposit outcomes still go through
 * confirmInspectionOutcome / disputes.
 */
export type FeedbackParty = "poster" | "applicant";

export interface IInspectionFeedback {
  _id: Types.ObjectId;
  applicationId: Types.ObjectId;
  listingId: Types.ObjectId;
  userId: Types.ObjectId;
  party: FeedbackParty;
  showedUp: boolean;
  // poster-only
  hasComplaint?: boolean;
  complaint?: string;
  applicantDecision?: "taking_it" | "undecided" | "not_taking_it";
  // applicant-only
  addressCorrect?: boolean;
  mismatchReason?: string;
  evidenceUrls: string[];
  // both
  hasReservations: boolean;
  reservations?: string;
  // 1-5, optional. Always about the OTHER party: an applicant's rating is about the
  // poster/listing; a poster's rating is about the applicant's conduct. ratedUserId
  // makes "this user's average rating" a single indexed query with no joins — see
  // GET /api/users/:id/rating in routes/users.ts.
  rating?: number;
  ratedUserId: Types.ObjectId;
  createdAt: Date;
}

const inspectionFeedbackSchema = new Schema<IInspectionFeedback>(
  {
    applicationId: { type: Schema.Types.ObjectId, ref: "Application", required: true },
    listingId: { type: Schema.Types.ObjectId, ref: "Listing", required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    party: { type: String, enum: ["poster", "applicant"], required: true },
    showedUp: { type: Boolean, required: true },
    hasComplaint: Boolean,
    complaint: String,
    applicantDecision: { type: String, enum: ["taking_it", "undecided", "not_taking_it"] },
    addressCorrect: Boolean,
    mismatchReason: String,
    evidenceUrls: { type: [String], default: [] },
    hasReservations: { type: Boolean, default: false },
    reservations: String,
    rating: { type: Number, min: 1, max: 5 },
    ratedUserId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
inspectionFeedbackSchema.index({ applicationId: 1, party: 1 }, { unique: true });

export const InspectionFeedbackModel = model<IInspectionFeedback>("InspectionFeedback", inspectionFeedbackSchema);
