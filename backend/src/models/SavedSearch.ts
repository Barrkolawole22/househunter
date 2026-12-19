import { Schema, model, Types } from "mongoose";

/**
 * A renter's saved filter set ("2 bed in Yaba under N1.5M"). When a listing goes live
 * (routes/admin/listings.ts approve), services/savedSearchService.ts checks it against
 * every saved search and alerts the owners it matches, in-app, by email and by push.
 * `filters` uses the same field names as GET /api/listings/search.
 */
export interface ISavedSearch {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  name: string;
  filters: {
    q?: string;
    area?: string;
    state?: string;
    bedrooms?: string;
    minPrice?: number;
    maxPrice?: number;
    verifiedOnly?: "true" | "false";
    hasVideo?: "true" | "false";
  };
  alertsEnabled: boolean;
  lastMatchedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const savedSearchSchema = new Schema<ISavedSearch>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    name: { type: String, required: true, maxlength: 80 },
    filters: {
      q: String,
      area: String,
      state: String,
      bedrooms: String,
      minPrice: Number,
      maxPrice: Number,
      verifiedOnly: String,
      hasVideo: String,
    },
    alertsEnabled: { type: Boolean, default: true },
    lastMatchedAt: Date,
  },
  { timestamps: true }
);

savedSearchSchema.index({ alertsEnabled: 1 });

export const SavedSearchModel = model<ISavedSearch>("SavedSearch", savedSearchSchema);
