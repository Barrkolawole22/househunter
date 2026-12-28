import { Schema, model, Types } from "mongoose";
import type { MediaMeta } from "../utils/liveMedia.js";
import { BEDROOM_TYPES, type BedroomType } from "../utils/listingTaxonomy.js";

export type ListingStatus =
  | "draft" // occupant is still filling in the post flow — never returned to the frontend
  | "pending_review"
  | "flagged"
  | "live"
  | "rejected"
  | "leased"
  | "suspended";

export interface IInspectionSlot {
  _id: Types.ObjectId;
  label: string;
  datetime?: Date;
  status: "open" | "booked";
  renterId?: Types.ObjectId;
  reminder24hSent?: boolean;
  reminder12hSent?: boolean;
  followupNotified?: boolean;
  feedbackSent?: boolean;
}

export interface ICallLogEntry {
  _id: Types.ObjectId;
  note: string;
  outcome: "no_answer" | "confirmed" | "denied" | "callback_requested" | "other";
  loggedBy: Types.ObjectId;
  loggedAt: Date;
}

export interface IListing {
  _id: Types.ObjectId;
  occupantId: Types.ObjectId;
  title: string;
  description: string;
  location: string;
  areaTag: string;
  state?: string; // Nigeria state, used for search filtering
  editCount?: number; // saved edits used, see utils/editLimit.ts
  addressFromPin?: boolean; // title, address and state were generated from the live pin
  bedrooms: BedroomType;
  price: number;
  agencyFee?: number; // B1: informational only ("for comparison") — never used in fee math
  serviceFeePercent: number; // % of price used at creation time, so it survives config changes later
  serviceFee: number;
  viewingDeposit: number;
  balancePayment: number;
  splitType: "percentage" | "fixed";
  splitValue: number;
  savings?: number; // agencyFee - serviceFee, only meaningful if agencyFee was provided
  status: ListingStatus;
  moveOutDate: Date;
  availableFromLabel: string;
  tags: string[];
  occupied: boolean;
  poster: { name: string; ninVerified: boolean; movingOutLabel: string };
  gps?: { lat: number; lng: number; accuracyMeters: number; capturedAt?: Date }; // capturedAt = taken live
  video?: { streamId: string; url: string; durationLabel: string }; // optional for now, see photoUrls
  photoUrls: string[]; // primary listing media until video is re-enabled in the flow
  uploadedVideo?: { streamId: string; url: string; durationLabel: string }; // from the gallery
  mediaMeta: MediaMeta[]; // live/uploaded record per photo and video; staff only
  tenancyAgreement?: { url: string; nameMatch: boolean };
  landlordConfirmed: boolean;
  landlordCallLog: ICallLogEntry[];
  onboardingConsent: string[];
  commitmentFeePaid: boolean;
  inspectionSlots: IInspectionSlot[];
  winningApplicationId?: Types.ObjectId;
  lifecycle: {
    checkInDueAt?: Date;
    reconfirmed: boolean;
    flaggedForReview: boolean;
  };
  rejectionReason?: string;
  // Set when staff take a listing down (reports, unavailable, lifecycle). Batch 16.
  takedownReason?: string;
  takenDownAt?: Date;
  takenDownBy?: Types.ObjectId;
  inspectionUnavailableCount?: number; // times the poster reported being unavailable for a booked slot
  // Last time we reminded the poster that every inspection slot on this listing is
  // either booked or in the past — cleared once they add a new open/future slot (see
  // routes/post.ts). Lets the reminder job (jobs/scheduledJobs.ts) re-notify weekly
  // instead of every run, without needing a separate notification log to query.
  slotsExpiredNotifiedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const inspectionSlotSchema = new Schema<IInspectionSlot>({
  label: { type: String, required: true },
  datetime: { type: Date },
  status: { type: String, enum: ["open", "booked"], default: "open" },
  renterId: { type: Schema.Types.ObjectId, ref: "User" },
  reminder24hSent: { type: Boolean, default: false },
  reminder12hSent: { type: Boolean, default: false },
  followupNotified: { type: Boolean, default: false },
  feedbackSent: { type: Boolean, default: false },
});

const callLogSchema = new Schema<ICallLogEntry>({
  note: { type: String, required: true },
  outcome: {
    type: String,
    enum: ["no_answer", "confirmed", "denied", "callback_requested", "other"],
    required: true,
  },
  loggedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  loggedAt: { type: Date, default: () => new Date() },
});

export const mediaMetaSchema = new Schema<MediaMeta>(
  {
    key: { type: String, required: true },
    kind: { type: String, enum: ["photo", "video"], required: true },
    source: { type: String, enum: ["live", "uploaded"], required: true },
    lat: Number,
    lng: Number,
    accuracyMeters: Number,
    capturedAt: Date,
    addedAt: { type: Date, default: () => new Date() },
  },
  { _id: false }
);

const listingSchema = new Schema<IListing>(
  {
    occupantId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    title: { type: String, required: true },
    description: { type: String, default: "" },
    location: { type: String, required: true },
    areaTag: { type: String, required: true, index: true },
    state: { type: String, index: true },
    addressFromPin: { type: Boolean, default: false },
    editCount: { type: Number, default: 0 },
    bedrooms: { type: String, enum: BEDROOM_TYPES, required: true, index: true },
    price: { type: Number, required: true },
    agencyFee: { type: Number },
    serviceFeePercent: { type: Number, required: true },
    serviceFee: { type: Number, required: true },
    viewingDeposit: { type: Number, required: true },
    balancePayment: { type: Number, required: true },
    splitType: { type: String, enum: ["percentage", "fixed"], default: "percentage" },
    splitValue: { type: Number, default: 60 },
    savings: { type: Number },
    status: {
      type: String,
      enum: ["draft", "pending_review", "flagged", "live", "rejected", "leased", "suspended"],
      default: "draft",
      index: true,
    },
    moveOutDate: { type: Date, required: true, index: true },
    availableFromLabel: { type: String, required: true },
    tags: { type: [String], default: [] },
    occupied: { type: Boolean, default: true },
    poster: {
      name: { type: String, required: true },
      ninVerified: { type: Boolean, default: false },
      movingOutLabel: { type: String, required: true },
    },
    gps: {
      lat: Number,
      lng: Number,
      accuracyMeters: Number,
      capturedAt: Date,
    },
    video: {
      streamId: String,
      url: String,
      durationLabel: String,
    },
    uploadedVideo: {
      streamId: String,
      url: String,
      durationLabel: String,
    },
    mediaMeta: { type: [mediaMetaSchema], default: [] },
    photoUrls: { type: [String], default: [] },
    tenancyAgreement: {
      url: String,
      nameMatch: Boolean,
    },
    landlordConfirmed: { type: Boolean, default: false },
    landlordCallLog: { type: [callLogSchema], default: [] },
    onboardingConsent: { type: [String], default: [] },
    commitmentFeePaid: { type: Boolean, default: false },
    inspectionSlots: { type: [inspectionSlotSchema], default: [] },
    winningApplicationId: { type: Schema.Types.ObjectId, ref: "Application" },
    lifecycle: {
      checkInDueAt: Date,
      reconfirmed: { type: Boolean, default: true },
      flaggedForReview: { type: Boolean, default: false },
    },
    rejectionReason: String,
    takedownReason: String,
    takenDownAt: Date,
    takenDownBy: { type: Schema.Types.ObjectId, ref: "User" },
    inspectionUnavailableCount: { type: Number, default: 0 },
    slotsExpiredNotifiedAt: { type: Date },
  },
  { timestamps: true }
);

listingSchema.index({ status: 1, moveOutDate: 1 });
listingSchema.index({ status: 1, areaTag: 1 });
listingSchema.index({ status: 1, state: 1, bedrooms: 1 });
// Sort orders offered by GET /api/listings/search (newest, cheapest, priciest).
listingSchema.index({ status: 1, createdAt: -1 });
listingSchema.index({ status: 1, price: 1 });
listingSchema.index({ "gps.lat": 1, "gps.lng": 1 }); // staff "same coordinates" flag

export const ListingModel = model<IListing>("Listing", listingSchema);

/**
 * Checklist gate for occupant's draft -> pending_review submission: tenancy document
 * uploaded, at least one photo, and a location. NIN verification is deliberately NOT
 * required here — it's an optional post-publish upgrade (see poster.ninVerified /
 * the "Verified" badge) rather than a precondition for publishing at all. Two other
 * deterrents already do that job: the occupant commitment fee paid before submission,
 * and the fact that no payment reaches the occupant until the renter confirms the
 * listing was legitimate (see services/listingService.ts's payout flow).
 */
export function isVerificationComplete(listing: IListing): boolean {
  return Boolean(
    listing.tenancyAgreement?.url && listing.photoUrls?.length > 0 && (listing.gps || listing.location)
  );
}
