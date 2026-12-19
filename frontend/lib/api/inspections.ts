import { apiFetch } from "@/lib/api-client";

export interface InspectionContext {
  applicationId: string;
  listingId: string;
  listingTitle: string;
  slotLabel: string;
  party: "poster" | "applicant";
  otherPartyFirstName: string;
  /** Only sent to the applicant — the pinned address they judge against the map. */
  address?: string;
  alreadySubmitted: boolean;
}

export interface PosterFeedback {
  showedUp: boolean;
  hasComplaint: boolean;
  complaint?: string;
  applicantDecision: "taking_it" | "undecided" | "not_taking_it";
  hasReservations: boolean;
  reservations?: string;
  rating?: number;
}

export interface ApplicantFeedback {
  showedUp: boolean;
  addressCorrect: boolean;
  mismatchReason?: string;
  evidenceUrls?: string[];
  hasReservations: boolean;
  reservations?: string;
  rating?: number;
}

/** GET /api/inspections/:applicationId */
export function getInspection(applicationId: string): Promise<InspectionContext> {
  return apiFetch(`/api/inspections/${applicationId}`);
}

/** POST /api/inspections/:applicationId/feedback — body depends on party. */
export function submitInspectionFeedback(
  applicationId: string,
  payload: PosterFeedback | ApplicantFeedback
): Promise<{ success: boolean }> {
  return apiFetch(`/api/inspections/${applicationId}/feedback`, { method: "POST", body: payload });
}

/** POST /api/inspections/:applicationId/unavailable — poster can't make the slot. */
export function reportUnavailable(
  applicationId: string,
  note?: string
): Promise<{ success: boolean; unavailableCount: number; message: string }> {
  return apiFetch(`/api/inspections/${applicationId}/unavailable`, { method: "POST", body: { note } });
}
