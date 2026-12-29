import nodemailer from "nodemailer";
import { env } from "../config/env.js";
import { emailLayout, codeBox, htmlToText, BRAND } from "./emailLayout.js";

let transporter: ReturnType<typeof nodemailer.createTransport> | null = null;

function getTransporter() {
  if (!env.smtpHost) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.smtpHost,
      port: env.smtpPort,
      secure: env.smtpPort === 465,
      auth: env.smtpUser ? { user: env.smtpUser, pass: env.smtpPass } : undefined,
    });
  }
  return transporter;
}

/**
 * Sends a transactional email. If SMTP isn't configured (e.g. local dev with no
 * SMTP_HOST set), logs the email instead of sending it and returns normally —
 * matches the same graceful-degradation pattern as kyc.ts/cloudflareStream.ts, so a
 * missing integration never crashes the request that triggered it.
 */
export async function sendEmail(params: {
  to: string;
  subject: string;
  html: string;
  /** Batch 17: line shown next to the subject in some inboxes. Defaults to the start of the text. */
  preheader?: string;
  /** "marketing" adds the unsubscribe footer and List-Unsubscribe headers. */
  kind?: "transactional" | "marketing";
  unsubscribeUrl?: string;
  heading?: string;
}): Promise<boolean> {
  // Batch 17: every email gets the branded layout, unless a template already built a
  // full document itself.
  const isFullDocument = /^\s*<!doctype/i.test(params.html);
  const html = isFullDocument
    ? params.html
    : emailLayout({
        bodyHtml: params.html,
        subject: params.subject,
        preheader: params.preheader ?? htmlToText(params.html).replace(/\s+/g, " ").slice(0, 110),
        kind: params.kind,
        unsubscribeUrl: params.unsubscribeUrl,
        heading: params.heading,
      });
  const text = htmlToText(isFullDocument ? html : params.html);
  const headers: Record<string, string> = {};
  if (params.kind === "marketing" && params.unsubscribeUrl) {
    // Gmail and Yahoo require one-click unsubscribe for bulk mail.
    headers["List-Unsubscribe"] = `<${params.unsubscribeUrl.replace("/unsubscribe?", "/unsubscribe/one-click?")}>`;
    headers["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click";
  }

  const t = getTransporter();
  if (!t) {
    // Only way to read an OTP locally without real SMTP configured, so the text has
    // to be visible, not just the subject line.
    console.log(`[email] SMTP not configured — would have sent to ${params.to}: "${params.subject}"\n  ${text.replace(/\s+/g, " ").slice(0, 600)}`);
    return true;
  }
  try {
    await t.sendMail({ from: env.emailFrom, to: params.to, subject: params.subject, html, text, headers });
    return true;
  } catch (err) {
    // Never let an email failure break the request that triggered it (e.g. booking
    // an inspection slot should still succeed even if the notification email fails).
    console.error("[email] send failed", err);
    return false;
  }
}

export function inspectionBookedEmail(params: {
  occupantName: string;
  listingTitle: string;
  slotLabel: string;
  renterName: string;
  renterPhone: string;
  renterEmail: string;
}) {
  return {
    subject: `Inspection scheduled: ${params.listingTitle}`,
    html: `
      <p>Hi ${esc(String(params.occupantName))},</p>
      <p><strong>${esc(String(params.renterName))}</strong> has scheduled an inspection for your listing
      "<strong>${esc(String(params.listingTitle))}</strong>".</p>
      <p><strong>Date/time:</strong> ${esc(String(params.slotLabel))}</p>
      <p><strong>Renter contact:</strong><br/>
      Phone: ${esc(String(params.renterPhone))}<br/>
      Email: ${esc(String(params.renterEmail))}</p>
      <p>Please be available at the property for the scheduled time.</p>
    `,
  };
}

export function inspectionReminderEmail(params: {
  recipientName: string;
  listingTitle: string;
  slotLabel: string;
  otherPartyName: string;
  hoursUntil: "24" | "12";
}) {
  return {
    subject: `Reminder: viewing in ${params.hoursUntil}h — ${params.listingTitle}`,
    html: `
      <p>Hi ${esc(String(params.recipientName))},</p>
      <p>This is a reminder that your scheduled viewing for
      "<strong>${esc(String(params.listingTitle))}</strong>" with <strong>${esc(String(params.otherPartyName))}</strong>
      is coming up in about ${esc(String(params.hoursUntil))} hours.</p>
      <p><strong>Time:</strong> ${esc(String(params.slotLabel))}</p>
    `,
  };
}

export function emailVerificationOtpEmail(params: { name: string; code: string; expiryMinutes: number }) {
  return {
    subject: "Verify your email address",
    html: `
      <p>Hi ${esc(String(params.name))},</p>
      <p>Your email verification code is:</p>
      ${codeBox(esc(String(params.code)))}
      <p>This code expires in ${esc(String(params.expiryMinutes))} minutes. This step is optional but helps
      us reach you if you ever lose access to your phone.</p>
    `,
  };
}

export function passwordResetOtpEmail(params: { name: string; code: string; expiryMinutes: number }) {
  return {
    subject: "Reset your GoodNeighbour password",
    html: `
      <p>Hi ${esc(String(params.name))},</p>
      <p>Use this code to reset your password:</p>
      ${codeBox(esc(String(params.code)))}
      <p>This code expires in ${esc(String(params.expiryMinutes))} minutes. If you didn't request this,
      you can safely ignore this email — your password won't change.</p>
    `,
  };
}

export function listingSubmittedEmail(params: { occupantName: string; listingTitle: string }) {
  return {
    subject: `Received: ${params.listingTitle}`,
    html: `
      <p>Hi ${esc(String(params.occupantName))},</p>
      <p>Your listing "<strong>${esc(String(params.listingTitle))}</strong>" has been submitted and is now
      being reviewed. We'll email you as soon as it's live.</p>
    `,
  };
}

export function listingAwaitingReviewEmail(params: { posterName: string; listingTitle: string; reviewUrl: string }) {
  return {
    subject: `To review: ${params.listingTitle}`,
    html: `
      <p>${esc(String(params.posterName))} submitted "<strong>${esc(String(params.listingTitle))}</strong>".</p>
      <p>It stays hidden until it is verified and an admin approves it.</p>
      <p><a href="${esc(params.reviewUrl)}">Open the review queue</a></p>
    `,
  };
}

export function phoneReverifyEmail(params: { name: string; profileUrl: string }) {
  return {
    subject: "Please verify your phone number again",
    html: `
      <p>Hi ${esc(String(params.name))},</p>
      <p>We need you to confirm your phone number again. Your current listings stay as they are,
      but you can't add money, apply or post until you do.</p>
      <p><a href="${esc(params.profileUrl)}">Verify my number</a></p>
    `,
  };
}

export function accountClosedEmail(params: { name: string; amount: number }) {
  return {
    subject: "Your account has been closed",
    html: `
      <p>Hi ${esc(String(params.name))},</p>
      <p>Your GoodNeighbour account is closed.${
        params.amount > 0
          ? ` <strong>₦${params.amount.toLocaleString()}</strong> will be sent to your linked bank account after a quick check.`
          : ""
      }</p>
    `,
  };
}

export function closureRefundAlertEmail(params: { name: string; amount: number; url: string }) {
  return {
    subject: `Refund to approve: ₦${params.amount.toLocaleString()}`,
    html: `
      <p>${esc(String(params.name))} closed their account. ₦${params.amount.toLocaleString()} is waiting for approval.</p>
      <p><a href="${esc(params.url)}">Open payments</a></p>
    `,
  };
}

export function listingApprovedEmail(params: { occupantName: string; listingTitle: string; listingUrl: string }) {
  return {
    subject: `Live now: ${params.listingTitle}`,
    html: `
      <p>Hi ${esc(String(params.occupantName))},</p>
      <p>Your listing "<strong>${esc(String(params.listingTitle))}</strong>" is now live and visible to renters.</p>
      ${button(esc(String(params.listingUrl)), "View your listing")}
      <p>Want it in front of more renters? Complete your NIN verification from your profile
      to earn the <strong>Verified</strong> badge — verified listings get priority visibility
      in search.</p>
    `,
  };
}

export function listingRejectedEmail(params: { occupantName: string; listingTitle: string; reason?: string }) {
  return {
    subject: `Changes needed: ${params.listingTitle}`,
    html: `
      <p>Hi ${esc(String(params.occupantName))},</p>
      <p>Your listing "<strong>${esc(String(params.listingTitle))}</strong>" wasn't approved${
      params.reason ? `: ${esc(String(params.reason))}` : "."
    }</p>
      <p>You can make changes and resubmit it from your profile.</p>
    `,
  };
}

/* ------------------------------------------------------------------------------
 * Inspection journey emails (booking confirmation, 24h reminder, post-viewing
 * feedback, poster-unavailable notice). Shared layout carries an "Escalate to
 * support" footer button on every message. User-supplied strings are escaped.
 * ---------------------------------------------------------------------------- */
export const esc = (s: string) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export function button(href: string, label: string, color: string = BRAND.green) {
  return `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:20px 0"><tr><td style="background:${color};border-radius:12px"><a href="${href}" style="display:inline-block;padding:14px 24px;font-size:16px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:12px">${esc(label)}</a></td></tr></table>`;
}

function notice(html: string, tone: "warn" | "info" = "info") {
  const bg = tone === "warn" ? "#FDF3E3" : "#EEF3E6";
  const border = tone === "warn" ? BRAND.amber : BRAND.green;
  return `<div style="background:${bg};border-left:4px solid ${border};padding:14px 16px;border-radius:8px;margin:18px 0;font-size:15px;line-height:1.55;color:${BRAND.ink}">${html}</div>`;
}

function inspectionLayout(bodyHtml: string, supportUrl: string) {
  return `
    ${bodyHtml}
    <hr/>
    <p style="margin:0 0 4px;font-size:14px;color:${BRAND.muted}">Have a concern about this inspection? Our support team can step in.</p>
    ${button(supportUrl, "Escalate to support", BRAND.muted)}
    <p style="margin:0;font-size:13px;color:${BRAND.muted}">Please keep all communication and payments on GoodNeighbour.</p>`;
}

const DOCUMENT_INSTRUCTION = notice(
  `<strong>Document everything.</strong> If anything about the property was not disclosed in the listing
   (or the address doesn't match the map), record it with clear photos or a short video and note the reason
   before you leave. Without documented evidence you may not be able to recover your deposit or be released
   from the booking.`,
  "warn"
);

export function posterInspectionScheduledEmail(params: {
  posterName: string;
  listingTitle: string;
  slotLabel: string;
  unavailableUrl: string;
  availabilityUrl: string;
  supportUrl: string;
}) {
  return {
    subject: `Inspection accepted & scheduled: ${params.listingTitle}`,
    html: inspectionLayout(
      `
      <p>Hi ${esc(params.posterName)},</p>
      <p>Good news — an inspection for your listing "<strong>${esc(params.listingTitle)}</strong>" has been
      accepted and scheduled.</p>
      <p style="font-size:16px"><strong>When:</strong> ${esc(params.slotLabel)}</p>
      <p>Please be at the property on time. <strong>If you will NOT be available at this time, reply as soon as
      possible</strong> using the button below. We'll notify the customer right away and our team will be informed.</p>
      ${button(params.unavailableUrl, "I won't be available", "#B3261E")}
      ${notice(
        `<strong>Please note:</strong> rescheduling multiple times can lead to your listing being deactivated.
         If your availability has changed, update your available inspection dates instead so customers only book
         times you can keep.`,
        "warn"
      )}
      ${button(params.availabilityUrl, "Update my available dates")}
      `,
      params.supportUrl
    ),
  };
}

export function applicantInspectionConfirmedEmail(params: {
  name: string;
  listingTitle: string;
  slotLabel: string;
  listingUrl: string;
  watchlistUrl: string;
  supportUrl: string;
  chatUrl: string;
}) {
  return {
    subject: `Your inspection is confirmed: ${params.listingTitle}`,
    html: inspectionLayout(
      `
      <p>Hi ${esc(params.name)},</p>
      <p>Your inspection date for "<strong>${esc(params.listingTitle)}</strong>" is now <strong>active</strong>.</p>
      <p style="font-size:16px"><strong>When:</strong> ${esc(params.slotLabel)}</p>
      <p>This listing has been added to your <a href="${esc(String(params.watchlistUrl))}">watchlist</a>, and the poster's
      contact details are now available on the listing page.</p>
      ${button(params.listingUrl, "View listing")}
      ${DOCUMENT_INSTRUCTION}
      <p>Have a question before the inspection? Message the poster directly — it's quicker than waiting on email.</p>
      ${button(params.chatUrl, "Message the poster", BRAND.green)}
      `,
      params.supportUrl
    ),
  };
}

export function posterInspectionReminderEmail(params: {
  posterName: string;
  listingTitle: string;
  slotLabel: string;
  hoursUntil: "24" | "12";
  unavailableUrl: string;
  availabilityUrl: string;
  supportUrl: string;
}) {
  return {
    subject: `Reminder: inspection in ${params.hoursUntil}h — ${params.listingTitle}`,
    html: inspectionLayout(
      `
      <p>Hi ${esc(params.posterName)},</p>
      <p>A reminder that an inspection for "<strong>${esc(params.listingTitle)}</strong>" is coming up in about
      ${esc(String(params.hoursUntil))} hours.</p>
      <p style="font-size:16px"><strong>When:</strong> ${esc(params.slotLabel)}</p>
      <p>If something has come up and you can't make it, tell us now:</p>
      ${button(params.unavailableUrl, "I won't be available", "#B3261E")}
      ${notice(
        `Repeated rescheduling can lead to your listing being deactivated — keep your available dates up to date instead.`,
        "warn"
      )}
      ${button(params.availabilityUrl, "Update my available dates")}
      `,
      params.supportUrl
    ),
  };
}

export function applicantInspectionReminderEmail(params: {
  name: string;
  listingTitle: string;
  slotLabel: string;
  hoursUntil: "24" | "12";
  listingUrl: string;
  supportUrl: string;
}) {
  return {
    subject: `Reminder: inspection in ${params.hoursUntil}h — ${params.listingTitle}`,
    html: inspectionLayout(
      `
      <p>Hi ${esc(params.name)},</p>
      <p>Your inspection for "<strong>${esc(params.listingTitle)}</strong>" is coming up in about
      ${esc(String(params.hoursUntil))} hours.</p>
      <p style="font-size:16px"><strong>When:</strong> ${esc(params.slotLabel)}</p>
      ${button(params.listingUrl, "View address & details")}
      ${DOCUMENT_INSTRUCTION}
      `,
      params.supportUrl
    ),
  };
}

export function inspectionFeedbackEmail(params: {
  name: string;
  party: "poster" | "applicant";
  listingTitle: string;
  feedbackUrl: string;
  supportUrl: string;
}) {
  const intro =
    params.party === "poster"
      ? `Your inspection for "<strong>${esc(params.listingTitle)}</strong>" should now be over. Please complete a
         short checklist: did the customer show up, any complaints, and how it went.`
      : `Your inspection for "<strong>${esc(params.listingTitle)}</strong>" should now be over. Please complete a
         short checklist: did you show up, was the address correct, and any reservations. If something wasn't
         as listed, attach your photo or video evidence here.`;
  return {
    subject: `How did the inspection go? — ${params.listingTitle}`,
    html: inspectionLayout(
      `
      <p>Hi ${esc(params.name)},</p>
      <p>${intro}</p>
      ${button(params.feedbackUrl, "Take the feedback survey", BRAND.green)}
      `,
      params.supportUrl
    ),
  };
}

export function inspectionUnavailableApplicantEmail(params: {
  name: string;
  listingTitle: string;
  slotLabel: string;
  listingUrl: string;
  supportUrl: string;
  refunded: boolean;
}) {
  return {
    subject: `Update on your inspection: ${params.listingTitle}`,
    html: inspectionLayout(
      `
      <p>Hi ${esc(params.name)},</p>
      <p>The poster of "<strong>${esc(params.listingTitle)}</strong>" has told us they may not be available for
      your inspection on <strong>${esc(params.slotLabel)}</strong>.</p>
      <p>Our support team has been notified and will follow up with you. The poster has also been asked to
      update their available dates.</p>
      ${
        params.refunded
          ? notice(`Your viewing deposit has been <strong>refunded to your withdrawable balance</strong>.`, "info")
          : ""
      }
      ${button(params.listingUrl, "View listing")}
      <p>If you have any concerns, use the button below to reach support.</p>
      `,
      params.supportUrl
    ),
  };
}

export function inspectionUnavailableStaffEmail(params: {
  listingTitle: string;
  posterName: string;
  slotLabel: string;
  unavailableCount: number;
  note?: string;
}) {
  return {
    subject: `Poster unavailable for inspection: ${params.listingTitle}`,
    html: `
      <p><strong>${esc(params.posterName)}</strong> reported being unavailable for the inspection of
      "<strong>${esc(params.listingTitle)}</strong>" (${esc(params.slotLabel)}).</p>
      <p>Times reported for this listing: <strong>${esc(String(params.unavailableCount))}</strong>.</p>
      ${params.note ? `<p>Note: ${esc(params.note)}</p>` : ""}
    `,
  };
}

export function listingSlotsExpiredEmail(params: {
  posterName: string;
  listingTitle: string;
  hasAnySlots: boolean;
  availabilityUrl: string;
  supportUrl: string;
}) {
  return {
    subject: `Add new inspection dates — ${params.listingTitle}`,
    html: inspectionLayout(
      `
      <p>Hi ${esc(params.posterName)},</p>
      <p>${
        params.hasAnySlots
          ? `All the inspection dates on "<strong>${esc(params.listingTitle)}</strong>" have either been booked or
             passed, and none are open any more.`
          : `"<strong>${esc(params.listingTitle)}</strong>" doesn't have any inspection dates set yet.`
      } Customers can't schedule a viewing until you add some upcoming times.</p>
      ${button(params.availabilityUrl, "Add inspection dates", BRAND.green)}
      `,
      params.supportUrl
    ),
  };
}

export function newMessageEmail(params: {
  recipientName: string;
  senderName: string;
  listingTitle: string;
  preview: string;
  chatUrl: string;
  supportUrl: string;
}) {
  return {
    subject: `New message from ${params.senderName} — ${params.listingTitle}`,
    html: inspectionLayout(
      `
      <p>Hi ${esc(params.recipientName)},</p>
      <p><strong>${esc(params.senderName)}</strong> sent you a message about "<strong>${esc(params.listingTitle)}</strong>":</p>
      ${notice(`<em>${esc(params.preview)}</em>`, "info")}
      ${button(params.chatUrl, "Reply", BRAND.green)}
      `,
      params.supportUrl
    ),
  };
}

export function savedSearchMatchEmail(params: {
  name: string;
  searchName: string;
  listingTitle: string;
  areaTag: string;
  price: number;
  listingUrl: string;
  manageUrl: string;
}) {
  return {
    subject: `New match for "${params.searchName}": ${params.listingTitle}`,
    html: `
      <p>Hi ${esc(params.name)},</p>
      <p>A new listing just went live that matches your saved search
      "<strong>${esc(params.searchName)}</strong>":</p>
      <p style="font-size:16px"><strong>${esc(params.listingTitle)}</strong><br>
      ${esc(params.areaTag)} &middot; &#8358;${params.price.toLocaleString("en-NG")} per year</p>
      ${button(params.listingUrl, "View the listing")}
      <p style="color:#5C5F63;font-size:13px">Listings in popular areas go quickly.
      <a href="${esc(params.manageUrl)}">Manage your saved searches</a> to change or stop these alerts.</p>
    `,
  };
}

/** A listing on the user's watchlist changed: new rent, or it's no longer available. */
export function watchlistUpdateEmail(params: {
  name: string;
  listingTitle: string;
  areaTag: string;
  headline: string; // plain text, e.g. "The rent dropped to N1,500,000 a year."
  listingUrl: string;
  watchlistUrl: string;
  showButton: boolean; // false when the listing is gone, since the page won't help
}) {
  return {
    subject: `${params.listingTitle}: ${params.headline}`,
    html: `
      <p>Hi ${esc(params.name)},</p>
      <p>An update on a listing you're watching:</p>
      <p style="font-size:16px"><strong>${esc(params.listingTitle)}</strong><br>
      ${esc(params.areaTag)}</p>
      <p>${esc(params.headline)}</p>
      ${params.showButton ? button(params.listingUrl, "View the listing") : ""}
      <p style="color:#5C5F63;font-size:13px">You get these because this listing is on your watchlist.
      <a href="${esc(params.watchlistUrl)}">Open your watchlist</a> to remove it or turn these emails off.</p>
    `,
  };
}

/* ------------------------------------------------------------------------------
 * Support tickets (batch 17)
 * ---------------------------------------------------------------------------- */
export function supportTicketReceivedEmail(params: { name: string; ticketNumber: number; message: string; ticketUrl: string }) {
  return {
    subject: `We've got your message (ticket #${params.ticketNumber})`,
    html: `
      <p>Hi ${esc(params.name)},</p>
      <p>Thanks for getting in touch. Your ticket number is <strong>#${params.ticketNumber}</strong>. Someone from our support team will reply, usually within one business day.</p>
      ${notice(`<strong>What you sent</strong><br/>${esc(params.message).replace(/\n/g, "<br/>")}`)}
      <p>You can read replies and add more details here, without signing in:</p>
      ${button(params.ticketUrl, "View your ticket")}
      <p style="margin:0;font-size:14px;color:${BRAND.muted}">Keep this email: the button is your private link to the ticket.</p>
    `,
  };
}

export function supportReplyEmail(params: { name: string; ticketNumber: number; staffName: string; message: string; ticketUrl: string }) {
  return {
    subject: `Reply to your ticket #${params.ticketNumber}`,
    html: `
      <p>Hi ${esc(params.name)},</p>
      <p><strong>${esc(params.staffName)}</strong> from GoodNeighbour support replied:</p>
      ${notice(esc(params.message).replace(/\n/g, "<br/>"))}
      ${button(params.ticketUrl, "Reply or view the ticket")}
    `,
  };
}

export function supportEscalationEmail(params: { ticketNumber: number; to: "admin" | "technical"; byName: string; note: string; ticketUrl: string }) {
  return {
    subject: `[Escalated: ${params.to === "technical" ? "technical" : "admin"}] Support ticket #${params.ticketNumber}`,
    html: `
      <p><strong>${esc(params.byName)}</strong> escalated ticket #${params.ticketNumber} to the ${params.to === "technical" ? "technical team" : "admin team"}.</p>
      ${notice(esc(params.note).replace(/\n/g, "<br/>"), "warn")}
      ${button(params.ticketUrl, "Open the ticket")}
    `,
  };
}
