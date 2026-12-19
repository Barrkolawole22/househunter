import { apiFetch, apiUpload } from "@/lib/api-client";
import type { Application, ApplicationStatus } from "@/lib/types";

/** GET /api/applications/:id */
export async function getApplication(id: string): Promise<Application | null> {
  try {
    return await apiFetch<Application>(`/api/applications/${id}`);
  } catch {
    return null;
  }
}

/** POST /api/applications/:id/evidence — multipart upload for Tier 1 dispute evidence;
 *  returns a URL to pass into confirmInspectionOutcome's evidenceUrls. */
export async function uploadEvidenceFile(id: string, file: Blob): Promise<{ success: boolean; url: string }> {
  const form = new FormData();
  form.append("file", file, file instanceof File ? file.name : "evidence.jpg");
  return apiUpload(`/api/applications/${id}/evidence`, form);
}

/** POST /api/applications/:id/confirm-outcome { proceed, reason?, evidenceUrls? } */
export async function confirmInspectionOutcome(
  id: string,
  payload: { proceed: boolean; reason?: string; evidenceUrls?: string[] }
): Promise<{ success: boolean; resultingStatus: ApplicationStatus }> {
  return apiFetch(`/api/applications/${id}/confirm-outcome`, { method: "POST", body: payload });
}

/** POST /api/applications/:id/accept — call after payBalance() succeeds. */
export async function acceptListing(
  id: string
): Promise<{ success: boolean; listingStatus: string }> {
  return apiFetch(`/api/applications/${id}/accept`, { method: "POST" });
}

/** POST /api/applications/:applicantId/occupant-confirm { showedUp, complaint?, note? } */
export async function submitOccupantConfirmation(
  applicantId: string,
  payload: { showedUp: "yes" | "no" | "rescheduled"; complaint?: boolean; note?: string }
): Promise<{ success: boolean }> {
  return apiFetch(`/api/applications/${applicantId}/occupant-confirm`, {
    method: "POST",
    body: payload,
  });
}

/** POST /api/applications/:id/confirm-handover { landlordIntro, handoverSupport } — the
 *  accepting renter's confirmations that release the occupant's incentive payout. */
export async function confirmHandover(
  id: string,
  payload: { landlordIntro: boolean; handoverSupport: boolean }
): Promise<{ success: boolean; status: "held" | "payable" }> {
  return apiFetch(`/api/applications/${id}/confirm-handover`, { method: "POST", body: payload });
}

export interface OccupantPayoutSummary {
  id: string;
  applicationId: string;
  listingTitle: string;
  amount: number;
  landlordIntroConfirmed: boolean;
  handoverSupportConfirmed: boolean;
  status: "held" | "payable" | "paid";
  appealStatus: "none" | "pending" | "resolved";
}

/** GET /api/applications/payouts — the logged-in occupant's own incentive payouts. */
export async function getMyPayouts(): Promise<OccupantPayoutSummary[]> {
  return apiFetch("/api/applications/payouts");
}

/** POST /api/applications/:id/appeal-payout { note } — flag a stuck payout for admin review. */
export async function appealPayout(id: string, note: string): Promise<{ success: boolean }> {
  return apiFetch(`/api/applications/${id}/appeal-payout`, { method: "POST", body: { note } });
}
