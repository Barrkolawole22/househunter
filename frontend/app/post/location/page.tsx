"use client";

import { useState } from "react";
import { StepProgress } from "@/components/ui/StepProgress";
import { useRouter } from "next/navigation";
import { AppScreen } from "@/components/app/AppScreen";
import { confirmPinLocation, confirmManualLocation } from "@/lib/api/post";
import { PinIcon, WarningIcon, CrosshairIcon } from "@/components/icons/Icons";
import { StateSelect } from "@/components/ui/StateSelect";
import { RealMap } from "@/components/app/RealMap";
import { RequireAuth } from "@/components/app/RequireAuth";

type GpsState = "idle" | "requesting" | "granted" | "denied" | "unsupported";

function PostLocationPage() {
  const router = useRouter();
  const [gpsState, setGpsState] = useState<GpsState>("idle");
  const [coords, setCoords] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [selectedState, setSelectedState] = useState<string | null>(null);
  const [lga, setLga] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const requestGps = () => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setGpsState("unsupported");
      return;
    }
    setGpsState("requesting");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy),
        });
        setGpsState("granted");
      },
      () => {
        setGpsState("denied");
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleContinueGps = async () => {
    if (!coords) return;
    setSubmitting(true);
    await confirmPinLocation(coords.lat, coords.lng);
    router.push("/post/listing-details");
  };

  const handleContinueManual = async () => {
    if (!selectedState) return;
    setSubmitting(true);
    await confirmManualLocation(selectedState, lga.trim() || undefined);
    router.push("/post/listing-details");
  };

  const showManualFallback = gpsState === "denied" || gpsState === "unsupported";

  return (
    <AppScreen
      cta={
        <div className="pb-safe border-t border-line bg-card/95 px-5 pt-3.5 backdrop-blur-lg">
          {gpsState === "granted" ? (
            <button
              onClick={handleContinueGps}
              disabled={submitting}
              className="pressable w-full rounded-[var(--radius-control)] bg-primary py-3.5 text-center text-body font-semibold text-on-primary disabled:opacity-60 min-h-[52px] hover:bg-primary-hover"
            >
              {submitting ? "Confirming…" : "Allow location & confirm pin"}
            </button>
          ) : showManualFallback ? (
            <button
              onClick={handleContinueManual}
              disabled={submitting || !selectedState}
              className="pressable w-full rounded-[var(--radius-control)] bg-primary py-3.5 text-center text-body font-semibold text-on-primary disabled:opacity-60 min-h-[52px] hover:bg-primary-hover"
            >
              {submitting ? "Confirming…" : "Confirm without GPS"}
            </button>
          ) : (
            <button
              onClick={requestGps}
              disabled={gpsState === "requesting"}
              className="pressable w-full rounded-[var(--radius-control)] bg-primary py-3.5 text-center text-body font-semibold text-on-primary disabled:opacity-60 min-h-[52px] hover:bg-primary-hover"
            >
              {gpsState === "requesting" ? "Requesting…" : "Allow location & confirm pin"}
            </button>
          )}
        </div>
      }
    >
      <div className="px-5 pt-5">
        <StepProgress step={3} total={5} />
        <div className="mb-2 font-display text-heading font-semibold tracking-tight">Confirm the exact location</div>
        <div className="mb-5 text-body leading-relaxed text-muted">
          Allow location access so we can pin this property precisely on the map for verified
          renters, anywhere in Nigeria.
        </div>
      </div>

      {gpsState === "granted" && coords ? (
        <div className="relative mx-5 mb-4">
          <RealMap lat={coords.lat} lng={coords.lng} heightClassName="h-[260px]" />
          <div className="absolute bottom-3 left-3 flex items-center gap-1 rounded-lg bg-white/90 px-2.5 py-1.5 font-data text-caption">
            <PinIcon size={11} />
            Accurate to ~{coords.accuracy}m
          </div>
        </div>
      ) : showManualFallback ? (
        <div className="mx-5 mb-4">
          <div className="mb-3.5 flex items-start gap-3 rounded-2xl bg-amber-soft p-3.5">
            <WarningIcon size={18} className="mt-0.5 flex-shrink-0 text-accent-ink" />
            <div>
              <div className="text-meta font-semibold text-accent-ink">
                {gpsState === "unsupported" ? "GPS isn't available on this device" : "Location access denied"}
              </div>
              <div className="text-caption text-ink/60">
                No problem — pick your state manually below. This works the same anywhere in
                Nigeria, not just Lagos.
              </div>
            </div>
          </div>

          <div className="mb-3">
            <label className="mb-1.5 block text-meta font-medium text-ink">State</label>
            <StateSelect value={selectedState} onChange={setSelectedState} />
          </div>

          <div>
            <label className="mb-1.5 block text-meta font-medium text-ink">
              LGA / area <span className="text-ink/35">(optional)</span>
            </label>
            <input
          name="lga"
              value={lga}
              onChange={(e) => setLga(e.target.value)}
              placeholder="e.g. Eti-Osa, Kano Municipal…"
              className="w-full rounded-[var(--radius-control)] border border-line bg-field px-3.5 py-3 text-body outline-none placeholder:text-muted focus:border-primary"
            />
          </div>

          <button
            onClick={requestGps}
            className="mt-3.5 flex w-full items-center justify-center gap-1.5 rounded-2xl border border-line py-2.5 text-meta font-medium text-ink/70"
          >
            <CrosshairIcon size={14} />
            Try GPS again
          </button>
        </div>
      ) : (
        <div className="mx-5 mb-4 flex h-[260px] items-center justify-center rounded-2xl bg-paper">
          <div className="text-center">
            <CrosshairIcon size={28} className="mx-auto mb-2.5 text-ink/25" />
            <div className="text-meta text-muted">
              {gpsState === "requesting" ? "Getting your location…" : "Waiting for location access"}
            </div>
          </div>
        </div>
      )}

      <div className="mx-5 mb-4 flex items-start gap-3 rounded-2xl bg-paper p-3.5">
        <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-[10px] bg-blue">
          <PinIcon size={16} className="text-white" />
        </div>
        <div>
          <div className="text-meta font-semibold">Location access needed</div>
          <div className="text-caption text-muted">
            Only shown to renters after they pay the viewing deposit. Never shown publicly on the
            map before that.
          </div>
        </div>
      </div>
    </AppScreen>
  );
}

export default function PostLocationPageWrapper() {
  return (
    <RequireAuth>
      <PostLocationPage />
    </RequireAuth>
  );
}
