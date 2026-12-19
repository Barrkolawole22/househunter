import crypto from "node:crypto";
import { Types } from "mongoose";
import { SupportThreadModel, type ISupportThread } from "../models/SupportThread.js";
import { UserModel } from "../models/User.js";
import { env } from "../config/env.js";
import { notify, notifyAllStaff, notifyAdmins } from "./notificationService.js";
import { sendEmail, supportTicketReceivedEmail, supportReplyEmail, supportEscalationEmail } from "./email.js";
import { forbidden } from "../utils/errors.js";

/** Batch 17: helpers shared by the customer and staff support routes. */

export const hashToken = (t: string) => crypto.createHash("sha256").update(t).digest("hex");
export const newGuestToken = () => crypto.randomBytes(24).toString("base64url");

const site = () => env.frontendUrl.replace(/\/$/, "");
export const guestTicketUrl = (id: string, token: string) => `${site()}/support/ticket/${id}?t=${encodeURIComponent(token)}`;

/** Where the customer reads the ticket: their account, or the guest link. */
function customerTicketUrl(thread: ISupportThread, guestToken?: string) {
  if (thread.source === "contact_form" && guestToken) return guestTicketUrl(thread._id.toString(), guestToken);
  return `${site()}/support/${thread._id.toString()}`;
}

/** Tells all staff a new ticket arrived. */
export function announceNewTicket(thread: ISupportThread) {
  void notifyAllStaff({
    type: "support_ticket_new",
    title: `New ticket #${thread.ticketNumber}${thread.source === "contact_form" ? " (visitor)" : ""}`,
    message: `${thread.name}: ${(thread.messages[0]?.body ?? "").slice(0, 120)}`,
  });
}

export async function emailGuestConfirmation(thread: ISupportThread, token: string) {
  if (!thread.guest?.email) return;
  const { subject, html } = supportTicketReceivedEmail({
    name: thread.guest.name,
    ticketNumber: thread.ticketNumber,
    message: thread.messages[0]?.body ?? "",
    ticketUrl: guestTicketUrl(thread._id.toString(), token),
  });
  await sendEmail({ to: thread.guest.email, subject, html });
}

/**
 * After a staff reply: in-app notification for account holders, and an email for
 * everyone (guests have no other way to hear back). A guest gets a fresh private
 * link, because only the token's hash is stored.
 */
export async function tellCustomerAboutReply(thread: ISupportThread, staffName: string, message: string) {
  if (thread.source === "contact_form" && thread.guest?.email) {
    const token = newGuestToken();
    await SupportThreadModel.updateOne({ _id: thread._id }, { $set: { guestTokenHash: hashToken(token) } });
    const { subject, html } = supportReplyEmail({
      name: thread.guest.name,
      ticketNumber: thread.ticketNumber,
      staffName,
      message,
      ticketUrl: customerTicketUrl(thread, token),
    });
    await sendEmail({ to: thread.guest.email, subject, html });
    return;
  }
  if (!thread.userId) return;
  void notify({
    userId: thread.userId,
    type: "support_reply",
    title: `Reply on ticket #${thread.ticketNumber}`,
    message: message.slice(0, 140),
  }).catch(() => {});
  const user = await UserModel.findById(thread.userId, { email: 1, name: 1, deletedAt: 1 });
  if (user && !user.deletedAt) {
    const { subject, html } = supportReplyEmail({
      name: user.name,
      ticketNumber: thread.ticketNumber,
      staffName,
      message,
      ticketUrl: customerTicketUrl(thread),
    });
    await sendEmail({ to: user.email, subject, html });
  }
}

/** The customer replied: tell whoever is handling it (or all staff if nobody is). */
export function tellStaffAboutCustomerReply(thread: ISupportThread, body: string) {
  const params = {
    type: "support_customer_reply" as const,
    title: `Customer replied on #${thread.ticketNumber}`,
    message: `${thread.name}: ${body.slice(0, 120)}`,
  };
  if (thread.assignedTo) void notify({ userId: thread.assignedTo, ...params }).catch(() => {});
  else void notifyAllStaff(params);
}

export async function announceEscalation(thread: ISupportThread, to: "admin" | "technical", byName: string, note: string) {
  void notifyAdmins({
    type: "support_escalated",
    title: `Escalated (${to}): ticket #${thread.ticketNumber}`,
    message: `${byName}: ${note.slice(0, 120)}`,
  });
  if (to === "technical" && env.techAlertEmail) {
    const { subject, html } = supportEscalationEmail({
      ticketNumber: thread.ticketNumber,
      to,
      byName,
      note,
      ticketUrl: `${site()}/admin/support?ticket=${thread._id.toString()}`,
    });
    await sendEmail({ to: env.techAlertEmail, subject, html });
  }
}

/**
 * Who may act on a ticket (reply, close, add notes, escalate):
 *  - admins, always (they can also take over);
 *  - the CS member it's assigned to;
 *  - any CS member while it's unassigned (acting takes it).
 * Everyone else on staff can read it, and sees whose it is.
 */
export function assertCanAct(thread: ISupportThread, staff: { _id: Types.ObjectId; role: string }) {
  if (staff.role === "admin") return;
  if (!thread.assignedTo || thread.assignedTo.toString() === staff._id.toString()) return;
  throw forbidden(`${thread.assignedToName ?? "Another team member"} is handling this ticket. You can read it, but only they (or an admin) can reply.`);
}
