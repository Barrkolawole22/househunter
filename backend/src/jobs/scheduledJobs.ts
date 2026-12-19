import cron from "node-cron";
import { captureError } from "../services/monitoring.js";

// Job failures used to reach only the console. They now also go to Sentry when
// SENTRY_DSN is set, since nobody is watching the console of a deployed server.
function jobFailed(label: string, err: unknown) {
  console.error(label, err);
  captureError(err, { job: label });
}
import { ListingModel } from "../models/Listing.js";
import { UserModel } from "../models/User.js";
import { escalateOverdueDisputes } from "../services/disputeService.js";
import { sweepUnclaimedLockedFunds, moveToLockedToReuse } from "../services/walletService.js";
import { runDatabaseBackup } from "../services/backupService.js";
import {
  sendEmail,
  posterInspectionReminderEmail,
  applicantInspectionReminderEmail,
  inspectionFeedbackEmail,
  listingSlotsExpiredEmail,
} from "../services/email.js";
import { ApplicationModel } from "../models/Application.js";
import { env } from "../config/env.js";
import { notify, notifyStaff } from "../services/notificationService.js";
import { runWatchlistMoveOutReminders } from "../services/watchlistAlertService.js";
import { sweepAbandonedDrafts } from "../services/uploadCleanup.js";

/**
 * Doc §4: 3 days before move-out, occupants are expected to reconfirm. If the move-out
 * date passes without reconfirmation, flag the listing for the admin Lifecycle Alerts
 * queue instead of auto-suspending.
 */
export async function runLifecycleCheck() {
  const now = new Date();
  const flagged = await ListingModel.updateMany(
    { status: "live", moveOutDate: { $lt: now }, "lifecycle.reconfirmed": false },
    { $set: { "lifecycle.flaggedForReview": true } }
  );
  return flagged.modifiedCount;
}

/**
 * Runs hourly. For every booked inspection slot:
 *  - ~24h and ~12h before the slot time, emails + in-app-notifies both the renter
 *    and the poster (each reminder fires once — tracked via reminder24hSent/
 *    reminder12hSent on the slot itself, since an hourly cron would otherwise
 *    re-send every run inside the matching window).
 *  - 5h after the slot time, emails both sides a link to the post-viewing checklist
 *    (only for slots that ended within the last 48h, so deploying this never blasts
 *    old history) — tracked via feedbackSent.
 *  - once the slot time has passed, notifies every admin/cs account with an
 *    actionable follow-up flag (contact details are already visible to staff via
 *    the admin listing detail view) — tracked via followupNotified so it only
 *    fires once.
 * Windows are 2 hours wide (23-25h, 11-13h) so an hourly cron can't skip a slot
 * that lands between two runs.
 */
export async function runInspectionReminders() {
  const now = Date.now();
  const window = (hours: number) => ({
    from: new Date(now + (hours - 1) * 3600_000),
    to: new Date(now + (hours + 1) * 3600_000),
  });
  const w24 = window(24);
  const w12 = window(12);

  const listings = await ListingModel.find({
    "inspectionSlots.status": "booked",
    $or: [
      { "inspectionSlots.datetime": { $gte: w24.from, $lte: w24.to } },
      { "inspectionSlots.datetime": { $gte: w12.from, $lte: w12.to } },
      { "inspectionSlots.datetime": { $lt: new Date(now) } },
    ],
  });

  for (const listing of listings) {
    let changed = false;
    for (const slot of listing.inspectionSlots) {
      if (slot.status !== "booked" || !slot.datetime || !slot.renterId) continue;
      const t = slot.datetime.getTime();

      const dueFor24h = t >= w24.from.getTime() && t <= w24.to.getTime() && !slot.reminder24hSent;
      const dueFor12h = t >= w12.from.getTime() && t <= w12.to.getTime() && !slot.reminder12hSent;
      const duePastFollowup = t < now && !slot.followupNotified;
      const dueForFeedback =
        now >= t + 5 * 3600_000 && now < t + 48 * 3600_000 && !slot.feedbackSent;
      if (!dueFor24h && !dueFor12h && !duePastFollowup && !dueForFeedback) continue;

      const [occupant, renter] = await Promise.all([
        UserModel.findById(listing.occupantId),
        UserModel.findById(slot.renterId),
      ]);
      if (!occupant || !renter) continue;

      if (dueFor24h || dueFor12h) {
        const hoursUntil = dueFor24h ? "24" : "12";
        const base = env.frontendUrl;
        const supportUrl = `${base}/support/new?listingId=${listing._id.toString()}`;
        const application = await ApplicationModel.findOne({ listingId: listing._id, renterId: slot.renterId });
        const appId = application?._id.toString() ?? "";

        const posterMail = posterInspectionReminderEmail({
          posterName: occupant.name,
          listingTitle: listing.title,
          slotLabel: slot.label,
          hoursUntil,
          unavailableUrl: `${base}/inspection/${appId}/unavailable`,
          availabilityUrl: `${base}/post/availability/${listing._id.toString()}`,
          supportUrl,
        });
        const customerMail = applicantInspectionReminderEmail({
          name: renter.name,
          listingTitle: listing.title,
          slotLabel: slot.label,
          hoursUntil,
          listingUrl: `${base}/listings/${listing._id.toString()}`,
          supportUrl,
        });
        await sendEmail({ to: occupant.email, subject: posterMail.subject, html: posterMail.html });
        await sendEmail({ to: renter.email, subject: customerMail.subject, html: customerMail.html });
        for (const recipient of [renter, occupant]) {
          await notify({
            userId: recipient._id,
            type: hoursUntil === "24" ? "inspection_reminder_24h" : "inspection_reminder_12h",
            title: `Viewing in ${hoursUntil}h`,
            message: `"${listing.title}" — ${slot.label}.`,
            listingId: listing._id,
          });
        }
        if (dueFor24h) slot.reminder24hSent = true;
        if (dueFor12h) slot.reminder12hSent = true;
        changed = true;
      }

      if (dueForFeedback) {
        const application = await ApplicationModel.findOne({ listingId: listing._id, renterId: slot.renterId });
        if (application) {
          const base = env.frontendUrl;
          const feedbackUrl = `${base}/inspection/${application._id.toString()}/feedback`;
          const supportUrl = `${base}/support/new?listingId=${listing._id.toString()}`;
          for (const [recipient, party] of [
            [occupant, "poster"],
            [renter, "applicant"],
          ] as const) {
            const mail = inspectionFeedbackEmail({
              name: recipient.name,
              party,
              listingTitle: listing.title,
              feedbackUrl,
              supportUrl,
            });
            await sendEmail({ to: recipient.email, subject: mail.subject, html: mail.html });
            await notify({
              userId: recipient._id,
              type: "inspection_feedback_due",
              title: "How did the inspection go?",
              message: `Complete a short checklist for "${listing.title}".`,
              listingId: listing._id,
              applicationId: application._id,
            });
          }
        }
        slot.feedbackSent = true;
        changed = true;
      }

      if (duePastFollowup) {
        await notifyStaff({
          type: "inspection_followup_due",
          title: "Viewing time passed — follow up",
          message: `"${listing.title}" — ${renter.name} & ${occupant.name}, ${slot.label}. Call both to confirm it happened.`,
          listingId: listing._id,
        });
        slot.followupNotified = true;
        changed = true;
      }
    }
    if (changed) await listing.save();
  }
}

/**
 * Runs hourly, right after the reminder sweep. If an inspection happened (slot time
 * has passed by at least 6h — an hour past the "5h after" feedback email, so the
 * customer had a chance to respond first) and the customer never picked "proceed" or
 * filed a dispute (status is still "awaiting_inspection"), the held deposit auto-moves
 * to locked_to_reuse (usable on another application) instead of sitting in `held`
 * forever. Anyone who chose proceed or filed a dispute has already left this status,
 * so they're untouched. Bounded to the last 30 days so this never sweeps old history.
 */
/**
 * Weekly: reminds a poster when a LIVE listing has no open, future inspection slot
 * left — either every slot is booked/in the past, or none were ever set. Someone can
 * easily forget to add new dates once the old ones quietly expire with nobody having
 * booked them, and a listing with no bookable slot is invisible to customers in
 * practice (see the "No upcoming inspection dates" message on the listing page).
 * Re-notifies at most once every 7 days per listing via slotsExpiredNotifiedAt, which
 * routes/post.ts clears the moment the poster adds a new open/future slot.
 */
export async function notifyExpiredInspectionSlots() {
  const now = Date.now();
  const cooldownCutoff = new Date(now - 7 * 24 * 3600_000);

  const listings = await ListingModel.find({
    status: "live",
    $or: [{ slotsExpiredNotifiedAt: { $exists: false } }, { slotsExpiredNotifiedAt: { $lt: cooldownCutoff } }],
  });

  let notified = 0;
  for (const listing of listings) {
    const hasOpenFutureSlot = listing.inspectionSlots.some(
      (s) => s.status !== "booked" && s.datetime && s.datetime.getTime() > now
    );
    if (hasOpenFutureSlot) continue;

    const poster = await UserModel.findById(listing.occupantId);
    if (!poster) continue;

    const base = env.frontendUrl;
    const mail = listingSlotsExpiredEmail({
      posterName: poster.name,
      listingTitle: listing.title,
      hasAnySlots: listing.inspectionSlots.length > 0,
      availabilityUrl: `${base}/post/availability/${listing._id.toString()}`,
      supportUrl: `${base}/support/new?listingId=${listing._id.toString()}`,
    });
    await sendEmail({ to: poster.email, subject: mail.subject, html: mail.html });
    await notify({
      userId: poster._id,
      type: "listing_slots_expired",
      title: "Add new inspection dates",
      message: `"${listing.title}" has no open inspection dates — customers can't schedule a viewing until you add some.`,
      listingId: listing._id,
    });

    listing.slotsExpiredNotifiedAt = new Date();
    await listing.save();
    notified++;
  }
  return notified;
}

export async function autoReleaseStaleDeposits() {
  const now = Date.now();
  const cutoffOld = new Date(now - 30 * 24 * 3600_000);
  const cutoffRecent = new Date(now - 6 * 3600_000);

  const applications = await ApplicationModel.find({
    status: "awaiting_inspection",
    slotId: { $exists: true, $ne: null },
    createdAt: { $gte: cutoffOld },
  });

  let released = 0;
  for (const application of applications) {
    const listing = await ListingModel.findById(application.listingId);
    const slot = listing?.inspectionSlots.find((s) => s._id.toString() === application.slotId?.toString());
    if (!slot?.datetime || slot.datetime > cutoffRecent) continue;

    await moveToLockedToReuse(
      application.renterId,
      application.depositAmount,
      application.listingId,
      listing!.title,
      application._id
    );
    application.status = "expired_released";
    await application.save();
    await notify({
      userId: application.renterId,
      type: "inspection_feedback_due",
      title: "Deposit released for reuse",
      message: `No response was recorded after your "${listing!.title}" inspection, so your deposit is now available to reuse on another application.`,
      listingId: application.listingId,
      applicationId: application._id,
    });
    released++;
  }
  return released;
}

export function startScheduledJobs() {
  // Daily at 06:00 — lifecycle reconfirmation sweep.
  cron.schedule("0 6 * * *", () => {
    runLifecycleCheck().catch((err) => jobFailed("[jobs] lifecycle check failed", err));
  });

  // Daily at 06:15 — B4: refund locked_to_reuse balances that have sat unclaimed
  // past env.unclaimedFundsDays.
  cron.schedule("15 6 * * *", () => {
    sweepUnclaimedLockedFunds().catch((err) => jobFailed("[jobs] unclaimed funds sweep failed", err));
  });

  // Daily at 07:00 — remind posters whose listings have no open inspection slot left.
  cron.schedule("0 7 * * *", () => {
    notifyExpiredInspectionSlots().catch((err) => jobFailed("[jobs] expired slots reminder failed", err));
  });

  // Daily at 08:00: watchlist move-out reminders (2 days before, and on the day).
  cron.schedule("0 8 * * *", () => {
    runWatchlistMoveOutReminders().catch((err) => jobFailed("[jobs] watchlist reminders failed", err));
  });

  // Sundays at 04:00: delete listings abandoned in draft for 30+ days, with their files.
  cron.schedule("0 4 * * 0", () => {
    sweepAbandonedDrafts()
      .then((r) => r.listings && console.log(`[jobs] draft sweep: ${r.listings} drafts, ${r.files} files, ${r.videos} videos`))
      .catch((err) => jobFailed("[jobs] draft sweep failed", err));
  });

  // Daily at 03:30 — app-level DB backup (see services/backupService.ts for what
  // this does and doesn't cover).
  cron.schedule("30 3 * * *", () => {
    runDatabaseBackup()
      .then((r) => console.log(`[jobs] backup complete: ${r.collections} collections -> ${r.folder}`))
      .catch((err) => jobFailed("[jobs] database backup failed", err));
  });

  // Hourly — alert staff to Tier 1 claims past the review target (money stays held).
  cron.schedule("0 * * * *", () => {
    escalateOverdueDisputes().catch((err) => jobFailed("[jobs] dispute escalation failed", err));
  });

  // Hourly — inspection 24h/12h reminders and post-viewing staff follow-up.
  cron.schedule("30 * * * *", () => {
    runInspectionReminders().catch((err) => jobFailed("[jobs] inspection reminders failed", err));
    autoReleaseStaleDeposits().catch((err) => jobFailed("[jobs] auto-release deposits failed", err));
  });
}
