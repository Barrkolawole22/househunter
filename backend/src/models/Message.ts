import { Schema, model, Types } from "mongoose";

/**
 * In-app chat between a listing's poster and one specific applicant, tied to their
 * Application (so it only exists once contact details have unlocked — see loadContext
 * in routes/inspections.ts, reused by routes/messages.ts). Keeps communication on the
 * platform and gives support a record to review during a dispute.
 */
export interface IMessage {
  _id: Types.ObjectId;
  applicationId: Types.ObjectId;
  listingId: Types.ObjectId;
  senderId: Types.ObjectId;
  recipientId: Types.ObjectId;
  body: string;
  // Set when the message trips the lightweight abuse-keyword filter (see
  // routes/messages.ts) — the message still sends (this isn't a censor), it just
  // alerts staff so a genuinely abusive thread gets human eyes on it.
  flagged: boolean;
  // deliveredAt: the recipient's app has fetched its unread counts/thread list since
  // this was sent (their device has "received" it). readAt: they opened the thread.
  deliveredAt?: Date;
  readAt?: Date;
  createdAt: Date;
}

const messageSchema = new Schema<IMessage>(
  {
    applicationId: { type: Schema.Types.ObjectId, ref: "Application", required: true, index: true },
    listingId: { type: Schema.Types.ObjectId, ref: "Listing", required: true },
    senderId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    recipientId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    body: { type: String, required: true, maxlength: 2000 },
    flagged: { type: Boolean, default: false },
    deliveredAt: Date,
    readAt: Date,
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const MessageModel = model<IMessage>("Message", messageSchema);
