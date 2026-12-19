import { Schema, model, Types } from "mongoose";

/** Batch 17: marketing emails written and sent by admins. */
export const AUDIENCES = ["everyone", "posters", "applicants", "no_activity", "has_credit", "new_30d", "state"] as const;
export type Audience = (typeof AUDIENCES)[number];

export interface IMarketingCampaign {
  _id: Types.ObjectId;
  name: string; // internal, e.g. "Ibadan launch"
  subject: string;
  preheader?: string;
  heading?: string;
  body: string; // plain text with light formatting, see services/marketing.ts
  ctaLabel?: string;
  ctaUrl?: string;
  audience: Audience;
  state?: string; // for audience "state"
  status: "draft" | "sending" | "paused" | "sent" | "cancelled";
  total: number; // recipients counted when sending started
  sent: number;
  failed: number;
  cursor?: Types.ObjectId; // last user processed, so sending can resume after a restart
  createdBy: Types.ObjectId;
  createdByName: string;
  startedAt?: Date;
  finishedAt?: Date;
  lastError?: string;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<IMarketingCampaign>(
  {
    name: { type: String, required: true },
    subject: { type: String, required: true },
    preheader: String,
    heading: String,
    body: { type: String, required: true },
    ctaLabel: String,
    ctaUrl: String,
    audience: { type: String, enum: AUDIENCES, required: true },
    state: String,
    status: { type: String, enum: ["draft", "sending", "paused", "sent", "cancelled"], default: "draft", index: true },
    total: { type: Number, default: 0 },
    sent: { type: Number, default: 0 },
    failed: { type: Number, default: 0 },
    cursor: { type: Schema.Types.ObjectId },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    createdByName: { type: String, required: true },
    startedAt: Date,
    finishedAt: Date,
    lastError: String,
  },
  { timestamps: true }
);

export const MarketingCampaignModel = model<IMarketingCampaign>("MarketingCampaign", schema);
