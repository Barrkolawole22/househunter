import type { Types } from "mongoose";
import { WatchlistModel, NotificationPrefsModel } from "../models/Watchlist.js";
import { ApplicationModel } from "../models/Application.js";
import { ListingModel, type IListing } from "../models/Listing.js";
import { UserModel } from "../models/User.js";
import { notify } from "./notificationService.js";
import { sendEmail, watchlistUpdateEmail } from "./email.js";
import { env } from "../config/env.js";

/**
 * Alerts for people watching a listing. What each watcher gets follows the two
 * switches on the watchlist page:
 *  - "Email me updates": price changes and the listing being taken.
 *  - "Web push": the same alerts as a push, plus a reminder 2 days before the
 *    occupant's move-out date and on the day itself.
 * The in-app bell always gets the alert, whatever the switches say.
 *
 * Nothing here throws: an alert problem must never fail the request or job that
 * caused it (approving, leasing, editing a price).
 */

type ListingLike = Pick<IListing, "_id" | "title" | "areaTag" | "occupantId">;

async function prefsFor(userIds: Types.ObjectId[]) {
  const rows = await NotificationPrefsModel.find({ _id: { $in: userIds } }).lean();
  const byId = new Map(rows.map((r) => [r._id.toString(), r]));
  // No saved row means the defaults: both on.
  return (id: Types.ObjectId) => ({
    email: byId.get(id.toString())?.email ?? true,
    push: byId.get(id.toString())?.push ?? true,
  });
}

/**
 * Watchers to alert about a listing change: everyone watching it except the poster,
 * and except anyone with an application on it (they get their own application
 * notifications already, so this would be a duplicate).
 */
async function watchersToAlert(listing: ListingLike): Promise<Types.ObjectId[]> {
  const [entries, applicants] = await Promise.all([
    WatchlistModel.find({ listingId: listing._id }, { userId: 1 }).lean(),
    ApplicationModel.distinct("renterId", { listingId: listing._id }),
  ]);
  const skip = new Set([listing.occupantId.toString(), ...applicants.map((a: any) => a.toString())]);
  return entries.map((e) => e.userId).filter((id) => !skip.has(id.toString()));
}

async function alertWatchers(
  listing: ListingLike,
  alert: {
    type: "watchlist_price_change" | "watchlist_unavailable";
    title: string;
    message: string;
    emailHeadline: string;
    stillAvailable: boolean;
    skip?: string[];
  }
): Promise<number> {
  try {
    const watcherIds = (await watchersToAlert(listing)).filter((id) => !alert.skip?.includes(id.toString()));
    if (watcherIds.length === 0) return 0;
    const prefs = await prefsFor(watcherIds);
    const users = await UserModel.find(
      { _id: { $in: watcherIds }, deletedAt: { $exists: false }, suspended: { $ne: true } },
      { name: 1, email: 1 }
    ).lean();

    let sent = 0;
    for (const user of users) {
      const p = prefs(user._id);
      await notify({
        userId: user._id,
        type: alert.type,
        title: alert.title,
        message: alert.message,
        listingId: listing._id,
        push: p.push,
      });
      if (p.email && user.email) {
        const mail = watchlistUpdateEmail({
          name: user.name,
          listingTitle: listing.title,
          areaTag: listing.areaTag,
          headline: alert.emailHeadline,
          listingUrl: `${env.frontendUrl}/listings/${listing._id.toString()}`,
          watchlistUrl: `${env.frontendUrl}/watchlist`,
          showButton: alert.stillAvailable,
        });
        await sendEmail({ to: user.email, subject: mail.subject, html: mail.html }).catch((err) =>
          console.error("[watchlist] email failed", err)
        );
      }
      sent++;
    }
    return sent;
  } catch (err) {
    console.error("[watchlist] alerting failed", err);
    return 0;
  }
}

const naira = (n: number) => `₦${n.toLocaleString("en-NG")}`;

/** Call after a live listing's rent changes. Does nothing when the price didn't move. */
export function alertWatchlistPriceChange(listing: ListingLike, oldPrice: number, newPrice: number, skip: string[] = []) {
  if (oldPrice === newPrice) return Promise.resolve(0);
  const dropped = newPrice < oldPrice;
  const what = dropped ? `dropped to ${naira(newPrice)}` : `went up to ${naira(newPrice)}`;
  return alertWatchers(listing, {
    type: "watchlist_price_change",
    title: dropped ? "Price drop on your watchlist" : "Price change on your watchlist",
    message: `${listing.title}: rent ${what} a year (was ${naira(oldPrice)}).`,
    emailHeadline: `The rent ${what} a year (was ${naira(oldPrice)}).`,
    stillAvailable: true,
    skip,
  });
}

/** Call when a listing stops being available: leased, or taken down by staff. */
export function alertWatchlistUnavailable(listing: ListingLike, reason: "leased" | "removed") {
  const what = reason === "leased" ? "has been taken by another renter" : "is no longer listed";
  return alertWatchers(listing, {
    type: "watchlist_unavailable",
    title: "A listing you watched is gone",
    message: `${listing.title} ${what}.`,
    emailHeadline: `This listing ${what}. It's been left on your watchlist so you can find similar places.`,
    stillAvailable: false,
  });
}

/**
 * Daily job: a push (if the watcher allows push) plus a bell notification 2 days
 * before a live listing's move-out date, and on the day. Each reminder goes once per
 * watchlist entry, tracked in alertsSent. The window is a whole day wide, so a missed
 * run is caught by the next one.
 */
export async function runWatchlistMoveOutReminders(now = new Date()): Promise<number> {
  const startOfDay = (d: Date) => {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    return x;
  };
  const today = startOfDay(now);
  const day = 24 * 3600_000;
  const windows = [
    { key: "moveout_2d", from: new Date(today.getTime() + 2 * day), to: new Date(today.getTime() + 3 * day), when: "in 2 days" },
    { key: "moveout_0d", from: today, to: new Date(today.getTime() + day), when: "today" },
  ];

  let sent = 0;
  for (const w of windows) {
    const listings = await ListingModel.find(
      { status: "live", moveOutDate: { $gte: w.from, $lt: w.to } },
      { title: 1, areaTag: 1, occupantId: 1 }
    ).lean();
    for (const listing of listings) {
      const entries = await WatchlistModel.find(
        { listingId: listing._id, alertsSent: { $ne: w.key }, userId: { $ne: listing.occupantId } },
        { userId: 1 }
      ).lean();
      if (entries.length === 0) continue;
      const prefs = await prefsFor(entries.map((e) => e.userId));
      for (const entry of entries) {
        try {
          await notify({
            userId: entry.userId,
            type: "watchlist_moveout_reminder",
            title: w.key === "moveout_0d" ? "Move-out day for a listing you watch" : "Move-out in 2 days",
            message: `The current occupant of ${listing.title} moves out ${w.when}. If you're interested, book a viewing soon.`,
            listingId: listing._id,
            push: prefs(entry.userId).push,
          });
          await WatchlistModel.updateOne({ _id: entry._id }, { $addToSet: { alertsSent: w.key } });
          sent++;
        } catch (err) {
          console.error("[watchlist] reminder failed", err);
        }
      }
    }
  }
  return sent;
}
