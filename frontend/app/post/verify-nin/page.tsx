// frontend/app/post/verify-nin/page.tsx
"use client";

import { Suspense, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AppScreen } from "@/components/app/AppScreen";
import { submitNinVerification } from "@/lib/api/post";
import { CameraIcon, CheckIcon, RefreshIcon, WarningIcon } from "@/components/icons/Icons";
import { RequireAuth } from "@/components/app/RequireAuth";

type CameraState = "idle" | "requesting" | "live" | "captured" | "denied" | "unsupported";

// Standalone "Get verified" flow — no longer part of the numbered post-listing steps.
// NIN verification is an optional post-publish upgrade (earns the "Verified" badge and
// priority visibility), not a precondition for publishing. Reachable from the profile
// page and from the post-submitted confirmation screen, both of which pass ?redirect=
// so this lands back wherever it was launched from.
function VerifyNinContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirect = searchParams.get("redirect") ?? "/profile";

  const [ninNumber, setNinNumber] = useState("");
  const [cameraState, setCameraState] = useState<CameraState>("idle");
  const [selfieDataUrl, setSelfieDataUrl] = useState<string | null>(null);
  const [selfieBlob, setSelfieBlob] = useState<Blob | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ status: "pending" | "passed" | "failed"; matchedName?: string } | null>(
    null
  );

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const startCamera = async () => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setCameraState("unsupported");
      return;
    }
    setCameraState("requesting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 640 } },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCameraState("live");
    } catch {
      setCameraState("denied");
    }
  };

  const captureSelfie = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 640;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    setSelfieDataUrl(canvas.toDataURL("image/jpeg", 0.85));
    canvas.toBlob((blob) => blob && setSelfieBlob(blob), "image/jpeg", 0.85);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraState("captured");
  };

  const retake = () => {
    setSelfieDataUrl(null);
    setSelfieBlob(null);
    setCameraState("idle");
  };

  const handleContinue = async () => {
    if (!selfieBlob || !ninNumber.trim()) return;
    setSubmitting(true);
    try {
      const res = await submitNinVerification(ninNumber.trim(), selfieBlob);
      setResult({ status: res.status, matchedName: res.matchedName });
      // Only "passed" leaves this screen. "pending" must NOT navigate away — nothing
      // downstream treats a pending check as verified, so there's nothing to continue
      // to yet; the person should see the pending state and try again shortly.
      if (res.status === "passed") {
        router.push(redirect);
      }
    } catch {
      setResult({ status: "failed" });
    } finally {
      setSubmitting(false);
    }
  };

  const ninValid = /^\d{11}$/.test(ninNumber.trim());

  return (
    <AppScreen
      cta={
        <div className="pb-safe border-t border-line bg-card/95 px-5 pt-3.5 backdrop-blur-lg">
          <button
            onClick={handleContinue}
            disabled={!ninValid || !selfieBlob || submitting}
            className="pressable w-full rounded-[var(--radius-control)] bg-primary py-3.5 text-center text-body font-semibold text-on-primary disabled:opacity-40 min-h-[52px] hover:bg-primary-hover"
          >
            {submitting ? "Verifying…" : "Verify"}
          </button>
        </div>
      }
    >
      <div className="px-5 pt-9">
        <div className="mb-2 font-display text-heading font-semibold tracking-tight">Get verified</div>
        <div className="mb-5 text-body leading-relaxed text-muted">
          Enter your NIN and take a quick selfie. Verified posters get a badge on every
          listing and show up higher in search — this is optional and doesn&apos;t affect
          listings you&apos;ve already published.
        </div>
      </div>

      <div className="mx-5 mb-4">
        <label className="mb-1.5 block text-meta font-medium text-ink">
          National Identification Number (NIN)
        </label>
        <input
          name="ninNumber"
          value={ninNumber}
          onChange={(e) => setNinNumber(e.target.value.replace(/\D/g, "").slice(0, 11))}
          placeholder="11-digit NIN"
          inputMode="numeric"
          className="w-full rounded-[var(--radius-control)] border border-line bg-field px-3.5 py-3 text-body outline-none placeholder:text-muted focus:border-primary"
        />
      </div>

      <div className="relative mx-5 mb-3 h-[220px] overflow-hidden rounded-2xl bg-blue-deep">
        {selfieDataUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={selfieDataUrl} alt="Captured selfie" className="h-full w-full object-cover" />
        ) : (
          <video ref={videoRef} muted playsInline className="h-full w-full object-cover" />
        )}
        <canvas ref={canvasRef} className="hidden" />

        {(cameraState === "idle" || cameraState === "requesting") && !selfieDataUrl && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 p-4 text-center">
            <CameraIcon size={26} className="text-white/70" />
            <div className="text-caption leading-relaxed text-white/70">
              {cameraState === "requesting" ? "Requesting camera access…" : "Selfie preview will appear here"}
            </div>
          </div>
        )}

        {(cameraState === "denied" || cameraState === "unsupported") && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center">
            <WarningIcon size={22} className="text-accent-ink" />
            <div className="text-caption leading-relaxed text-white/80">
              {cameraState === "unsupported"
                ? "Camera capture isn't supported in this browser."
                : "Camera access was denied — enable it in your browser settings to continue."}
            </div>
          </div>
        )}
      </div>

      <div className="mb-[18px] px-5">
        {selfieDataUrl ? (
          <button
            onClick={retake}
            className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-line py-2.5 text-meta font-medium text-ink/70"
          >
            <RefreshIcon size={14} />
            Retake selfie
          </button>
        ) : (
          <button
            onClick={cameraState === "live" ? captureSelfie : startCamera}
            disabled={cameraState === "requesting"}
            className="flex w-full items-center justify-center gap-1.5 rounded-2xl bg-blue py-2.5 text-meta font-semibold text-white disabled:opacity-60"
          >
            <CameraIcon size={14} />
            {cameraState === "live" ? "Capture selfie" : "Enable camera"}
          </button>
        )}
      </div>

      {result?.status === "failed" && (
        <div className="mx-5 mb-4 flex items-start gap-3 rounded-2xl bg-red-soft p-3.5">
          <WarningIcon size={18} className="mt-0.5 flex-shrink-0 text-red" />
          <div>
            <div className="text-meta font-semibold text-red">Verification didn&apos;t match</div>
            <div className="text-caption text-ink/60">
              The selfie didn&apos;t match the NIN record. Double-check the number and retake the
              photo in good lighting.
            </div>
          </div>
        </div>
      )}

      {result?.status === "pending" && (
        <div className="mx-5 mb-4 flex items-start gap-3 rounded-2xl bg-amber/12 p-3.5">
          <WarningIcon size={18} className="mt-0.5 flex-shrink-0 text-accent-ink" />
          <div>
            <div className="text-meta font-semibold">Still verifying</div>
            <div className="text-caption text-ink/60">
              Your check hasn&apos;t cleared yet. This usually resolves within a few minutes —
              try again shortly, or come back to this later from your profile.
            </div>
          </div>
        </div>
      )}

      <div className="mx-5 mb-4 flex items-start gap-3 rounded-2xl bg-paper p-3.5">
        <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-[10px] bg-green-accent">
          <CheckIcon size={16} className="text-white" />
        </div>
        <div>
          <div className="text-meta font-semibold">Why verify</div>
          <div className="text-caption text-muted">
            Verified posters get a badge shown on every listing they post and rank higher
            in search — renters trust verified listings more.
          </div>
        </div>
      </div>
    </AppScreen>
  );
}

function VerifyNinPage() {
  return (
    <Suspense>
      <VerifyNinContent />
    </Suspense>
  );
}

export default function VerifyNinPageWrapper() {
  return (
    <RequireAuth>
      <VerifyNinPage />
    </RequireAuth>
  );
}
