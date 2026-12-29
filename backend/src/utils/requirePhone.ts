import { HttpError } from "./errors.js";

/** Phone verification is compulsory before money moves, applying or posting. Browsing stays open. */
export function requireVerifiedPhone(user: { phoneVerified?: boolean }) {
  if (!user.phoneVerified) throw new HttpError(403, "Verify your phone number first. You can do it from your profile.");
}
