import type { IListing } from "../models/Listing.js";
import { ApplicationModel } from "../models/Application.js";
import { notify } from "./notificationService.js";

const naira = (n: number) => `₦${n.toLocaleString("en-NG")}`;

/** Tells renters with open applications about a new rent. Returns who was told. */
export async function notifyApplicantsOfRent(listing: IListing): Promise<string[]> {
  const applications = await ApplicationModel.find({
    listingId: listing._id,
    status: { $in: ["awaiting_inspection", "proceeding"] },
  });
  const told: string[] = [];
  for (const application of applications) {
    const topUp = application.balancePaidAt
      ? "You have already paid your balance."
      : listing.balancePayment > 0
        ? `If you take it, you pay ${naira(listing.balancePayment)} on top of your deposit.`
        : "Your deposit covers the whole service fee.";
    try {
      await notify({
        userId: application.renterId,
        type: "watchlist_price_change",
        title: "The rent changed",
        message: `${listing.title}: rent is now ${naira(listing.price)} a year. ${topUp}`,
        listingId: listing._id,
        applicationId: application._id,
      });
      told.push(application.renterId.toString());
    } catch (err) {
      console.error("[rent change] notify failed", err);
    }
  }
  return told;
}
