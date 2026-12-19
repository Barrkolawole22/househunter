import { Schema, model, Types } from "mongoose";

export const SUPPORT_CATEGORIES = [
  "listing_review",
  "inspection",
  "payment_wallet",
  "verification",
  "account",
  "technical", // batch 17: something in the app isn't working
  "other",
] as const;
export type SupportCategory = (typeof SUPPORT_CATEGORIES)[number];

export interface ISupportMessage {
  from: "user" | "admin";
  body: string;
  at: Date;
  // Batch 17: which staff member wrote it (shown as their name), and staff-only
  // notes (escalations, hand-over notes) that the customer never sees.
  byId?: Types.ObjectId;
  byName?: string;
  internal?: boolean;
}

export interface ISupportThread {
  _id: Types.ObjectId;
  // Empty for tickets from the public contact form (people not signed in).
  userId?: Types.ObjectId;
  ticketNumber: number;
  name: string;
  category: SupportCategory;
  // Optional — the specific listing this ticket is about (e.g. "my listing is
  // still pending review", "follow-up on an inspection"), so a case is tied to a
  // concrete record instead of just prose. Never required — plenty of tickets
  // (account, payment) aren't about any one listing.
  relatedListingId?: Types.ObjectId;
  messages: ISupportMessage[];
  status: "open" | "closed";
  // ---- Batch 17 ----
  source: "account" | "contact_form";
  guest?: { name: string; email: string; phone?: string };
  // An account whose email matches the guest's, for staff context only.
  matchedUserId?: Types.ObjectId;
  // SHA-256 of the private link token emailed to a guest (never stored in plain).
  guestTokenHash?: string;
  // The staff member handling it. Other CS can read the ticket but not reply.
  assignedTo?: Types.ObjectId;
  assignedToName?: string;
  assignedAt?: Date;
  escalation?: {
    to: "admin" | "technical";
    note: string;
    byId: Types.ObjectId;
    byName: string;
    at: Date;
    status: "open" | "resolved";
    resolvedByName?: string;
    resolvedAt?: Date;
    resolutionNote?: string;
  };
  createdAt: Date;
  updatedAt: Date;
}

const supportThreadSchema = new Schema<ISupportThread>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", index: true },
    ticketNumber: { type: Number, required: true, unique: true, index: true },
    name: { type: String, required: true },
    category: { type: String, enum: SUPPORT_CATEGORIES, required: true, index: true },
    relatedListingId: { type: Schema.Types.ObjectId, ref: "Listing" },
    messages: {
      type: [
        {
          from: { type: String, enum: ["user", "admin"], required: true },
          body: { type: String, required: true },
          at: { type: Date, default: () => new Date() },
          byId: { type: Schema.Types.ObjectId, ref: "User" },
          byName: String,
          internal: Boolean,
        },
      ],
      default: [],
    },
    status: { type: String, enum: ["open", "closed"], default: "open", index: true },
    source: { type: String, enum: ["account", "contact_form"], default: "account", index: true },
    guest: { name: String, email: { type: String, lowercase: true }, phone: String },
    matchedUserId: { type: Schema.Types.ObjectId, ref: "User" },
    guestTokenHash: String,
    assignedTo: { type: Schema.Types.ObjectId, ref: "User", index: true },
    assignedToName: String,
    assignedAt: Date,
    escalation: {
      to: { type: String, enum: ["admin", "technical"] },
      note: String,
      byId: { type: Schema.Types.ObjectId, ref: "User" },
      byName: String,
      at: Date,
      status: { type: String, enum: ["open", "resolved"] },
      resolvedByName: String,
      resolvedAt: Date,
      resolutionNote: String,
    },
  },
  { timestamps: true }
);

export const SupportThreadModel = model<ISupportThread>("SupportThread", supportThreadSchema);
