import { Schema, model, Types } from "mongoose";

export type NotificationType =
  | "inspection_scheduled" // to poster: a renter booked a slot
  | "inspection_reminder_24h"
  | "inspection_reminder_12h"
  | "inspection_followup_due" // to admin/cs: viewing time has passed, follow up
  | "inspection_confirmed" // to applicant: slot is active and listing is on their watchlist
  | "inspection_unavailable" // poster says they can't make the slot (to applicant + staff)
  | "inspection_feedback_due" // 5h after the slot: complete the post-viewing checklist
  | "listing_submitted" // to admins: a listing is waiting for review
  | "phone_reverify" // to a user: staff asked them to verify their phone again
  | "closure_refund" // to admins: a closed account is owed money
  | "listing_submitted_cs" // to CS: same, opens the call queue
  | "listing_approved"
  | "listing_rejected"
  | "new_message" // in-app chat — see routes/messages.ts. Routed to the chat thread
  // (not the listing page) by the frontend specifically because of this type.
  | "saved_search_match" // a new listing matches one of the user's saved searches
  | "referral_reward" // someone this user invited completed their first lease
  | "watchlist_price_change" // a watched listing's rent changed
  | "watchlist_unavailable" // a watched listing was leased or taken down
  | "watchlist_moveout_reminder" // a watched listing's move-out date is 2 days away, or today
  | "listing_removed_refund" // to applicants: staff took the listing down, deposit refunded
  | "report_received" // to admins: someone reported a listing or a user
  | "support_ticket_new" // to staff: a new support ticket (account or contact form)
  | "support_reply" // to the customer: staff replied on their ticket
  | "support_escalated" // to admins: a CS member escalated a ticket
  | "support_customer_reply" // to the assigned staff member: the customer replied
  | "listing_slots_expired"; // poster reminder — see jobs/scheduledJobs.ts. Routed to
  // the availability page, not the listing page, by the frontend.

export interface INotification {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  type: NotificationType;
  title: string;
  message: string;
  listingId?: Types.ObjectId;
  applicationId?: Types.ObjectId;
  read: boolean;
  createdAt: Date;
}

const notificationSchema = new Schema<INotification>({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  type: { type: String, required: true },
  title: { type: String, required: true },
  message: { type: String, required: true },
  listingId: { type: Schema.Types.ObjectId, ref: "Listing" },
  applicationId: { type: Schema.Types.ObjectId, ref: "Application" },
  read: { type: Boolean, default: false },
  createdAt: { type: Date, default: () => new Date() },
});

notificationSchema.index({ userId: 1, read: 1, createdAt: -1 });

export const NotificationModel = model<INotification>("Notification", notificationSchema);
