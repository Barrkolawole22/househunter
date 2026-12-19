import { apiFetch, apiUpload } from "@/lib/api-client";
import type { BedroomType } from "@/lib/listing-taxonomy";
import type { Listing } from "@/lib/types";

/** POST /api/post/consent { agreedItems } */
export async function submitOnboardingConsent(agreedItems: string[]): Promise<{ success: boolean }> {
  return apiFetch("/api/post/consent", { method: "POST", body: { agreedItems } });
}

/** POST /api/post/nin — multipart: `nin` field + `selfie` file part. */
export async function submitNinVerification(
  ninNumber: string,
  selfieBlob: Blob
): Promise<{ success: boolean; status: "pending" | "passed" | "failed"; matchedName?: string }> {
  const form = new FormData();
  form.append("nin", ninNumber);
  form.append("selfie", selfieBlob, "selfie.jpg");
  return apiUpload("/api/post/nin", form);
}

/** POST /api/post/video: multipart video blob, sent on to Cloudflare Stream. Optional
 *  step between photos and the tenancy agreement; uploading again replaces the video. */
export async function uploadIntroVideo(
  blob: Blob
): Promise<{ success: boolean; url: string; durationLabel?: string }> {
  const form = new FormData();
  form.append("video", blob, blob instanceof File && blob.name ? blob.name : "walkthrough.webm");
  return apiUpload("/api/post/video", form);
}

/** DELETE /api/post/video: drop the draft video. */
export async function removeIntroVideo(): Promise<{ success: boolean }> {
  return apiFetch("/api/post/video", { method: "DELETE" });
}

/** GET /api/post/options: whether this server can take video uploads. */
export async function getPostOptions(): Promise<{ videoEnabled: boolean }> {
  return apiFetch("/api/post/options");
}

/** POST /api/post/photos — multipart, one or more image files in one call. */
export async function uploadListingPhotos(files: File[]): Promise<{ success: boolean; photoUrls: string[] }> {
  const form = new FormData();
  for (const file of files) form.append("file", file, file.name);
  return apiUpload("/api/post/photos", form);
}

/** DELETE /api/post/photos/:index — remove one staged photo before the listing exists. */
export async function removeStagedPhoto(index: number): Promise<{ success: boolean; photoUrls: string[] }> {
  return apiFetch(`/api/post/photos/${index}`, { method: "DELETE" });
}

/** POST /api/post/location { lat, lng, accuracyMeters } */
export async function confirmPinLocation(
  lat: number,
  lng: number,
  accuracyMeters?: number
): Promise<{ success: boolean; accuracyMeters: number }> {
  return apiFetch("/api/post/location", { method: "POST", body: { lat, lng, accuracyMeters } });
}

/** POST /api/post/location/manual { state, lga? } */
export async function confirmManualLocation(state: string, lga?: string): Promise<{ success: boolean }> {
  return apiFetch("/api/post/location/manual", { method: "POST", body: { state, lga } });
}

/** POST /api/post/tenancy-agreement — multipart file upload. */
export async function uploadTenancyAgreement(file: Blob): Promise<{ success: boolean; url: string }> {
  const form = new FormData();
  form.append("file", file, file instanceof File ? file.name : "tenancy-agreement");
  return apiUpload("/api/post/tenancy-agreement", form);
}

export interface ListingDetailsInput {
  title: string;
  price: number;
  agencyFee?: number;
  areaTag: string;
  bedrooms: BedroomType;
  description: string;
  tags: string[];
}

/** POST /api/post/details — creates the draft listing record. */
export async function submitListingDetails(
  details: ListingDetailsInput
): Promise<{ success: boolean; listingId: string }> {
  return apiFetch("/api/post/details", { method: "POST", body: details });
}

/** POST /api/post/:listingId/inspection-slots { slots } — each entry is an ISO
 *  datetime string (from a real date+time picker); the backend derives the display
 *  label and rejects anything not in the future. */
export async function setInspectionSlots(
  listingId: string,
  slots: string[],
  append = false
): Promise<{ success: boolean }> {
  // Booked slots are always kept by the backend. `append` also keeps existing open
  // slots instead of replacing them.
  return apiFetch(`/api/post/${listingId}/inspection-slots`, { method: "POST", body: { slots, append } });
}

/** POST /api/post/:listingId/commitment-fee — returns a Paystack checkout URL;
 *  the wallet/listing state itself only updates once Paystack's webhook fires. */
export async function payCommitmentFee(
  listingId: string
): Promise<{ success: boolean; authorizationUrl: string; reference: string }> {
  return apiFetch(`/api/post/${listingId}/commitment-fee`, { method: "POST" });
}

/** POST /api/post/:listingId/submit — moves the draft into pending_review. */
export async function submitListingForReview(listingId: string): Promise<{ success: boolean }> {
  return apiFetch(`/api/post/${listingId}/submit`, { method: "POST" });
}

/** GET /api/post/my-listings — every listing the current occupant has posted. */
export async function getMyListings(): Promise<Listing[]> {
  return apiFetch("/api/post/my-listings");
}

/** PATCH /api/post/:listingId — edit an existing listing's core details. Editing a
 *  rejected listing moves it back to pending_review automatically. */
export async function editListing(
  listingId: string,
  updates: Partial<Pick<ListingDetailsInput, "title" | "price" | "agencyFee" | "areaTag" | "bedrooms" | "description" | "tags">>
): Promise<{ success: boolean }> {
  return apiFetch(`/api/post/${listingId}`, { method: "PATCH", body: updates });
}

/** POST /api/post/:listingId/photos — add photos to an existing listing (edit flow). */
export async function addListingPhotos(
  listingId: string,
  files: File[]
): Promise<{ success: boolean; photoUrls: string[] }> {
  const form = new FormData();
  files.forEach((f) => form.append("photos", f));
  return apiUpload(`/api/post/${listingId}/photos`, form);
}

/** DELETE /api/post/:listingId/photos/:index — remove one photo (at least one must remain). */
export async function removeListingPhoto(
  listingId: string,
  index: number
): Promise<{ success: boolean; photoUrls: string[] }> {
  return apiFetch(`/api/post/${listingId}/photos/${index}`, { method: "DELETE" });
}
