import { env } from "../config/env.js";
import { UserModel } from "../models/User.js";
import { notify } from "./notificationService.js";
import { sendEmail, listingAwaitingReviewEmail } from "./email.js";

/** Tells admins and CS a listing is waiting for review: in-app, push and email. Never throws. */
export async function notifyAdminsOfSubmission(params: { listingId: any; listingTitle: string; posterName: string }) {
  try {
    const staff = await UserModel.find(
      { role: { $in: ["admin", "cs"] }, deletedAt: { $exists: false }, suspended: { $ne: true } },
      { _id: 1, email: 1, role: 1 }
    );
    // CS can't open the admin area: they get the landlord call queue instead.
    await Promise.allSettled(
      staff.flatMap((person) => {
        const cs = person.role === "cs";
        const mail = listingAwaitingReviewEmail({ ...params, reviewUrl: `${env.frontendUrl}/${cs ? "cs" : "admin"}/listings` });
        return [
          notify({
            userId: person._id,
            type: cs ? "listing_submitted_cs" : "listing_submitted",
            title: cs ? "New listing to verify" : "New listing to review",
            message: `${params.posterName} submitted "${params.listingTitle}".`,
            listingId: params.listingId,
          }),
          sendEmail({ to: person.email, ...mail }),
        ];
      })
    );
  } catch (err) {
    console.error("[notifyAdminsOfSubmission]", err);
  }
}
