import { apiFetch } from "@/lib/api-client";

export interface MyApplication {
  applicationId: string;
  listingId: string;
  listingTitle: string;
  listingStatus: string;
  photoUrl: string | null;
  location: string;
  posterName: string;
  status: string;
  slotLabel: string;
  slotDatetime: string | null;
  depositAmount: number;
  appliedAt: string;
}

export interface ListingApplicant {
  applicationId: string;
  applicantNumber: number;
  name: string;
  verification: "nin" | "email" | "phone";
  rating: number | null;
  ratingCount: number;
  status: string;
  slotLabel: string;
  slotDatetime: string | null;
  appliedAt: string;
}

export interface WalletTransactionRow {
  id: string;
  type: string;
  listingId: string | null;
  listingTitle: string;
  applicationId: string | null;
  amount: number; // negative = debit, positive = credit
  createdAt: string;
}

/** GET /api/activity/applications — listings this user has applied to. */
export function getMyApplications(): Promise<{ applications: MyApplication[] }> {
  return apiFetch("/api/activity/applications");
}

/** GET /api/activity/listings/:listingId/applicants — poster only. */
export function getListingApplicants(
  listingId: string
): Promise<{ listingId: string; listingTitle: string; applicants: ListingApplicant[] }> {
  return apiFetch(`/api/activity/listings/${listingId}/applicants`);
}

/** GET /api/wallet/transactions — this user's own statement. */
export function getMyTransactions(): Promise<{ transactions: WalletTransactionRow[] }> {
  return apiFetch("/api/wallet/transactions");
}
