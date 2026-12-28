import { ListingModel } from "../models/Listing.js";
import { ApplicationModel } from "../models/Application.js";
import { computeFees } from "./listingService.js";
import { reverseGeocode } from "./googleMaps.js";
import { listingTitle } from "../utils/listingTitle.js";
import { env } from "../config/env.js";

/**
 * Brings older listings in line at startup. Safe to run repeatedly.
 * - Fee: recalculated, except while renters have open applications (they agreed to
 *   the figure shown when they applied).
 * - Title and address: rebuilt from the pin where there is one.
 */
export async function repairListings(): Promise<void> {
  const stale = await ListingModel.find({
    status: { $ne: "leased" },
    $or: [{ serviceFeePercent: { $ne: env.serviceFeePercentOfRent } }, { addressFromPin: { $ne: true } }],
  });
  for (const listing of stale) {
    if (listing.serviceFeePercent !== env.serviceFeePercentOfRent) {
      const open = await ApplicationModel.exists({
        listingId: listing._id,
        status: { $in: ["awaiting_inspection", "proceeding"] },
      });
      if (!open) {
        const fees = computeFees({ price: listing.price });
        listing.serviceFeePercent = env.serviceFeePercentOfRent;
        listing.serviceFee = fees.serviceFee;
        listing.viewingDeposit = fees.viewingDeposit;
        listing.balancePayment = fees.balancePayment;
        listing.savings = listing.agencyFee !== undefined ? listing.agencyFee - fees.serviceFee : undefined;
      }
    }
    if (!listing.addressFromPin && listing.gps?.lat != null && listing.gps?.lng != null) {
      const place = await reverseGeocode(listing.gps.lat, listing.gps.lng);
      if (place) {
        listing.location = place.formattedAddress;
        listing.areaTag = place.areaTag;
        listing.state = place.state;
        listing.title = listingTitle(listing.bedrooms, place.areaTag);
        listing.addressFromPin = true;
      }
      await new Promise((r) => setTimeout(r, 1100)); // OpenStreetMap allows 1 request a second
    }
    if (listing.isModified()) await listing.save({ validateModifiedOnly: true });
  }
}
