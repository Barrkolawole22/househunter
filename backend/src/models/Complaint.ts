import { Schema, model, Types } from "mongoose";

export type ComplaintStatus = "open" | "dismissed" | "flagged";

export interface IComplaint {
  _id: Types.ObjectId;
  type: string;
  filedById: Types.ObjectId;
  filedByName: string;
  againstUserId?: Types.ObjectId;
  listingId?: Types.ObjectId;
  applicationId?: Types.ObjectId;
  slotLabel?: string;
  note: string;
  status: ComplaintStatus;
  createdAt: Date;
  updatedAt: Date;
}

const complaintSchema = new Schema<IComplaint>(
  {
    type: { type: String, required: true },
    filedById: { type: Schema.Types.ObjectId, ref: "User", required: true },
    filedByName: { type: String, required: true },
    againstUserId: { type: Schema.Types.ObjectId, ref: "User" },
    listingId: { type: Schema.Types.ObjectId, ref: "Listing" },
    applicationId: { type: Schema.Types.ObjectId, ref: "Application" },
    slotLabel: String,
    note: { type: String, required: true },
    status: { type: String, enum: ["open", "dismissed", "flagged"], default: "open", index: true },
  },
  { timestamps: true }
);

export const ComplaintModel = model<IComplaint>("Complaint", complaintSchema);
