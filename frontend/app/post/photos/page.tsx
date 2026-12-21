"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { StepProgress } from "@/components/ui/StepProgress";
import { AppScreen } from "@/components/app/AppScreen";
import { RequireAuth } from "@/components/app/RequireAuth";
import { LiveCapture } from "@/components/app/LiveCapture";
import {
  addListingPhotos,
  getMediaStatus,
  removeGalleryVideo,
  removeListingPhoto,
  removeStagedPhoto,
  uploadGalleryVideo,
  uploadListingPhotos,
  type MediaStatus,
} from "@/lib/api/post";
import { LockIcon, UploadIcon } from "@/components/icons/Icons";
import { resolveUploadUrl } from "@/lib/api-client";

const PRIMARY =
  "pressable block w-full rounded-[var(--radius-control)] bg-primary py-3.5 text-center text-body font-semibold text-on-primary disabled:opacity-60 min-h-[52px] hover:bg-primary-hover";

function MediaScreen() {
  const router = useRouter();
  const listingId = useSearchParams().get("listingId");
  const [status, setStatus] = useState<MediaStatus | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const photoInput = useRef<HTMLInputElement | null>(null);
  const videoInput = useRef<HTMLInputElement | null>(null);

  const load = useCallback(
    () =>
      getMediaStatus(listingId)
        .then(setStatus)
        .catch((err) => setError(err instanceof Error ? err.message : "Couldn't load your photos.")),
    [listingId]
  );
  useEffect(() => {
    void load();
  }, [load]);

  const run = async (action: () => Promise<unknown>) => {
    setError("");
    setBusy(true);
    try {
      await action();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const addPhotos = (list: FileList | null) => {
    if (!list?.length || !status) return;
    const files = Array.from(list).slice(0, status.rules.maxPhotos - status.photos.length);
    if (files.length) void run(() => (listingId ? addListingPhotos(listingId, files) : uploadListingPhotos(files)));
  };

  const ready = Boolean(status?.galleryUnlocked);

  return (
    <AppScreen
      cta={
        <div className="pb-safe border-t border-line bg-card/95 px-5 pt-3.5 backdrop-blur-lg">
          <button
            onClick={() => (listingId ? router.back() : router.push("/post/tenancy"))}
            disabled={!ready}
            className={PRIMARY}
          >
            {ready ? (listingId ? "Done" : "Continue") : "Take 3 photos and 1 video to continue"}
          </button>
        </div>
      }
    >
      <div className="px-5 pt-5">
        {!listingId && <StepProgress step={2} total={5} />}
        <h1 className="mb-2 font-display text-heading font-semibold tracking-tight">Record the place</h1>
        <p className="mb-4 text-body leading-relaxed text-muted">
          Use this camera while you&apos;re at the property: at least 3 photos and a short walk-through video.
        </p>
      </div>

      {error && (
        <p role="alert" className="mx-5 mb-3 rounded-[var(--radius-control)] bg-red-soft p-3 text-meta text-red">
          {error}
        </p>
      )}

      {status && !status.pin && (
        <div className="mx-5">
          <p className="mb-3 text-body">First pin the property&apos;s location. You need to be there.</p>
          <Link href={listingId ? `/post/location?listingId=${encodeURIComponent(listingId)}` : "/post/location"} className={PRIMARY}>
            Pin the location
          </Link>
        </div>
      )}

      {status?.pin && (
        <>
          <p className="mx-5 mb-3 text-meta font-semibold" aria-live="polite">
            Live photos {Math.min(status.counts.photos, status.rules.minLivePhotos)} of {status.rules.minLivePhotos}, live video{" "}
            {status.counts.videos} of 1
          </p>
          {!status.videoEnabled && (
            <p className="mx-5 mb-3 text-meta text-red">Video uploads are unavailable right now, so listings can&apos;t be submitted yet.</p>
          )}
          <LiveCapture status={status} listingId={listingId} onSaved={load} />

          {status.photos.length > 0 && (
            <div className="mx-5 mb-4 grid grid-cols-3 gap-2.5">
              {status.photos.map((photo, i) => (
                <div key={photo.url} className="relative aspect-square overflow-hidden rounded-xl bg-paper-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={resolveUploadUrl(photo.url)} alt={`Listing photo ${i + 1}`} className="h-full w-full object-cover" />
                  <span className="absolute bottom-1 left-1 rounded-md bg-black/65 px-1.5 py-0.5 text-caption font-semibold text-white">
                    {photo.source === "live" ? "Live" : "Uploaded"}
                  </span>
                  <button
                    onClick={() => run(() => (listingId ? removeListingPhoto(listingId, i) : removeStagedPhoto(i)))}
                    disabled={busy}
                    aria-label={`Remove photo ${i + 1}`}
                    className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-black/65 text-body font-bold text-white"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="mx-5 mb-6 border-t border-line pt-4">
            <h2 className="mb-1 flex items-center gap-2 text-body font-semibold">
              {ready ? <UploadIcon size={15} /> : <LockIcon size={15} />}
              From your gallery
            </h2>
            <p className="mb-3 text-meta text-muted">
              {ready ? "Optional extras. They're marked as uploaded." : "Unlocks after 3 live photos and 1 live video."}
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                onClick={() => photoInput.current?.click()}
                disabled={!ready || busy || status.photos.length >= status.rules.maxPhotos}
                className="min-h-[48px] rounded-[var(--radius-control)] border border-line bg-field text-meta font-medium disabled:opacity-50"
              >
                Add photos
              </button>
              <button
                onClick={() => videoInput.current?.click()}
                disabled={!ready || busy || !status.videoEnabled}
                className="min-h-[48px] rounded-[var(--radius-control)] border border-line bg-field text-meta font-medium disabled:opacity-50"
              >
                {status.uploadedVideo ? "Replace video" : "Add a video"}
              </button>
            </div>
            {status.uploadedVideo && (
              <button onClick={() => run(() => removeGalleryVideo(listingId))} disabled={busy} className="mt-1 min-h-11 text-meta font-medium text-red">
                Remove uploaded video
              </button>
            )}
            {busy && <p className="mt-2 text-meta text-muted">Working…</p>}
            <input
              ref={photoInput}
              type="file"
              accept="image/jpeg,image/png"
              multiple
              className="hidden"
              onChange={(e) => {
                addPhotos(e.target.files);
                e.target.value = "";
              }}
            />
            <input
              ref={videoInput}
              type="file"
              accept="video/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                if (file.size > 80 * 1024 * 1024) setError("That video is over 80 MB. Choose a shorter one.");
                else void run(() => uploadGalleryVideo(file, listingId));
              }}
            />
          </div>
        </>
      )}
    </AppScreen>
  );
}

export default function PostPhotosPage() {
  return (
    <RequireAuth>
      <Suspense fallback={null}>
        <MediaScreen />
      </Suspense>
    </RequireAuth>
  );
}
