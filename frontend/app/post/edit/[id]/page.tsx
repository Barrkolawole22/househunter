// frontend/app/post/edit/[id]/page.tsx
"use client";

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AppScreen } from "@/components/app/AppScreen";
import { RequireAuth } from "@/components/app/RequireAuth";
import { getListing } from "@/lib/api/listings";
import { editListing, addListingPhotos, removeListingPhoto, getMediaStatus, renewListing } from "@/lib/api/post";
import { LockIcon } from "@/components/icons/Icons";
import { BEDROOM_TYPES, BEDROOM_TYPE_LABELS, type BedroomType } from "@/lib/listing-taxonomy";
import { ApiError, resolveUploadUrl } from "@/lib/api-client";
import type { Listing } from "@/lib/types";

function EditListingContent({ id }: { id: string }) {
  const router = useRouter();
  const [listing, setListing] = useState<Listing | null>(null);
  const [loading, setLoading] = useState(true);
  const [bedrooms, setBedrooms] = useState<BedroomType | null>(null);
  const [price, setPrice] = useState("");
  const [agencyFee, setAgencyFee] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [photos, setPhotos] = useState<string[]>([]);
  const [photoBusy, setPhotoBusy] = useState(false);
  // null while loading. The server enforces the lock; this only explains it up front.
  const [galleryUnlocked, setGalleryUnlocked] = useState<boolean | null>(null);

  useEffect(() => {
    getListing(id).then((l) => {
      if (l) {
        setListing(l);
        setPhotos(l.photoUrls ?? []);
        setBedrooms(l.bedrooms);
        setPrice(String(l.price));
        setAgencyFee(l.agencyFee ? String(l.agencyFee) : "");
        setDescription("");
      }
      setLoading(false);
    });
  }, [id]);

  useEffect(() => {
    // If the check fails, keep the "+" available: the server still refuses locked uploads.
    getMediaStatus(id)
      .then((s) => setGalleryUnlocked(s.galleryUnlocked))
      .catch(() => setGalleryUnlocked(true));
  }, [id, photos]);

  const priceNum = Number(price);
  // Rejected listings are still being fixed for review, so they don't use up edits.
  const limited = listing !== null && listing.status !== "rejected";
  const left = listing?.editsLeft ?? 3;
  const locked = limited && left === 0;
  const valid = Boolean(bedrooms) && priceNum > 0 && !locked;

  const handleSave = async () => {
    if (!valid || !bedrooms) return;
    const warning =
      left === 1
        ? "This is your LAST edit. After saving, you won't be able to change these details. Save?"
        : `Saving uses 1 of your ${left} remaining edits. Save?`;
    if (limited && !window.confirm(warning)) return;
    setError(null);
    setSubmitting(true);
    try {
      await editListing(id, {
        bedrooms,
        price: priceNum,
        agencyFee: agencyFee ? Number(agencyFee) : undefined,
        description: description.trim() || undefined,
      });
      setSaved(true);
      setTimeout(() => router.push(`/listings/${id}`), 1200);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't save changes. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddPhotos = async (files: FileList | null) => {
    if (!files?.length) return;
    setPhotoBusy(true);
    setError(null);
    try {
      const res = await addListingPhotos(id, Array.from(files));
      setPhotos(res.photoUrls);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't upload photos. Use JPG/PNG under 10MB.");
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleRemovePhoto = async (index: number) => {
    setPhotoBusy(true);
    setError(null);
    try {
      const res = await removeListingPhoto(id, index);
      setPhotos(res.photoUrls);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't remove that photo.");
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleRenew = async () => {
    setError(null);
    try {
      await renewListing(id);
      setListing((l) => (l ? { ...l, expired: false } : l));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't renew. Try again.");
    }
  };

  if (loading) return null;
  if (!listing) {
    return (
      <AppScreen>
        <div className="px-5 pt-9 text-center text-meta text-muted">
          Listing not found, or it isn&apos;t yours to edit.
        </div>
      </AppScreen>
    );
  }
  if (listing.status === "leased") {
    return (
      <AppScreen>
        <div className="px-5 pt-9 text-center text-meta text-muted">
          This listing has already been leased and can no longer be edited.
        </div>
      </AppScreen>
    );
  }

  return (
    <AppScreen
      cta={
        <div className="pb-safe border-t border-line bg-card/95 px-5 pt-3.5 backdrop-blur-lg">
          <button
            onClick={handleSave}
            disabled={!valid || submitting}
            className="pressable w-full rounded-[var(--radius-control)] bg-primary py-3.5 text-center text-body font-semibold text-on-primary disabled:opacity-40 min-h-[52px] hover:bg-primary-hover"
          >
            {submitting ? "Saving…" : saved ? "Saved ✓" : "Save changes"}
          </button>
        </div>
      }
    >
      <div className="px-5 pt-9">
        <div className="mb-2 font-display text-heading font-semibold tracking-tight">Edit listing</div>
        {listing.status === "rejected" && (
          <div className="mb-3 rounded-2xl bg-amber/12 px-3.5 py-3 text-meta text-ink/70">
            Saving changes moves this back to pending review automatically.
          </div>
        )}
      </div>

      <div className="mx-5 mb-3.5">
        <label className="mb-1.5 block text-meta font-medium text-ink">
          Photos ({photos.length}/12). Changes apply immediately
        </label>
        <div className="grid grid-cols-3 gap-2">
          {photos.map((url, i) => (
            <div key={url} className="relative aspect-square overflow-hidden rounded-xl bg-paper-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={resolveUploadUrl(url)} alt="" className="h-full w-full object-cover" />
              <button
                type="button"
                disabled={photoBusy || photos.length <= 1}
                onClick={() => handleRemovePhoto(i)}
                aria-label="Remove photo"
                className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-ink/70 text-meta leading-none text-white disabled:opacity-30"
              >
                ×
              </button>
            </div>
          ))}
          {galleryUnlocked && photos.length < 12 && (
            <label
              className={`flex aspect-square cursor-pointer items-center justify-center rounded-xl border border-dashed border-line text-heading text-muted ${
                photoBusy ? "opacity-50" : ""
              }`}
            >
              {photoBusy ? "…" : "+"}
              <input
                type="file"
                accept="image/*"
                multiple
                disabled={photoBusy}
                onChange={(e) => {
                  handleAddPhotos(e.target.files);
                  e.target.value = "";
                }}
                className="hidden"
              />
            </label>
          )}
        </div>
        {galleryUnlocked === false && (
          <div className="mt-2.5 rounded-2xl bg-paper-2 p-3.5">
            <div className="mb-1 flex items-center gap-2 text-meta font-semibold">
              <LockIcon size={15} />
              Gallery uploads are locked
            </div>
            <p className="mb-3 text-meta text-muted">
              At the property, pin the location, then take 3 live photos and 1 live video to unlock them.
            </p>
            <Link
              href={`/post/photos?listingId=${encodeURIComponent(id)}`}
              className="pressable block w-full rounded-[var(--radius-control)] bg-primary py-3 text-center text-meta font-semibold text-on-primary hover:bg-primary-hover"
            >
              Open the camera
            </Link>
          </div>
        )}
        {galleryUnlocked && (
          <Link href={`/post/photos?listingId=${encodeURIComponent(id)}`} className="mt-2 block py-2 text-meta font-semibold text-primary">
            Open the camera to add live photos or video
          </Link>
        )}
      </div>

      {listing.inspectionSlots.every((s) => s.taken || s.expired) ? (
        <Link
          href={`/post/availability/${id}`}
          className="mx-5 mb-3.5 flex items-center justify-between rounded-2xl border border-accent bg-accent-soft px-3.5 py-3"
        >
          <span className="text-meta font-semibold text-ink">
            {listing.inspectionSlots.length === 0
              ? "No inspection dates set yet"
              : "All inspection dates have passed"}
            — add new ones
          </span>
          <span className="text-meta font-semibold text-accent-ink">Manage →</span>
        </Link>
      ) : (
        <Link
          href={`/post/availability/${id}`}
          className="mx-5 mb-3.5 flex items-center justify-between rounded-2xl border border-line px-3.5 py-3"
        >
          <span className="text-meta font-medium text-ink/70">Inspection dates</span>
          <span className="text-meta font-semibold text-primary">Manage →</span>
        </Link>
      )}

      <Link
        href={`/post/applicants/${id}`}
        className="mx-5 mb-3.5 flex items-center justify-between rounded-2xl border border-line px-3.5 py-3"
      >
        <span className="text-meta font-medium text-ink/70">Applicants &amp; bookings</span>
        <span className="text-meta font-semibold text-primary">View →</span>
      </Link>

      {listing.expired && (
        <div className="mx-5 mb-3.5 rounded-2xl bg-amber-soft p-3.5">
          <p className="mb-2 text-meta">This listing has expired, so renters can&apos;t find or apply to it.</p>
          <button
            type="button"
            onClick={handleRenew}
            className="pressable w-full rounded-[var(--radius-control)] bg-primary py-3 text-meta font-semibold text-on-primary"
          >
            Still available: keep it listed
          </button>
        </div>
      )}

      {limited && (
        <div className="mx-5 mb-3.5 rounded-2xl bg-amber-soft p-3.5 text-meta">
          {locked
            ? "You've used all 3 edits on this listing. Contact support for more changes."
            : `${left} of 3 edits left. Each saved change to bedrooms, rent, agency fee or description uses one.`}
        </div>
      )}

      <div className="mx-5 mb-3.5 rounded-2xl bg-paper-2 p-3.5">
        <div className="text-caption text-muted">Title and area, set from the location pin</div>
        <div className="text-body font-semibold">{listing.title}</div>
        <div className="text-meta text-muted">{listing.areaTag}</div>
      </div>

      <div className="mx-5 mb-3.5">
        <label className="mb-1.5 block text-meta font-medium text-ink">Bedrooms</label>
        <div className="flex flex-wrap gap-1.5">
          {BEDROOM_TYPES.map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => setBedrooms(type)}
              className={`rounded-full border px-3 py-1.5 text-caption font-medium ${
                bedrooms === type ? "border-blue bg-blue text-white" : "border-line text-ink/70"
              }`}
            >
              {BEDROOM_TYPE_LABELS[type]}
            </button>
          ))}
        </div>
      </div>

      <div className="mx-5 mb-3.5">
        <label className="mb-1.5 block text-meta font-medium text-ink">Annual rent (₦)</label>
        <input
          inputMode="numeric"
          value={price}
          onChange={(e) => setPrice(e.target.value.replace(/\D/g, ""))}
          className="w-full rounded-[var(--radius-control)] border border-line bg-field px-3.5 py-3 text-body outline-none placeholder:text-muted focus:border-primary"
        />
      </div>

      <div className="mx-5 mb-3.5">
        <label className="mb-1.5 block text-meta font-medium text-ink">Agency fee (₦, optional)</label>
        <input
          inputMode="numeric"
          value={agencyFee}
          onChange={(e) => setAgencyFee(e.target.value.replace(/\D/g, ""))}
          className="w-full rounded-[var(--radius-control)] border border-line bg-field px-3.5 py-3 text-body outline-none placeholder:text-muted focus:border-primary"
        />
      </div>

      <div className="mx-5 mb-3.5">
        <label className="mb-1.5 block text-meta font-medium text-ink">
          Description (leave blank to keep current)
        </label>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={4}
          className="w-full resize-none rounded-2xl border border-line bg-card px-3.5 py-3 text-meta outline-none"
        />
      </div>

      {error && (
        <div className="mx-5 mb-4 rounded-[var(--radius-control)] bg-red-soft px-4 py-3 text-meta text-red">{error}</div>
      )}
    </AppScreen>
  );
}

export default function EditListingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <RequireAuth>
      <EditListingContent id={id} />
    </RequireAuth>
  );
}
