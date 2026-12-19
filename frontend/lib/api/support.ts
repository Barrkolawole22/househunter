import { apiFetch } from "@/lib/api-client";
import type { SupportCategory } from "@/lib/support-categories";

export interface SupportMessage {
  from: "user" | "admin";
  body: string;
  at: string;
  /** First name of the team member who replied (staff replies only). */
  byName?: string;
}

export interface MyTicket {
  id: string;
  ticketNumber: number;
  category: SupportCategory;
  status: "open" | "closed";
  relatedListingId?: string;
  relatedListingTitle?: string;
  lastMessage: string;
  createdAt: string;
  updatedAt: string;
}

export interface MyTicketDetail {
  id: string;
  ticketNumber: number;
  category: SupportCategory;
  status: "open" | "closed";
  relatedListingId?: string;
  relatedListingTitle?: string;
  messages: SupportMessage[];
  /** The team member handling this ticket, if one has taken it. */
  assignedToName?: string;
  createdAt: string;
}

export interface TicketableListing {
  id: string;
  title: string;
  status: string;
}

/** GET /api/support/tickets — every ticket this user has opened. */
export async function getMyTickets(): Promise<MyTicket[]> {
  return apiFetch("/api/support/tickets");
}

/** GET /api/support/tickets/:id */
export async function getMyTicket(id: string): Promise<MyTicketDetail> {
  return apiFetch(`/api/support/tickets/${id}`);
}

/** POST /api/support/tickets { category, message, listingId? } — always opens a new ticket. */
export async function openTicket(
  category: SupportCategory,
  message: string,
  listingId?: string
): Promise<{ success: boolean; id: string; ticketNumber: number }> {
  return apiFetch("/api/support/tickets", { method: "POST", body: { category, message, listingId } });
}

/** POST /api/support/tickets/:id/message — reply on an existing open ticket. */
export async function replyToMyTicket(id: string, message: string): Promise<{ success: boolean }> {
  return apiFetch(`/api/support/tickets/${id}/message`, { method: "POST", body: { message } });
}

/** GET /api/support/my-listings-for-ticket — listings this user can attach to a new ticket. */
export async function getTicketableListings(): Promise<TicketableListing[]> {
  return apiFetch("/api/support/my-listings-for-ticket");
}

/* ------------------------------------------------------------------ */
/* Batch 17: public contact form + visitor tickets (no sign-in needed) */
/* ------------------------------------------------------------------ */

export interface ContactFormInput {
  name: string;
  email: string;
  phone?: string;
  category: SupportCategory;
  message: string;
  /** Hidden honeypot: leave empty. */
  website?: string;
}

/** POST /api/support/contact — works signed in (account ticket) or not (visitor ticket + email link). */
export async function sendContactForm(
  input: ContactFormInput
): Promise<{ success: boolean; ticketNumber: number; id?: string; signedIn: boolean }> {
  return apiFetch("/api/support/contact", { method: "POST", body: input });
}

export interface GuestTicket {
  id: string;
  ticketNumber: number;
  category: SupportCategory;
  status: "open" | "closed";
  name: string;
  messages: SupportMessage[];
  createdAt: string;
}

/** GET /api/support/guest/:id?t= — a visitor's ticket, read through the private emailed link. */
export async function getGuestTicket(id: string, t: string): Promise<GuestTicket> {
  return apiFetch(`/api/support/guest/${encodeURIComponent(id)}?t=${encodeURIComponent(t)}`);
}

/** POST /api/support/guest/:id/message { t, message } */
export async function replyToGuestTicket(id: string, t: string, message: string): Promise<{ success: boolean }> {
  return apiFetch(`/api/support/guest/${encodeURIComponent(id)}/message`, { method: "POST", body: { t, message } });
}
