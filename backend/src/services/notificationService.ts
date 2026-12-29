import { NotificationModel, type NotificationType } from "../models/Notification.js";
import { UserModel } from "../models/User.js";
import type { Types } from "mongoose";
import { sendPushToUser } from "./pushService.js";

export async function notify(params: {
  userId: Types.ObjectId | string;
  type: NotificationType;
  title: string;
  message: string;
  listingId?: Types.ObjectId | string;
  applicationId?: Types.ObjectId | string;
  /** Defaults to true. Watchlist alerts pass the user's own push preference. */
  push?: boolean;
}) {
  await NotificationModel.create({
    userId: params.userId,
    type: params.type,
    title: params.title,
    message: params.message,
    listingId: params.listingId,
    applicationId: params.applicationId,
  });
  // Push is a best-effort extra on top of the in-app notification above, never a
  // reason for the request that caused it to fail or wait.
  if (params.push === false) return;
  void sendPushToUser(params.userId, {
    title: params.title,
    body: params.message,
    url: notificationUrl(params),
    tag: params.applicationId ? `app-${params.applicationId}` : undefined,
  }).catch((err) => console.error("[push] notify failed", err));
}

/** Where tapping a push notification should land. Mirrors the in-app bell's routing. */
export function notificationUrl(params: {
  type: NotificationType;
  listingId?: Types.ObjectId | string;
  applicationId?: Types.ObjectId | string;
}): string {
  if (params.type === "listing_submitted") return "/admin/listings";
  if (params.type === "phone_reverify") return "/profile";
  if (params.type === "closure_refund") return "/admin/payments";
  if (params.type === "listing_submitted_cs") return "/cs/listings";
  if (params.type === "report_received") return "/admin/reports";
  if (params.type === "support_ticket_new" || params.type === "support_customer_reply") return "/cs/support";
  if (params.type === "support_escalated") return "/admin/support";
  if (params.type === "support_reply") return "/support";
  if (params.type === "new_message" && params.applicationId) return `/inspection/${params.applicationId}/chat`;
  if (params.type === "listing_slots_expired" && params.listingId) return `/post/availability/${params.listingId}`;
  if (params.listingId) return `/listings/${params.listingId}`;
  return "/notifications";
}

/** Notify every admin and CS account at once — used for scheduled-viewing awareness
 *  and post-viewing follow-up, not for anything that should only reach one person. */
export async function notifyStaff(params: {
  type: NotificationType;
  title: string;
  message: string;
  listingId?: Types.ObjectId | string;
  applicationId?: Types.ObjectId | string;
}) {
  const staff = await UserModel.find({ role: { $in: ["admin", "cs"] } }, { _id: 1 });
  await Promise.all(
    staff.map((s) =>
      notify({
        userId: s._id,
        type: params.type,
        title: params.title,
        message: params.message,
        listingId: params.listingId,
        applicationId: params.applicationId,
      })
    )
  );
}

/** Batch 16: tells every admin a report came in. Best effort; never throws. */
export async function notifyAdminsOfReport(title: string, reason: string) {
  try {
    const admins = await UserModel.find({ role: "admin", deletedAt: { $exists: false } }, { _id: 1 });
    await Promise.all(
      admins.map((a) =>
        notify({ userId: a._id, type: "report_received", title, message: reason.slice(0, 140) })
      )
    );
  } catch (err) {
    console.error("[notifyAdminsOfReport]", err);
  }
}

/** Batch 17: notify every admin (not CS). Best effort; never throws. */
export async function notifyAdmins(params: { type: NotificationType; title: string; message: string }) {
  try {
    const admins = await UserModel.find({ role: "admin", deletedAt: { $exists: false } }, { _id: 1 });
    await Promise.all(admins.map((a) => notify({ userId: a._id, ...params })));
  } catch (err) {
    console.error("[notifyAdmins]", err);
  }
}

/** Batch 17: notify every admin and CS member. Best effort; never throws. */
export async function notifyAllStaff(params: { type: NotificationType; title: string; message: string }) {
  try {
    await notifyStaff(params);
  } catch (err) {
    console.error("[notifyAllStaff]", err);
  }
}
