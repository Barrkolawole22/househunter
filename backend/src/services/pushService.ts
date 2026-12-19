import * as webpush from "web-push";
import type { Types } from "mongoose";
import { env } from "../config/env.js";
import { PushSubscriptionModel } from "../models/PushSubscription.js";

/**
 * Browser push notifications (Web Push + VAPID). Off unless VAPID_PUBLIC_KEY and
 * VAPID_PRIVATE_KEY are set; when off, every function here is a no-op and the app
 * behaves exactly as before (in-app bell + email).
 *
 * Called from services/notificationService.ts notify(), which every notification in
 * the codebase already goes through, so nothing else needed changing to get push.
 */
let configured = false;

export function pushEnabled(): boolean {
  if (!env.vapidPublicKey || !env.vapidPrivateKey) return false;
  if (!configured) {
    webpush.setVapidDetails(env.vapidSubject, env.vapidPublicKey, env.vapidPrivateKey);
    configured = true;
  }
  return true;
}

export interface PushPayload {
  title: string;
  body: string;
  url: string; // path inside the app to open when the notification is tapped
  tag?: string; // same tag replaces an earlier notification instead of stacking
}

export async function sendPushToUser(userId: Types.ObjectId | string, payload: PushPayload) {
  if (!pushEnabled()) return;
  const subs = await PushSubscriptionModel.find({ userId });
  if (subs.length === 0) return;
  const body = JSON.stringify({
    title: payload.title,
    // Lock screens are visible to anyone holding the phone: keep previews short.
    body: payload.body.length > 140 ? `${payload.body.slice(0, 137)}...` : payload.body,
    url: payload.url,
    tag: payload.tag,
  });
  await Promise.all(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, body, { TTL: 60 * 60 * 24 });
      } catch (err: any) {
        // 404/410: the browser revoked permission or the subscription expired.
        if (err?.statusCode === 404 || err?.statusCode === 410) {
          await PushSubscriptionModel.deleteOne({ _id: sub._id });
        } else {
          console.error("[push] send failed", err?.statusCode ?? err);
        }
      }
    })
  );
}
