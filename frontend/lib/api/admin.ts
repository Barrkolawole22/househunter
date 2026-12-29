import { apiFetch, API_BASE_URL, getToken, ApiError } from "@/lib/api-client";
import type { SupportCategory } from "@/lib/support-categories";
import type {
  Listing,
  AdminListingDetail,
  Dispute,
  Complaint,
  Transaction,
  LifecycleAlert,
  SupportThread,
  AdminUser,
  WithdrawalRequest,
  WithdrawalStatus,
  OccupantPayout,
  OccupantPayoutStatus,
  CallLogOutcome,
} from "@/lib/types";

export interface AuditLogEntry {
  id: string;
  adminName: string;
  method: string;
  path: string;
  statusCode: number;
  createdAt: string;
}

/** GET /api/admin/audit-log */
export async function getAuditLog(): Promise<AuditLogEntry[]> {
  return apiFetch("/api/admin/audit-log");
}

export interface DashboardKpis {
  pendingReview: number;
  openDisputes: number;
  openDisputesNote: string;
  listingsLive: number;
  listingsLiveNote: string;
  serviceFeesMtd: string;
  serviceFeesNote: string;
  openTickets: number;
  atReviewCapacity: boolean;
}

export interface DashboardAlert {
  id: string;
  label: string;
}

export interface CsDashboardKpis {
  pendingReview: number;
  listingsNeedingCall: number;
  openTickets: number;
  openDisputes: number;
}

/** GET /api/admin/cs-dashboard — CS's own overview, no revenue figures. */
export async function getCsDashboardData(): Promise<{ kpis: CsDashboardKpis }> {
  return apiFetch("/api/admin/cs-dashboard");
}

/** GET /api/admin/dashboard */
export async function getDashboardData(): Promise<{
  kpis: DashboardKpis;
  chartValues: number[];
  attentionItems: DashboardAlert[];
}> {
  return apiFetch("/api/admin/dashboard");
}

/** GET /api/admin/listings?tab= */
export async function getAdminListings(
  tab: "pending" | "flagged" | "live" | "leased" | "rejected" | "suspended"
): Promise<Listing[]> {
  return apiFetch<Listing[]>(`/api/admin/listings?tab=${tab}`);
}

/** GET /api/admin/listings/:id */
export async function getAdminListing(id: string): Promise<AdminListingDetail | null> {
  try {
    return await apiFetch<AdminListingDetail>(`/api/admin/listings/${id}`);
  } catch {
    return null;
  }
}

/** POST /api/admin/listings/:id/approve */
export async function approveListing(id: string): Promise<{ success: boolean }> {
  return apiFetch(`/api/admin/listings/${id}/approve`, { method: "POST" });
}

/** POST /api/admin/listings/:id/reject { reason? } */
export async function rejectListing(id: string, reason?: string): Promise<{ success: boolean }> {
  return apiFetch(`/api/admin/listings/${id}/reject`, { method: "POST", body: { reason } });
}

/** POST /api/admin/lifecycle-alerts/:id/suspend — id is the listing id. */
export async function suspendListing(id: string): Promise<{ success: boolean }> {
  return apiFetch(`/api/admin/lifecycle-alerts/${id}/suspend`, { method: "POST" });
}

/** POST /api/admin/listings/:id/call-log { note, outcome } */
export async function logLandlordCall(
  id: string,
  note: string,
  outcome: CallLogOutcome
): Promise<{ success: boolean }> {
  return apiFetch(`/api/admin/listings/${id}/call-log`, { method: "POST", body: { note, outcome } });
}

/** POST /api/admin/listings/:id/call-log/confirm */
export async function confirmLandlordCall(id: string): Promise<{ success: boolean }> {
  return apiFetch(`/api/admin/listings/${id}/call-log/confirm`, { method: "POST" });
}

/** GET /api/admin/disputes */
export async function getDisputes(): Promise<{ disputes: Dispute[]; complaints: Complaint[] }> {
  return apiFetch("/api/admin/disputes");
}

/** POST /api/admin/disputes/:id/resolve { action, note? } */
export async function resolveDispute(
  id: string,
  action: "approve" | "deny" | "request_more_evidence",
  note?: string
): Promise<{ success: boolean }> {
  return apiFetch(`/api/admin/disputes/${id}/resolve`, { method: "POST", body: { action, note } });
}

/** POST /api/admin/complaints/:id/dismiss */
export async function dismissComplaint(id: string): Promise<{ success: boolean }> {
  return apiFetch(`/api/admin/complaints/${id}/dismiss`, { method: "POST" });
}

/** POST /api/admin/complaints/:id/flag-renter { reason } */
export async function flagRenterFromComplaint(id: string, reason: string): Promise<{ success: boolean }> {
  return apiFetch(`/api/admin/complaints/${id}/flag-renter`, { method: "POST", body: { reason } });
}

/** POST /api/admin/complaints/:id/message { message } — opens/continues a support
 *  thread with the renter the complaint is against. */
export async function messageRenterFromComplaint(
  id: string,
  message: string
): Promise<{ success: boolean; threadId: string }> {
  return apiFetch(`/api/admin/complaints/${id}/message`, { method: "POST", body: { message } });
}

/** GET /api/admin/payments/ledger */
export async function getTransactions(): Promise<Transaction[]> {
  return apiFetch("/api/admin/payments/ledger");
}

/** GET /api/admin/payments/withdrawals?status= */
export async function getWithdrawalRequests(
  status: WithdrawalStatus = "pending"
): Promise<WithdrawalRequest[]> {
  return apiFetch(`/api/admin/payments/withdrawals?status=${status}`);
}

/** POST /api/admin/payments/withdrawals/:id/approve */
export async function approveWithdrawal(id: string): Promise<{ success: boolean; status: string }> {
  return apiFetch(`/api/admin/payments/withdrawals/${id}/approve`, { method: "POST" });
}

/** POST /api/admin/payments/withdrawals/:id/reject { reason } */
export async function rejectWithdrawal(id: string, reason: string): Promise<{ success: boolean }> {
  return apiFetch(`/api/admin/payments/withdrawals/${id}/reject`, { method: "POST", body: { reason } });
}

/** GET /api/admin/payments/occupant-payouts?status= */
export async function getOccupantPayouts(status?: OccupantPayoutStatus): Promise<OccupantPayout[]> {
  return apiFetch(`/api/admin/payments/occupant-payouts${status ? `?status=${status}` : ""}`);
}

/** POST /api/admin/payments/occupant-payouts/:id/release */
export async function releaseOccupantPayout(id: string): Promise<{ success: boolean }> {
  return apiFetch(`/api/admin/payments/occupant-payouts/${id}/release`, { method: "POST" });
}

/** GET /api/admin/users */
export async function getUsers(): Promise<AdminUser[]> {
  return apiFetch("/api/admin/users");
}

/** POST /api/admin/users/:id/suspend */
export async function suspendUser(id: string): Promise<{ success: boolean }> {
  return apiFetch(`/api/admin/users/${id}/suspend`, { method: "POST" });
}

/** POST /api/admin/users/:id/reinstate */
export async function reinstateUser(id: string): Promise<{ success: boolean }> {
  return apiFetch(`/api/admin/users/${id}/reinstate`, { method: "POST" });
}

/** POST /api/admin/users/:id/delete — anonymizes the account; blocked while funds are
 *  held or a listing is active (same guards as the user's own account deletion). */
export async function deleteUser(id: string): Promise<{ success: boolean }> {
  return apiFetch(`/api/admin/users/${id}/delete`, { method: "POST" });
}

/** GET /api/admin/lifecycle-alerts */
export async function getLifecycleAlerts(): Promise<LifecycleAlert[]> {
  return apiFetch("/api/admin/lifecycle-alerts");
}

/** POST /api/admin/lifecycle-alerts/:id/send-check-in */
export async function sendLifecycleCheckIn(id: string): Promise<{ success: boolean }> {
  return apiFetch(`/api/admin/lifecycle-alerts/${id}/send-check-in`, { method: "POST" });
}

/** POST /api/admin/lifecycle-alerts/:id/remind */
export async function remindLifecycle(id: string): Promise<{ success: boolean }> {
  return apiFetch(`/api/admin/lifecycle-alerts/${id}/remind`, { method: "POST" });
}

export type SupportView = "all" | "mine" | "unassigned" | "escalated";

/** GET /api/admin/support/threads */
export async function getSupportThreads(
  status: "open" | "closed" = "open",
  opts: { category?: SupportCategory; view?: SupportView; source?: "account" | "contact_form" } = {}
): Promise<SupportThread[]> {
  const params = new URLSearchParams({ status });
  if (opts.category) params.set("category", opts.category);
  if (opts.view) params.set("view", opts.view);
  if (opts.source) params.set("source", opts.source);
  return apiFetch(`/api/admin/support/threads?${params.toString()}`);
}

/** POST /api/admin/support/threads/:id/claim { takeOver? } — take the ticket (admins: take over). */
export async function claimSupportThread(id: string, takeOver = false): Promise<{ success: boolean }> {
  return apiFetch(`/api/admin/support/threads/${id}/claim`, { method: "POST", body: { takeOver } });
}

/** POST /api/admin/support/threads/:id/release — back to the unassigned queue. */
export async function releaseSupportThread(id: string): Promise<{ success: boolean }> {
  return apiFetch(`/api/admin/support/threads/${id}/release`, { method: "POST", body: {} });
}

/** POST /api/admin/support/threads/:id/note { message } — staff-only note. */
export async function addSupportNote(id: string, message: string): Promise<{ success: boolean }> {
  return apiFetch(`/api/admin/support/threads/${id}/note`, { method: "POST", body: { message } });
}

/** POST /api/admin/support/threads/:id/reopen — admin only. */
export async function reopenSupportThread(id: string): Promise<{ success: boolean }> {
  return apiFetch(`/api/admin/support/threads/${id}/reopen`, { method: "POST", body: {} });
}

/** POST /api/admin/support/threads/:id/escalate { to, note } */
export async function escalateSupportThread(id: string, to: "admin" | "technical", note: string): Promise<{ success: boolean }> {
  return apiFetch(`/api/admin/support/threads/${id}/escalate`, { method: "POST", body: { to, note } });
}

/** POST /api/admin/support/threads/:id/escalation/resolve { note } — admin only. */
export async function resolveSupportEscalation(id: string, note: string): Promise<{ success: boolean }> {
  return apiFetch(`/api/admin/support/threads/${id}/escalation/resolve`, { method: "POST", body: { note } });
}

export async function closeSupportThread(id: string): Promise<{ success: boolean }> {
  return apiFetch(`/api/admin/support/threads/${id}/close`, { method: "POST", body: {} });
}

/** POST /api/admin/support/threads/:id/reply { message } */
export async function replyToThread(id: string, message: string): Promise<{ success: boolean }> {
  return apiFetch(`/api/admin/support/threads/${id}/reply`, { method: "POST", body: { message } });
}

// ---------------------------------------------------------------------------
// Batch 16: paging, reports, roles, NIN decisions, refunds, exports
// ---------------------------------------------------------------------------

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
}

const qs = (params: Record<string, string | number | undefined | null>) => {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") sp.set(k, String(v));
  return sp.toString();
};

export type AdminUserWith2fa = AdminUser & { twoFactorEnabled?: boolean; heldBalance?: number };

/** GET /api/admin/users?paged=1 — searchable, filterable, one page at a time. */
export async function getUsersPage(params: {
  page?: number;
  q?: string;
  role?: "renter" | "occupant" | "cs" | "admin" | "staff";
  filter?: "suspended" | "flagged" | "locked_credit" | "nin_pending";
}): Promise<Paged<AdminUserWith2fa>> {
  return apiFetch(`/api/admin/users?${qs({ paged: 1, ...params })}`);
}

export async function changeUserRole(id: string, role: "renter" | "cs" | "admin") {
  return apiFetch<{ success: boolean }>(`/api/admin/users/${id}/role`, { method: "POST", body: { role } });
}

export async function decideNin(id: string, decision: "passed" | "failed", note: string) {
  return apiFetch<{ success: boolean }>(`/api/admin/users/${id}/nin`, { method: "POST", body: { decision, note } });
}

export async function refundUser(id: string, input: { amount: number; source: "locked_to_reuse" | "goodwill"; reason: string }) {
  return apiFetch<{ success: boolean; amount: number }>(`/api/admin/users/${id}/refund`, { method: "POST", body: input });
}

export interface UserActivityListing {
  id: string;
  title: string;
  area: string;
  price: number;
  status: string;
}

export async function getUserActivity(id: string) {
  return apiFetch<{ listings: UserActivityListing[]; watchlist: UserActivityListing[] }>(`/api/admin/users/${id}/activity`);
}

export async function requirePhoneReverify(id: string) {
  return apiFetch<{ success: boolean }>(`/api/admin/users/${id}/reverify-phone`, { method: "POST" });
}

export async function resetUser2fa(id: string) {
  return apiFetch<{ success: boolean }>(`/api/admin/users/${id}/reset-2fa`, { method: "POST" });
}

export type AdminListingRow = Listing;

/** GET /api/admin/listings?paged=1 — with state (city) and text filters. */
export async function getAdminListingsPage(params: {
  tab: "pending" | "flagged" | "live" | "leased" | "rejected" | "suspended";
  page?: number;
  state?: string;
  q?: string;
}): Promise<Paged<AdminListingRow>> {
  return apiFetch(`/api/admin/listings?${qs({ paged: 1, ...params })}`);
}

export async function getListingStates(): Promise<string[]> {
  return apiFetch("/api/admin/listings-states");
}

/** Removes the listing and refunds every renter still waiting on it. */
export async function takeDownListing(id: string, reason: string) {
  return apiFetch<{ success: boolean; refunded: number; failed: number }>(`/api/admin/listings/${id}/take-down`, {
    method: "POST",
    body: { reason },
  });
}

export interface ReportGroup {
  targetId: string;
  kind: "listing" | "user";
  title: string;
  subtitle: string;
  targetStatus: string;
  reportCount: number;
  latestAt: string;
  reports: {
    id: string;
    reason: string;
    reportedByName: string;
    createdAt: string;
    resolution?: string;
    resolutionNote?: string;
    reviewedByName?: string;
    reviewedAt?: string;
  }[];
}

export async function getReports(kind: "listing" | "user", status: "open" | "reviewed"): Promise<ReportGroup[]> {
  return apiFetch(`/api/admin/reports?${qs({ kind, status })}`);
}

export async function getReportCounts(): Promise<{ listing: number; user: number; total: number }> {
  return apiFetch("/api/admin/reports/counts");
}

export async function resolveReports(
  kind: "listing" | "user",
  targetId: string,
  action: "dismiss" | "take_down_listing" | "suspend_user" | "flag_user",
  note: string
) {
  return apiFetch<{ success: boolean; closed: number; refunded: number }>(
    `/api/admin/reports/${kind}/${targetId}/resolve`,
    { method: "POST", body: { action, note } }
  );
}

export interface LedgerFilters {
  type?: string;
  q?: string;
  from?: string; // YYYY-MM-DD
  to?: string;
}

export async function getLedgerPage(params: LedgerFilters & { page?: number }): Promise<Paged<Transaction>> {
  return apiFetch(`/api/admin/payments/ledger?${qs({ paged: 1, ...params })}`);
}

/** Downloads the ledger as a CSV file (the request needs the login token, so a plain link won't do). */
export async function downloadLedgerCsv(filters: LedgerFilters): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/api/admin/payments/ledger.csv?${qs({ ...filters })}`, {
    headers: { Authorization: `Bearer ${getToken() ?? ""}` },
  });
  if (!res.ok) {
    let message = `Export failed (${res.status})`;
    try {
      message = (await res.json()).error ?? message;
    } catch {}
    throw new ApiError(res.status, message);
  }
  const blob = await res.blob();
  const name = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? "goodneighbour-ledger.csv";
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Asks Paystack about a reference and credits it if it was missed. Safe to repeat. */
export async function recheckPayment(reference: string) {
  return apiFetch<{ success: boolean; alreadyProcessed?: boolean; type?: string; reason?: string }>(
    "/api/admin/payments/recheck",
    { method: "POST", body: { reference } }
  );
}

export async function overrideReleasePayout(id: string, reason: string) {
  return apiFetch<{ success: boolean }>(`/api/admin/payments/occupant-payouts/${id}/override-release`, {
    method: "POST",
    body: { reason },
  });
}

export type AuditLogEntryFull = AuditLogEntry & { body?: Record<string, unknown> };

export async function getAuditLogPage(params: { page?: number; q?: string; from?: string; to?: string }): Promise<Paged<AuditLogEntryFull>> {
  return apiFetch(`/api/admin/audit-log?${qs({ paged: 1, limit: 50, ...params })}`);
}

/** Turns API errors into something a staff member can act on. */
export function staffErrorMessage(err: unknown, fallback = "That didn't work. Try again."): string {
  if (err instanceof ApiError) {
    if (err.message === "2fa_required") return "Your code check has expired. Reload the page and enter a new code.";
    if (err.message === "2fa_setup_required") return "Turn on two-step sign-in under Security first.";
    return err.message;
  }
  return fallback;
}

/* ---------------- Batch 21: revenue ---------------- */

export interface RevenueFigures {
  serviceFees: number;
  homesLet: number;
  commitmentFees: number;
  listingsPaid: number;
  commitmentFeesEstimated: number;
  gross: number;
  incentives: number;
  referrals: number;
  goodwill: number;
  costs: number;
  net: number;
  walletFunding: number;
  withdrawals: number;
}

export interface RevenueReport {
  from: string;
  to: string;
  period: RevenueFigures;
  previous: RevenueFigures;
  months: (RevenueFigures & { month: string })[];
  held: {
    withdrawable: number;
    reusable: number;
    held: number;
    totalUserMoney: number;
    incentivesOwed: number;
    incentivesOwedCount: number;
  };
}

/** GET /api/admin/revenue?from=&to= (YYYY-MM-DD, inclusive, Lagos time) */
export async function getRevenue(from: string, to: string): Promise<RevenueReport> {
  return apiFetch(`/api/admin/revenue?${qs({ from, to })}`);
}

/** Downloads the last 12 months of revenue as a CSV file. */
export async function downloadRevenueCsv(): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/api/admin/revenue.csv`, { headers: { Authorization: `Bearer ${getToken() ?? ""}` } });
  if (!res.ok) throw new ApiError(res.status, `Export failed (${res.status})`);
  const blob = await res.blob();
  const name = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? "goodneighbour-revenue.csv";
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
