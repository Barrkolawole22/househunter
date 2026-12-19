"use client";

import { useEffect, useRef, useState } from "react";
import { StepProgress } from "@/components/ui/StepProgress";
import { useRouter } from "next/navigation";
import { AppScreen } from "@/components/app/AppScreen";
import { uploadIntroVideo, removeIntroVideo } from "@/lib/api/post";
import { CameraIcon, StopIcon, UploadIcon, RefreshIcon, WarningIcon } from "@/components/icons/Icons";
import { RequireAuth } from "@/components/app/RequireAuth";

// Tips, not a checklist: the old version showed the first two items pre-ticked, which
// read as if the app had checked them.
const TIPS = [
  "Film in daylight, or with the lights on",
  "Start by saying today's date out loud",
  "Walk slowly through every room, including the kitchen and bathroom",
  "Mention anything a renter should know, good or bad",
];
const MAX_UPLOAD_MB = 80; // matches the server's limit in routes/post.ts

// Client-side compression targets, in the spirit of what social apps do
// before upload: cap resolution and bitrate at capture time via
// MediaRecorder/getUserMedia constraints, rather than uploading raw camera
// output. This is optimization for upload speed, not the backend's
// authoritative transcode.
const CAPTURE_CONSTRAINTS: MediaStreamConstraints = {
  video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" },
  audio: true,
};
const TARGET_VIDEO_BITRATE = 2_500_000; // ~2.5 Mbps, similar ballpark to IG/TikTok uploads

type CameraState = "idle" | "requesting" | "live" | "recording" | "denied" | "unsupported";

function pickMimeType() {
  const candidates = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
    "video/mp4",
  ];
  for (const type of candidates) {
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported?.(type)) {
      return type;
    }
  }
  return undefined;
}

function PostVideoPage() {
  const router = useRouter();
  const [cameraState, setCameraState] = useState<CameraState>("idle");
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [uploadError, setUploadError] = useState("");

  const liveVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      if (timerRef.current) clearInterval(timerRef.current);
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startCamera = async () => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setCameraState("unsupported");
      return;
    }
    setCameraState("requesting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia(CAPTURE_CONSTRAINTS);
      streamRef.current = stream;
      if (liveVideoRef.current) {
        liveVideoRef.current.srcObject = stream;
        await liveVideoRef.current.play().catch(() => {});
      }
      setCameraState("live");
    } catch {
      setCameraState("denied");
    }
  };

  const startRecording = () => {
    const stream = streamRef.current;
    if (!stream) return;
    const mimeType = pickMimeType();
    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: TARGET_VIDEO_BITRATE,
    });
    chunksRef.current = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: mimeType ?? "video/webm" });
      setRecordedBlob(blob);
      setRecordedUrl(URL.createObjectURL(blob));
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
    recorder.start();
    recorderRef.current = recorder;
    setSeconds(0);
    timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);
    setCameraState("recording");
  };

  const stopRecording = () => {
    recorderRef.current?.stop();
    if (timerRef.current) clearInterval(timerRef.current);
  };

  const retake = () => {
    if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    setRecordedBlob(null);
    setRecordedUrl(null);
    setSeconds(0);
    setCameraState("idle");
  };

  const handleFilePicked = (file: File | undefined) => {
    if (!file) return;
    if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    setRecordedBlob(file);
    setRecordedUrl(URL.createObjectURL(file));
    setCameraState("live");
  };

  const handleContinue = async () => {
    if (!recordedBlob || submitting) return;
    if (recordedBlob.size > MAX_UPLOAD_MB * 1024 * 1024) {
      setUploadError(`That video is over ${MAX_UPLOAD_MB} MB. Try a shorter clip, or skip this step.`);
      return;
    }
    setSubmitting(true);
    setUploadError("");
    try {
      await uploadIntroVideo(recordedBlob);
      router.push("/post/tenancy");
    } catch (err) {
      // Used to leave the button stuck on "Uploading..." forever if this failed.
      setUploadError(
        err instanceof Error && err.message
          ? err.message
          : "The upload didn't go through. Check your connection and try again, or skip this step."
      );
      setSubmitting(false);
    }
  };

  const handleSkip = async () => {
    if (submitting) return;
    setSubmitting(true);
    // Skipping means "no video": clear one uploaded earlier in this draft, if any.
    await removeIntroVideo().catch(() => undefined);
    router.push("/post/tenancy");
  };

  const mm = String(Math.floor(seconds / 60)).padStart(1, "0");
  const ss = String(seconds % 60).padStart(2, "0");
  const approxSizeMb = recordedBlob ? (recordedBlob.size / (1024 * 1024)).toFixed(1) : null;

  return (
    <AppScreen
      cta={
        <div className="pb-safe border-t border-line bg-card/95 px-5 pt-3.5 backdrop-blur-lg">
          <button
            onClick={handleContinue}
            disabled={submitting || !recordedBlob}
            className="pressable w-full rounded-[var(--radius-control)] bg-primary py-3.5 text-center text-body font-semibold text-on-primary disabled:opacity-60 min-h-[52px] hover:bg-primary-hover"
          >
            {submitting && recordedBlob
              ? "Uploading…"
              : recordedBlob
                ? "Upload video & continue"
                : "Record or upload a video"}
          </button>
          <button
            onClick={handleSkip}
            disabled={submitting}
            className="mt-1 min-h-11 w-full text-center text-body font-medium text-primary disabled:opacity-60"
          >
            Skip, post without a video
          </button>
        </div>
      }
    >
      <div className="px-5 pt-5">
        <StepProgress step={1} total={5} label="Optional video" />
        <div className="mb-2 font-display text-heading font-semibold tracking-tight">
          Add a video walkthrough
        </div>
        <div className="mb-5 text-body leading-relaxed text-muted">
          Optional, but listings with a video get a video badge and show up when renters filter
          for &ldquo;Has video&rdquo;. A minute or two is plenty.
        </div>
      </div>

      <div className="relative mx-5 mb-3 h-[200px] overflow-hidden rounded-2xl bg-blue-deep">
        {/* Recorded/uploaded preview takes priority once it exists */}
        {recordedUrl ? (
          <video src={recordedUrl} controls playsInline className="h-full w-full object-cover" />
        ) : (
          <video ref={liveVideoRef} muted playsInline className="h-full w-full object-cover" />
        )}

        {cameraState === "recording" && (
          <div className="absolute left-3 top-3 flex items-center gap-1.5 rounded-[10px] bg-black/40 px-2.5 py-1 font-data text-caption text-white">
            <span className="h-1.5 w-1.5 animate-skeleton rounded-full bg-[#E5484D]" />
            REC {mm}:{ss}
          </div>
        )}

        {(cameraState === "idle" || cameraState === "requesting") && !recordedUrl && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 p-4 text-center">
            <CameraIcon size={26} className="text-white/70" />
            <div className="text-caption leading-relaxed text-white/70">
              {cameraState === "requesting" ? "Requesting camera access…" : "Camera preview will appear here"}
            </div>
          </div>
        )}

        {(cameraState === "denied" || cameraState === "unsupported") && !recordedUrl && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center">
            <WarningIcon size={22} className="text-accent-ink" />
            <div className="text-caption leading-relaxed text-white/80">
              {cameraState === "unsupported"
                ? "Camera capture isn't supported in this browser."
                : "Camera access was denied."}{" "}
              You can upload a video instead.
            </div>
          </div>
        )}
      </div>

      <div className="mb-[18px] flex gap-2.5 px-5">
        {recordedBlob ? (
          <button
            onClick={retake}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-line bg-field py-2.5 text-meta font-medium text-ink"
          >
            <RefreshIcon size={14} />
            Retake
          </button>
        ) : cameraState === "live" ? (
          <button
            onClick={startRecording}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-control)] bg-red py-2.5 text-meta font-semibold text-white"
          >
            <span className="h-2.5 w-2.5 rounded-full bg-white" />
            Start recording
          </button>
        ) : cameraState === "recording" ? (
          <button
            onClick={stopRecording}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-control)] bg-ink py-2.5 text-meta font-semibold text-white"
          >
            <StopIcon size={14} />
            Stop
          </button>
        ) : (
          <button
            onClick={startCamera}
            disabled={cameraState === "requesting"}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-control)] bg-primary py-2.5 text-meta font-semibold text-on-primary disabled:opacity-60"
          >
            <CameraIcon size={14} />
            {cameraState === "requesting" ? "Requesting…" : "Enable camera"}
          </button>
        )}

        <button
          onClick={() => fileInputRef.current?.click()}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-line bg-field py-2.5 text-meta font-medium text-ink"
        >
          <UploadIcon size={14} />
          Upload instead
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="video/*"
          className="hidden"
          onChange={(e) => handleFilePicked(e.target.files?.[0])}
        />
      </div>

      {approxSizeMb && (
        <div className="mx-5 mb-[18px] rounded-2xl bg-paper p-3 text-center text-caption text-muted">
          About {approxSizeMb} MB, ready to upload.
        </div>
      )}

      {uploadError && (
        <p role="alert" className="mx-5 mb-[18px] rounded-[var(--radius-control)] bg-red/10 p-3 text-meta text-red">
          {uploadError}
        </p>
      )}

      <div className="px-5 pb-6">
        <div className="mb-1.5 text-caption font-semibold uppercase tracking-[0.08em] text-primary">
          Tips for a good video
        </div>
        <ul>
          {TIPS.map((tip) => (
            <li key={tip} className="flex gap-2.5 border-b border-line py-2.5 text-meta last:border-b-0">
              <span aria-hidden className="mt-[7px] h-1.5 w-1.5 flex-shrink-0 rounded-full bg-primary" />
              {tip}
            </li>
          ))}
        </ul>
      </div>
    </AppScreen>
  );
}

export default function PostVideoPageWrapper() {
  return (
    <RequireAuth>
      <PostVideoPage />
    </RequireAuth>
  );
}
