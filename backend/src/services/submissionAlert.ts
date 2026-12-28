import { env } from "../config/env.js";
import { UserModel } from "../models/User.js";
import { notify } from "./notificationService.js";
import { sendEmail, listingAwaitingReviewEmail } from "./email.js";

/** Tells every admin a listing is waiting for review: in-app, push and email. Never throws. */
export async function notifyAdminsOfSubmission(params: { listingId: any; listingTitle: string; posterName: string }) {
  try {
    const admins = await UserModel.find({ role: "admin", deletedAt: { $exists: false } }, { _id: 1, email: 1 });
    const { subject, html } = listingAwaitingReviewEmail({
      ...params,
      reviewUrl: `${env.frontendUrl}/admin/listings`,
    });
    await Promise.allSettled(
      admins.flatMap((a) => [
        notify({
          userId: a._id,
          type: "listing_submitted",
          title: "New listing to review",
          message: `${params.posterName} submitted "${params.listingTitle}".`,
          listingId: params.listingId,
        }),
        sendEmail({ to: a.email, subject, html }),
      ])
    );
  } catch (err) {
    console.error("[notifyAdminsOfSubmission]", err);
  }
}
