"use client";

import { Suspense, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { AppScreen } from "@/components/app/AppScreen";
import { RequireAuth } from "@/components/app/RequireAuth";
import { submitNinVerification } from "@/lib/api/post";
import { useAuth } from "@/lib/auth-context";
import { CameraIcon, CheckIcon, RefreshIcon, WarningIcon } from "@/components/icons/Icons";

type CameraState = "idle" | "requesting" | "live" | "captured" | "denied" | "unsupported";

function KycContent() {
  const searchParams = useSearchParams();
  const { refreshSession } = useAuth();
  const redirectTo = searchParams.get("redirect") ?? "/profile";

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

  const handleSubmit = async () => {
    if (!selfieBlob || !ninNumber.trim()) return;
    setSubmitting(true);
    try {
      const res = await submitNinVerification(ninNumber.trim(), selfieBlob);
      setResult({ status: res.status, matchedName: res.matchedName });
      // Only "passed" counts as done. "pending" isn't an error, but it isn't success
      // either — don't tell the occupant they're verified when the check hasn't
      // actually cleared yet.
      if (res.status === "passed") {
        await refreshSession(); // pulls ninVerified: true into context for the badge
      }
    } catch {
      setResult({ status: "failed" });
    } finally {
      setSubmitting(false);
    }
  };

  const ninValid = /^\d{11}$/.test(ninNumber.trim());

  if (result?.status === "passed") {
    return (
      <AppScreen>
        <div className="flex h-full flex-col items-center justify-center px-8 text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-green/15">
            <CheckIcon size={22} className="text-green" />
          </div>
          <div className="mb-1 text-body font-semibold">You&apos;re verified</div>
          <div className="mb-4 text-meta text-muted">
            Your listings now show the verified badge to renters.
          </div>
          <Link href={redirectTo} className="text-meta font-semibold text-blue">
            Continue
          </Link>
        </div>
      </AppScreen>
    );
  }

  return (
    <AppScreen
      cta={
        <div className="pb-safe border-t border-line bg-card/95 px-5 pt-3.5 backdrop-blur-lg">
          <button
            onClick={handleSubmit}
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
          Optional, but it earns your listings a verified badge and shows them to more renters.
          Enter your NIN and take a quick selfie.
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
              Your NIN check hasn&apos;t cleared yet. This usually resolves within a few minutes —
              try again shortly.
            </div>
          </div>
        </div>
      )}
    </AppScreen>
  );
}

export default function KycPage() {
  return (
    <RequireAuth>
      <Suspense fallback={null}>
        <KycContent />
      </Suspense>
    </RequireAuth>
  );
}
