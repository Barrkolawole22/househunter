import { env } from "../config/env.js";
import { HttpError } from "../utils/errors.js";
import { isDialablePhone } from "../utils/phone.js";

/**
 * Phone OTP delivery. Two providers, picked with SMS_PROVIDER in .env:
 *  - "brevo"  : Brevo transactional SMS (BREVO_API_KEY, BREVO_SMS_SENDER)
 *  - "termii" : Termii (TERMII_API_KEY, TERMII_SENDER_ID)
 *
 * If the chosen provider's key is blank (e.g. local dev), the code is printed to the
 * console instead of sent, so registration is never blocked by a missing key.
 *
 * A send that the provider refuses throws a 502 with a plain message. Sign-in and
 * registration catch that and still let the person "Skip for now" (routes/auth.ts);
 * a verified phone is only required before posting a listing.
 *
 * WhatsApp was considered as the primary channel but set aside for now: it needs a
 * Meta-verified WhatsApp Business profile plus an approved authentication template.
 */
export async function sendOtpSms(params: { phone: string; code: string }): Promise<void> {
  // An account whose stored phone isn't a real number (old data from before the
  // registration check, or a staff account made by hand) used to send it to Termii,
  // which rejected it, and the login failed with a bare 500. Now the user is told why.
  if (!isDialablePhone(params.phone)) {
    throw new HttpError(
      409,
      "This account doesn't have a valid phone number, so we can't text you a code. Contact support to update it."
    );
  }
  const message = `${params.code} is your GoodNeighbour verification code. It expires in ${env.otpExpiryMinutes} minutes. Do not share this code.`;

  const provider = env.smsProvider === "brevo" ? "brevo" : "termii";
  const key = provider === "brevo" ? env.brevoApiKey : env.termiiApiKey;
  if (!key) {
    // eslint-disable-next-line no-console
    console.warn(`[sms] ${provider.toUpperCase()} API key not set. Code for ${params.phone}: ${params.code}`);
    return;
  }

  const res = provider === "brevo" ? await sendViaBrevo(params.phone, message) : await sendViaTermii(params.phone, message);
  if (!res.ok) {
    // Full provider response goes to the log; the user gets a message they can act on.
    const body = await res.text().catch(() => "");
    console.error(`[sms] ${provider} send failed (${res.status}): ${body}`);
    throw new HttpError(502, "We couldn't send your code just now. Please try again in a minute.");
  }
}

// Brevo: POST /v3/transactionalSMS/send, `api-key` header, 201 on success.
// https://developers.brevo.com/docs/transactional-sms-endpoints
function sendViaBrevo(phone: string, message: string) {
  return fetch("https://api.brevo.com/v3/transactionalSMS/send", {
    method: "POST",
    headers: { "api-key": env.brevoApiKey, accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify({
      sender: env.brevoSmsSender,
      recipient: phone.replace(/^\+/, ""), // Brevo wants the country code without "+", e.g. 2348031234567
      content: message,
      type: "transactional",
      tag: "otp",
    }),
  });
}

function sendViaTermii(phone: string, message: string) {
  return fetch("https://api.ng.termii.com/api/sms/send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      api_key: env.termiiApiKey,
      to: phone,
      from: env.termiiSenderId,
      sms: message,
      type: "plain",
      channel: "dnd", // bypasses Nigerian DND opt-outs for transactional/OTP messages
    }),
  });
}
