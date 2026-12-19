"use client";

import { useRef, useState } from "react";
import { StepProgress } from "@/components/ui/StepProgress";
import { useRouter } from "next/navigation";
import { AppScreen } from "@/components/app/AppScreen";
import { RequireAuth } from "@/components/app/RequireAuth";
import { uploadListingPhotos, removeStagedPhoto, getPostOptions } from "@/lib/api/post";
import { UploadIcon, CameraIcon, WarningIcon } from "@/components/icons/Icons";
import { resolveUploadUrl } from "@/lib/api-client";

const MIN_PHOTOS = 1;
const MAX_PHOTOS = 8;

function PostPhotosPage() {
  const router = useRouter();
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFilesPicked = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList).slice(0, MAX_PHOTOS - photoUrls.length);
    if (files.length === 0) return;
    setError(null);
    setUploading(true);
    try {
      const res = await uploadListingPhotos(files);
      setPhotoUrls(res.photoUrls);
    } catch {
      setError("Couldn't upload one or more photos. Try again.");
    } finally {
      setUploading(false);
    }
  };

  const handleRemove = async (index: number) => {
    const res = await removeStagedPhoto(index);
    setPhotoUrls(res.photoUrls);
  };

  const handleContinue = async () => {
    if (photoUrls.length < MIN_PHOTOS) return;
    setSubmitting(true);
    // The optional video step comes next, but only on servers that can take video.
    // If the check fails, go straight on: video is optional, so nothing is lost.
    const videoEnabled = await getPostOptions()
      .then((o) => o.videoEnabled)
      .catch(() => false);
    router.push(videoEnabled ? "/post/video" : "/post/tenancy");
  };

  return (
    <AppScreen
      cta={
        <div className="pb-safe border-t border-line bg-card/95 px-5 pt-3.5 backdrop-blur-lg">
          <button
            onClick={handleContinue}
            disabled={submitting || photoUrls.length < MIN_PHOTOS}
            className="pressable w-full rounded-[var(--radius-control)] bg-primary py-3.5 text-center text-body font-semibold text-on-primary disabled:opacity-60 min-h-[52px] hover:bg-primary-hover"
          >
            {photoUrls.length < MIN_PHOTOS
              ? "Add at least one photo to continue"
              : submitting
                ? "Continuing…"
                : "Continue"}
          </button>
        </div>
      }
    >
      <div className="px-5 pt-5">
        <StepProgress step={1} total={5} />
        <div className="mb-2 font-display text-heading font-semibold tracking-tight">Add photos of the place</div>
        <div className="mb-5 text-body leading-relaxed text-muted">
          Clear, well-lit photos of every room. This is what renters see first — the first
          photo becomes the cover image on your listing.
        </div>
      </div>

      <div className="mx-5 mb-3 grid grid-cols-3 gap-2.5">
        {photoUrls.map((url, i) => (
          <div key={url} className="relative aspect-square overflow-hidden rounded-xl bg-paper-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={resolveUploadUrl(url)} alt={`Listing photo ${i + 1}`} className="h-full w-full object-cover" />
            {i === 0 && (
              <div className="absolute left-1 top-1 rounded-md bg-black/60 px-1.5 py-0.5 text-caption font-semibold text-white">
                COVER
              </div>
            )}
            <button
              onClick={() => handleRemove(i)}
              className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-caption font-bold text-white"
            >
              ×
            </button>
          </div>
        ))}

        {photoUrls.length < MAX_PHOTOS && (
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="flex aspect-square flex-col items-center justify-center gap-1.5 rounded-xl border-[1.5px] border-dashed border-ink/25 disabled:opacity-60"
          >
            {uploading ? (
              <div className="text-caption text-muted">Uploading…</div>
            ) : (
              <>
                <UploadIcon size={16} className="text-muted" />
                <div className="text-caption font-medium text-muted">Add photo</div>
              </>
            )}
          </button>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          capture="environment"
          className="hidden"
          onChange={(e) => handleFilesPicked(e.target.files)}
        />
      </div>

      {error && (
        <div className="mx-5 mb-3.5 flex items-center gap-2 rounded-2xl bg-red-soft px-3.5 py-3 text-meta text-red">
          <WarningIcon size={14} />
          {error}
        </div>
      )}

      <div className="mx-5 rounded-2xl bg-paper px-3.5 py-3 text-caption leading-relaxed text-muted">
        <CameraIcon size={14} className="mb-1 inline" /> Up to {MAX_PHOTOS} photos. JPEG or PNG, max
        10MB each.
      </div>
    </AppScreen>
  );
}

export default function PostPhotosPageWrapper() {
  return (
    <RequireAuth>
      <PostPhotosPage />
    </RequireAuth>
  );
}
