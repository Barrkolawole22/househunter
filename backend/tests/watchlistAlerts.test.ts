import { describe, it, expect, vi, beforeEach } from "vitest";
import { Types } from "mongoose";

// The service talks to Mongo through these models; stand them in with plain arrays so
// the rules (who gets alerted, through which channel) can be checked without a DB.
const db = {
  watchlist: [] as { _id: Types.ObjectId; userId: Types.ObjectId; listingId: Types.ObjectId; alertsSent?: string[] }[],
  prefs: [] as { _id: Types.ObjectId; email: boolean; push: boolean }[],
  applicants: [] as Types.ObjectId[],
  users: [] as { _id: Types.ObjectId; name: string; email: string }[],
  listings: [] as any[],
};
const lean = <T>(v: T) => ({ lean: async () => v });

vi.mock("../src/models/Watchlist.js", () => ({
  WatchlistModel: {
    find: (q: any) =>
      lean(
        db.watchlist.filter(
          (e) =>
            e.listingId.equals(q.listingId) &&
            (!q.alertsSent || !(e.alertsSent ?? []).includes(q.alertsSent.$ne)) &&
            (!q.userId || !e.userId.equals(q.userId.$ne))
        )
      ),
    updateOne: async (q: any, u: any) => {
      const e = db.watchlist.find((x) => x._id.equals(q._id))!;
      e.alertsSent = [...new Set([...(e.alertsSent ?? []), u.$addToSet.alertsSent])];
    },
  },
  NotificationPrefsModel: { find: () => lean(db.prefs) },
}));
vi.mock("../src/models/Application.js", () => ({
  ApplicationModel: { distinct: async () => db.applicants },
}));
vi.mock("../src/models/User.js", () => ({
  UserModel: { find: (q: any) => lean(db.users.filter((u) => q._id.$in.some((id: any) => id.equals(u._id)))) },
}));
vi.mock("../src/models/Listing.js", () => ({ ListingModel: { find: () => lean(db.listings) } }));
const notify = vi.fn(async (_p: any) => undefined);
vi.mock("../src/services/notificationService.js", () => ({ notify: (p: any) => notify(p) }));
const sendEmail = vi.fn(async (_p: any) => undefined);
vi.mock("../src/services/email.js", () => ({
  sendEmail: (p: any) => sendEmail(p),
  watchlistUpdateEmail: (p: any) => ({ subject: p.headline, html: "" }),
}));

const { alertWatchlistPriceChange, alertWatchlistUnavailable, runWatchlistMoveOutReminders } = await import(
  "../src/services/watchlistAlertService.js"
);

const id = () => new Types.ObjectId();
const poster = id();
const listing = { _id: id(), title: "2 bedroom flat", areaTag: "Yaba", occupantId: poster };
const alice = id(); // defaults (no saved prefs)
const bola = id(); // email off, push off
const chidi = id(); // has an application on the listing

beforeEach(() => {
  notify.mockClear();
  sendEmail.mockClear();
  db.watchlist = [alice, bola, chidi, poster].map((userId) => ({ _id: id(), userId, listingId: listing._id }));
  db.prefs = [{ _id: bola, email: false, push: false }];
  db.applicants = [chidi];
  db.users = [alice, bola, chidi, poster].map((u, i) => ({ _id: u, name: `U${i}`, email: `u${i}@x.ng` }));
  db.listings = [];
});

describe("watchlist alerts", () => {
  it("skips the poster and anyone who applied, and follows each watcher's switches", async () => {
    const sent = await alertWatchlistPriceChange(listing as any, 1_800_000, 1_500_000);
    expect(sent).toBe(2);
    const to = notify.mock.calls.map((c) => c[0].userId.toString());
    expect(to).toEqual([alice.toString(), bola.toString()]);
    expect(notify.mock.calls[0][0].push).toBe(true); // alice: defaults
    expect(notify.mock.calls[1][0].push).toBe(false); // bola: push off
    expect(sendEmail).toHaveBeenCalledTimes(1); // bola has email off
    expect(notify.mock.calls[0][0].title).toMatch(/drop/i);
  });

  it("does nothing when the price didn't change", async () => {
    expect(await alertWatchlistPriceChange(listing as any, 1_000_000, 1_000_000)).toBe(0);
    expect(notify).not.toHaveBeenCalled();
  });

  it("tells watchers when a listing is leased", async () => {
    await alertWatchlistUnavailable(listing as any, "leased");
    expect(notify.mock.calls[0][0].type).toBe("watchlist_unavailable");
    expect(notify.mock.calls[0][0].message).toMatch(/taken/);
  });

  it("sends each move-out reminder once, never to the poster", async () => {
    db.listings = [listing];
    const first = await runWatchlistMoveOutReminders(new Date());
    // The mocked Listing.find returns the listing for both windows (2 days, today).
    expect(first).toBe(6); // alice, bola, chidi x 2 windows; poster excluded
    expect(notify.mock.calls.every((c) => !c[0].userId.equals(poster))).toBe(true);
    notify.mockClear();
    expect(await runWatchlistMoveOutReminders(new Date())).toBe(0);
  });
});
