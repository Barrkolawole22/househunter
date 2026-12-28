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

const q = (listingId?: string | null) => (listingId ? `?listingId=${encodeURIComponent(listingId)}` : "");

export interface MediaStatus {
  serverNow: number;
  pin: { lat: number; lng: number } | null;
  photos: { url: string; source: "live" | "uploaded" }[];
  liveVideo: boolean;
  uploadedVideo: boolean;
  counts: { photos: number; videos: number };
  galleryUnlocked: boolean;
  videoEnabled: boolean;
  rules: {
    maxDistanceMeters: number;
    maxAccuracyMeters: number;
    minLivePhotos: number;
    maxPhotos: number;
    maxVideoSeconds: number;
  };
}

/** GET /api/post/media: the staged draft, or one of your listings. */
export async function getMediaStatus(listingId?: string | null): Promise<MediaStatus> {
  return apiFetch(`/api/post/media${q(listingId)}`);
}

/** POST /api/post/media/live. The server reads the text fields first, so the file goes last. */
export async function uploadLiveCapture(
  blob: Blob,
  fields: Record<string, string | number | undefined>
): Promise<{ success: boolean }> {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) if (value !== undefined) form.append(key, String(value));
  const ext = blob.type.includes("mp4") ? "mp4" : blob.type.includes("webm") ? "webm" : "jpg";
  form.append("file", blob, `capture.${ext}`);
  return apiUpload("/api/post/media/live", form);
}

/** POST /api/post/video: a gallery video, allowed once the live media is in. */
export async function uploadGalleryVideo(file: File, listingId?: string | null): Promise<{ success: boolean }> {
  const form = new FormData();
  form.append("video", file, file.name || "video.mp4");
  return apiUpload(`/api/post/video${q(listingId)}`, form);
}

export async function removeGalleryVideo(listingId?: string | null): Promise<{ success: boolean }> {
  return apiFetch(`/api/post/video${q(listingId)}`, { method: "DELETE" });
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

/** POST /api/post/location: the live pin, taken at the property. */
export async function confirmPinLocation(pin: {
  lat: number;
  lng: number;
  accuracyMeters: number;
  capturedAt: number;
  listingId?: string;
}): Promise<{ success: boolean; accuracyMeters: number }> {
  return apiFetch("/api/post/location", { method: "POST", body: pin });
}

/** POST /api/post/tenancy-agreement — multipart file upload. */
export async function uploadTenancyAgreement(file: Blob): Promise<{ success: boolean; url: string }> {
  const form = new FormData();
  form.append("file", file, file instanceof File ? file.name : "tenancy-agreement");
  return apiUpload("/api/post/tenancy-agreement", form);
}

/** GET /api/post/address: the area the staged pin resolves to. */
export async function getPinAddress(): Promise<{ areaTag: string }> {
  return apiFetch("/api/post/address");
}

/** POST /api/post/:listingId/renew: still available, keep it listed. */
export async function renewListing(listingId: string): Promise<{ success: boolean }> {
  return apiFetch(`/api/post/${listingId}/renew`, { method: "POST" });
}

export interface ListingDetailsInput {
  price: number;
  agencyFee?: number;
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
  updates: Partial<Pick<ListingDetailsInput, "price" | "agencyFee" | "bedrooms" | "description" | "tags">>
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
