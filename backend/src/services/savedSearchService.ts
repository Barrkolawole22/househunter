import type { IListing } from "../models/Listing.js";
import { SavedSearchModel } from "../models/SavedSearch.js";
import { UserModel } from "../models/User.js";
import { listingMatches } from "../utils/listingMatch.js";
import { isBlockedEitherWay } from "../routes/users.js";
import { notify } from "./notificationService.js";
import { sendEmail, savedSearchMatchEmail } from "./email.js";
import { env } from "../config/env.js";

/**
 * Called when a listing goes live (routes/admin/listings.ts approve). Finds every
 * saved search with alerts on that this listing satisfies and alerts each owner once,
 * however many of their searches matched: in-app (which also sends push, see
 * notificationService.notify) and by email.
 *
 * Never throws: an alerting problem must not undo or fail the approval itself.
 */
export async function alertSavedSearchMatches(listing: IListing): Promise<number> {
  try {
    const searches = await SavedSearchModel.find({ alertsEnabled: true });
    const matchedByUser = new Map<string, string>(); // userId -> first matching search name
    for (const s of searches) {
      const ownerId = s.userId.toString();
      if (ownerId === listing.occupantId.toString()) continue; // no alerts about your own listing
      if (matchedByUser.has(ownerId)) continue;
      if (listingMatches(listing, s.filters ?? {})) matchedByUser.set(ownerId, s.name);
    }

    let sent = 0;
    for (const [userId, searchName] of matchedByUser) {
      if (await isBlockedEitherWay(userId, listing.occupantId.toString())) continue;
      const user = await UserModel.findById(userId, { name: 1, email: 1, deletedAt: 1, suspended: 1 });
      if (!user || user.deletedAt || user.suspended) continue;

      await notify({
        userId,
        type: "saved_search_match",
        title: `New match for "${searchName}"`,
        message: `${listing.title} in ${listing.areaTag}`,
        listingId: listing._id,
      });
      const mail = savedSearchMatchEmail({
        name: user.name,
        searchName,
        listingTitle: listing.title,
        areaTag: listing.areaTag,
        price: listing.price,
        listingUrl: `${env.frontendUrl}/listings/${listing._id.toString()}`,
        manageUrl: `${env.frontendUrl}/saved-searches`,
      });
      await sendEmail({ to: user.email, subject: mail.subject, html: mail.html });
      sent++;
    }
    if (sent > 0) {
      await SavedSearchModel.updateMany(
        { userId: { $in: [...matchedByUser.keys()] }, alertsEnabled: true },
        { $set: { lastMatchedAt: new Date() } }
      );
    }
    return sent;
  } catch (err) {
    console.error("[saved-search] alerting failed", err);
    return 0;
  }
}
