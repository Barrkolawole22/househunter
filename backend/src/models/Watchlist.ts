import { Schema, model, Types } from "mongoose";

export interface IWatchlistEntry {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  listingId: Types.ObjectId;
  createdAt: Date;
  // One-off reminders already sent for this entry (e.g. "moveout_2d"), so the daily
  // job never repeats one.
  alertsSent?: string[];
}

const watchlistEntrySchema = new Schema<IWatchlistEntry>(
  { userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    listingId: { type: Schema.Types.ObjectId, ref: "Listing", required: true, index: true },
    alertsSent: { type: [String], default: undefined } },
  { timestamps: { createdAt: true, updatedAt: false } }
);
watchlistEntrySchema.index({ userId: 1, listingId: 1 }, { unique: true });

export const WatchlistModel = model<IWatchlistEntry>("Watchlist", watchlistEntrySchema);

export interface INotificationPrefs {
  _id: Types.ObjectId; // == userId
  email: boolean;
  push: boolean;
}
const notificationPrefsSchema = new Schema<INotificationPrefs>({
  _id: { type: Schema.Types.ObjectId, required: true },
  email: { type: Boolean, default: true },
  push: { type: Boolean, default: true },
});
export const NotificationPrefsModel = model<INotificationPrefs>(
  "NotificationPrefs",
  notificationPrefsSchema
);
