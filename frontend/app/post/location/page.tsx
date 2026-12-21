"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { StepProgress } from "@/components/ui/StepProgress";
import { AppScreen } from "@/components/app/AppScreen";
import { RequireAuth } from "@/components/app/RequireAuth";
import { RealMap } from "@/components/app/RealMap";
import { confirmPinLocation, getMediaStatus } from "@/lib/api/post";
import { getFix, type Fix } from "@/lib/geo";
import { PinIcon, WarningIcon, CrosshairIcon } from "@/components/icons/Icons";

const MAX_ACCURACY = 100; // the server enforces the same figure

function PostLocationPage() {
  const router = useRouter();
  const listingId = useSearchParams().get("listingId") ?? undefined;
  const [fix, setFix] = useState<Fix | null>(null);
  const [takenAt, setTakenAt] = useState(0);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const good = Boolean(fix && fix.accuracy <= MAX_ACCURACY);

  const locate = async () => {
    setError("");
    setBusy("Getting your location…");
    try {
      const next = await getFix(MAX_ACCURACY);
      setFix(next);
      setTakenAt(performance.now());
      if (next.accuracy > MAX_ACCURACY) {
        setError(`Only accurate to ${Math.round(next.accuracy)} m. Move near a window or outside and try again.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't get your location.");
    } finally {
      setBusy("");
    }
  };

  const confirm = async () => {
    if (!fix || !good) return;
    setError("");
    setBusy("Saving the pin…");
    try {
      // The server's clock, so a wrong phone clock doesn't get the pin rejected.
      const sentAt = performance.now();
      const { serverNow } = await getMediaStatus(listingId);
      await confirmPinLocation({
        lat: fix.lat,
        lng: fix.lng,
        accuracyMeters: fix.accuracy,
        capturedAt: Math.round(serverNow - (sentAt - takenAt)),
        listingId,
      });
      router.push(listingId ? `/post/photos?listingId=${encodeURIComponent(listingId)}` : "/post/photos");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save the pin.");
      setBusy("");
    }
  };

  return (
    <AppScreen
      cta={
        <div className="pb-safe border-t border-line bg-card/95 px-5 pt-3.5 backdrop-blur-lg">
          <button
            onClick={good ? confirm : locate}
            disabled={Boolean(busy)}
            className="pressable min-h-[52px] w-full rounded-[var(--radius-control)] bg-primary py-3.5 text-body font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-60"
          >
            {busy || (good ? "Confirm this pin" : "I'm at the property, get my location")}
          </button>
          {good && !busy && (
            <button onClick={locate} className="mt-1 min-h-11 w-full text-body font-medium text-primary">
              Try again
            </button>
          )}
        </div>
      }
    >
      <div className="px-5 pt-5">
        {!listingId && <StepProgress step={1} total={5} />}
        <h1 className="mb-2 font-display text-heading font-semibold tracking-tight">Pin the property</h1>
        <p className="mb-5 text-body leading-relaxed text-muted">
          Do this while you&apos;re there. Your photos and video must be taken within 150 m of this pin, and it can&apos;t be
          moved once the listing is created.
        </p>
      </div>

      {error && (
        <p role="alert" className="mx-5 mb-4 flex gap-2 rounded-[var(--radius-control)] bg-red-soft p-3 text-meta text-red">
          <WarningIcon size={16} className="mt-0.5 flex-shrink-0" />
          {error}
        </p>
      )}

      {fix && good ? (
        <div className="relative mx-5 mb-4">
          <RealMap lat={fix.lat} lng={fix.lng} heightClassName="h-[260px]" />
          <div className="absolute bottom-3 left-3 z-[1000] flex items-center gap-1 rounded-lg bg-white/90 px-2.5 py-1.5 text-caption text-black">
            <PinIcon size={11} />
            Accurate to about {Math.round(fix.accuracy)} m
          </div>
        </div>
      ) : (
        <div className="mx-5 mb-4 flex h-[220px] items-center justify-center rounded-2xl bg-paper">
          <CrosshairIcon size={30} className="text-muted" />
        </div>
      )}

      <p className="mx-5 mb-6 text-meta text-muted">
        Renters see the pin only after paying the viewing deposit. The location stamped on each photo and video is seen by
        our team only.
      </p>
    </AppScreen>
  );
}

export default function PostLocationPageWrapper() {
  return (
    <RequireAuth>
      <Suspense fallback={null}>
        <PostLocationPage />
      </Suspense>
    </RequireAuth>
  );
}
