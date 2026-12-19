import { Schema, model, Types } from "mongoose";

/**
 * One browser/device that has allowed push notifications. A user can have several
 * (phone + laptop). Endpoints that the push service reports as gone (404/410) are
 * deleted automatically by services/pushService.ts.
 */
export interface IPushSubscription {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  endpoint: string;
  keys: { p256dh: string; auth: string };
  userAgent?: string;
  createdAt: Date;
}

const pushSubscriptionSchema = new Schema<IPushSubscription>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    endpoint: { type: String, required: true, unique: true },
    keys: { p256dh: { type: String, required: true }, auth: { type: String, required: true } },
    userAgent: String,
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const PushSubscriptionModel = model<IPushSubscription>("PushSubscription", pushSubscriptionSchema);
