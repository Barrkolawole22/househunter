"use client";

import { useEffect, useRef, useState } from "react";
import { uploadLiveCapture, type MediaStatus } from "@/lib/api/post";
import { distanceMeters, getFix, type Fix } from "@/lib/geo";
import { CameraIcon, StopIcon, WarningIcon } from "@/components/icons/Icons";

type Mode = "photo" | "video";
interface Pending {
  blob: Blob;
  fields: Record<string, string | number | undefined>;
}

const BUTTON =
  "flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[var(--radius-control)] text-body font-semibold disabled:opacity-60";

export function LiveCapture({
  status,
  listingId,
  onSaved,
}: {
  status: MediaStatus;
  listingId?: string | null;
  onSaved: () => Promise<void> | void;
}) {
  const [mode, setMode] = useState<Mode>("photo");
  const [open, setOpen] = useState(false);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState<Pending | null>(null);
  const [inApp, setInApp] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const alive = useRef(true);
  // Captures are stamped in server time, so a phone with a wrong clock still works.
  const offset = useRef(0);
  useEffect(() => {
    offset.current = status.serverNow - Date.now();
  }, [status.serverNow]);

  const closeCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (timerRef.current) clearInterval(timerRef.current);
  };

  useEffect(() => {
    alive.current = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setInApp(/Instagram|FBAN|FBAV|WhatsApp|Line\/|; wv\)/i.test(navigator.userAgent));
    return () => {
      alive.current = false;
      closeCamera();
    };
  }, []);

  /** A reading good enough to use: accurate, and at the property. */
  const fixAtProperty = async (): Promise<Fix> => {
    const fix = await getFix(status.rules.maxAccuracyMeters);
    if (fix.accuracy > status.rules.maxAccuracyMeters) {
      throw new Error(
        `Your location is only accurate to ${Math.round(fix.accuracy)} m. We need ${status.rules.maxAccuracyMeters} m or better: move near a window or outside and try again.`
      );
    }
    const away = status.pin ? distanceMeters(fix, status.pin) : Infinity;
    if (away > status.rules.maxDistanceMeters) {
      throw new Error(`You're ${Math.round(away)} m from the listing location. Go to the property to record.`);
    }
    return fix;
  };

  const openCamera = async (next: Mode) => {
    setError("");
    setMode(next);
    closeCamera();
    setOpen(false);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("This browser can't open the camera. Open GoodNeighbour in Chrome or Safari.");
      return;
    }
    try {
      setBusy("Checking your location…");
      await fixAtProperty(); // the camera stays shut until this passes
      setBusy("Opening the camera…");
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: next === "video",
      });
      if (!alive.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      setOpen(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
    } catch (err) {
      const name = err instanceof DOMException ? err.name : "";
      setError(
        name === "NotAllowedError"
          ? "Camera access is blocked. Allow the camera (and microphone for video) in your browser settings."
          : err instanceof Error && !name
            ? err.message
            : "Couldn't open the camera. Close other apps using it and try again."
      );
    } finally {
      setBusy("");
    }
  };

  const send = async (item: Pending) => {
    setError("");
    setBusy("Uploading…");
    try {
      await uploadLiveCapture(item.blob, item.fields);
      setPending(null);
      await onSaved();
    } catch (err) {
      setPending(item);
      setError(err instanceof Error ? err.message : "The upload didn't go through.");
    } finally {
      setBusy("");
    }
  };

  const stamp = (fix: Fix) => ({
    lat: fix.lat,
    lng: fix.lng,
    accuracy: fix.accuracy,
    capturedAt: Math.round(Date.now() + offset.current),
    listingId: listingId ?? undefined,
  });

  const takePhoto = async () => {
    const video = videoRef.current;
    if (!video?.videoWidth) return;
    setError("");
    setPending(null);
    setBusy("Checking your location…");
    try {
      const fix = await fixAtProperty();
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      canvas.getContext("2d")!.drawImage(video, 0, 0);
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.85));
      if (!blob) throw new Error("Couldn't take the photo. Try again.");
      await send({ blob, fields: { kind: "photo", ...stamp(fix) } });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't take the photo.");
      setBusy("");
    }
  };

  const startRecording = async () => {
    const stream = streamRef.current;
    if (!stream) return;
    if (typeof MediaRecorder === "undefined") {
      setError("This browser can't record video. Open GoodNeighbour in Chrome or Safari.");
      return;
    }
    setError("");
    setPending(null);
    setBusy("Checking your location…");
    try {
      const start = await fixAtProperty();
      const mimeType = ["video/webm;codecs=vp8,opus", "video/webm", "video/mp4"].find((t) => MediaRecorder.isTypeSupported(t));
      const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 2_500_000 });
      const chunks: Blob[] = [];
      let elapsed = 0;
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      recorder.onstop = async () => {
        if (!alive.current) return;
        setRecording(false);
        setBusy("Checking your location…");
        const blob = new Blob(chunks, { type: recorder.mimeType || "video/webm" });
        try {
          const end = await fixAtProperty();
          await send({
            blob,
            fields: {
              kind: "video",
              ...stamp(end),
              startLat: start.lat,
              startLng: start.lng,
              startAccuracy: start.accuracy,
              seconds: elapsed,
            },
          });
        } catch (err) {
          setError(err instanceof Error ? err.message : "Couldn't save the video. Record it again.");
          setBusy("");
        }
      };
      recorder.start(1000);
      recorderRef.current = recorder;
      setSeconds(0);
      setRecording(true);
      timerRef.current = setInterval(() => {
        elapsed += 1;
        setSeconds(elapsed);
        if (elapsed >= status.rules.maxVideoSeconds) stopRecording();
      }, 1000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't start recording.");
    } finally {
      setBusy("");
    }
  };

  function stopRecording() {
    if (timerRef.current) clearInterval(timerRef.current);
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  }

  const photosFull = status.photos.length >= status.rules.maxPhotos;
  const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

  return (
    <div className="mx-5 mb-4">
      {inApp && (
        <p className="mb-3 rounded-[var(--radius-control)] bg-accent-soft p-3 text-meta text-ink">
          You seem to be inside another app&apos;s browser, which can block the camera. Open this page in Chrome or Safari.
        </p>
      )}

      {error && (
        <p role="alert" className="mb-2.5 flex gap-2 rounded-[var(--radius-control)] bg-red-soft p-3 text-meta text-red">
          <WarningIcon size={16} className="mt-0.5 flex-shrink-0" />
          {error}
        </p>
      )}

      <div className="mb-2.5 grid grid-cols-2 gap-1 rounded-[var(--radius-control)] bg-paper-2 p-1">
        {(["photo", "video"] as const).map((m) => (
          <button
            key={m}
            aria-pressed={mode === m}
            disabled={recording || Boolean(busy) || (m === "video" && !status.videoEnabled)}
            onClick={() => (open ? openCamera(m) : setMode(m))}
            className={`min-h-11 rounded-[10px] text-meta font-semibold disabled:opacity-50 ${mode === m ? "bg-card text-ink" : "text-muted"}`}
          >
            {m === "photo" ? "Photo" : "Video"}
          </button>
        ))}
      </div>

      <div className="relative aspect-[3/4] max-h-[420px] w-full overflow-hidden rounded-2xl bg-black">
        <video ref={videoRef} muted playsInline autoPlay className="h-full w-full object-cover" />
        {!open && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center text-meta text-white/75">
            <CameraIcon size={26} />
            {busy || "The camera opens once your phone confirms you're at the property."}
          </div>
        )}
        {recording && (
          <div className="absolute left-3 top-3 rounded-[10px] bg-red px-2.5 py-1 text-caption font-semibold text-white">
            Recording {clock}
          </div>
        )}
      </div>

      <div className="mt-2.5 space-y-2">
        {pending && !busy && (
          <button onClick={() => send(pending)} className={`${BUTTON} border border-line bg-field text-ink`}>
            Retry upload
          </button>
        )}
        {!open ? (
          <button onClick={() => openCamera(mode)} disabled={Boolean(busy)} className={`${BUTTON} bg-primary text-on-primary`}>
            {busy || "Open camera"}
          </button>
        ) : mode === "photo" ? (
          <button onClick={takePhoto} disabled={Boolean(busy) || photosFull} className={`${BUTTON} bg-primary text-on-primary`}>
            {busy || (photosFull ? "Photo limit reached" : "Take photo")}
          </button>
        ) : recording ? (
          <button onClick={stopRecording} className={`${BUTTON} bg-ink text-paper`}>
            <StopIcon size={14} />
            Stop and upload
          </button>
        ) : (
          <button onClick={startRecording} disabled={Boolean(busy)} className={`${BUTTON} bg-red text-white`}>
            {busy || (status.liveVideo ? "Record again" : "Start recording")}
          </button>
        )}
      </div>
    </div>
  );
}
