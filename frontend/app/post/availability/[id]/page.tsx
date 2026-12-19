"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { AppScreen } from "@/components/app/AppScreen";
import { RequireAuth } from "@/components/app/RequireAuth";
import { ApiError } from "@/lib/api-client";
import { getListing } from "@/lib/api/listings";
import { setInspectionSlots } from "@/lib/api/post";
import type { Listing } from "@/lib/types";
import { useNow } from "@/lib/hooks/useNow";

function AvailabilityContent({ id }: { id: string }) {
  const [listing, setListing] = useState<Listing | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [slots, setSlots] = useState<string[]>([""]);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = () =>
    getListing(id).then((l) => {
      setListing(l);
      setLoaded(true);
    });

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // datetime-local wants "YYYY-MM-DDTHH:mm" in local time
  const now = useNow();
  const minDateTime = (() => {
    const d = new Date(now + 5 * 60_000);
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 16);
  })();

  const filled = slots.filter(Boolean);
  const valid = filled.length > 0 && filled.every((s) => new Date(s).getTime() > now);

  const handleSave = async () => {
    if (!valid) return;
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      // append: keep the dates already open, and booked ones are never touched.
      await setInspectionSlots(id, filled.map((s) => new Date(s).toISOString()), true);
      setSlots([""]);
      setSaved(true);
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't save. Make sure each date is in the future.");
    } finally {
      setSaving(false);
    }
  };

  if (loaded && !listing) {
    return (
      <AppScreen>
        <div className="px-5 pt-10 text-center text-meta text-ink/60">Listing not found.</div>
      </AppScreen>
    );
  }
  if (!listing) return <AppScreen>{null}</AppScreen>;

  if (!listing.isOwner) {
    return (
      <AppScreen>
        <div className="px-5 pt-10 text-center text-meta text-ink/60">
          Only the poster can update inspection dates for this listing.
        </div>
      </AppScreen>
    );
  }

  return (
    <AppScreen
      cta={
        <div className="pb-safe border-t border-line bg-card/95 px-5 pt-3.5 backdrop-blur-lg">
          {error && <div className="mb-2 text-center text-caption text-red">{error}</div>}
          {saved && <div className="mb-2 text-center text-caption text-green-accent">Dates added ✓</div>}
          <button
            onClick={handleSave}
            disabled={!valid || saving}
            className="pressable w-full rounded-[var(--radius-control)] bg-primary py-3.5 text-center text-body font-semibold text-on-primary disabled:opacity-50 min-h-[52px] hover:bg-primary-hover"
          >
            {saving ? "Saving…" : "Add these dates"}
          </button>
        </div>
      }
    >
      <div className="px-5 pt-5">
        <div className="mb-2 font-display text-heading font-semibold tracking-tight">Inspection availability</div>
        <div className="mb-4 text-meta leading-relaxed text-ink/60">{listing.title}</div>

        <div className="mb-4 rounded-2xl border border-line p-3.5">
          <div className="mb-2 text-meta font-semibold">Current dates</div>
          {listing.inspectionSlots.length === 0 && (
            <div className="text-meta text-muted">No dates yet — add some below.</div>
          )}
          {listing.inspectionSlots.map((s) => (
            <div key={s.id} className="flex items-center justify-between py-1 text-meta">
              <span>{s.label}</span>
              <span
                className={`text-caption ${
                  s.taken ? "text-muted" : s.expired ? "text-accent-ink" : "text-green-accent"
                }`}
              >
                {s.taken ? "Booked" : s.expired ? "Expired" : "Open"}
              </span>
            </div>
          ))}
        </div>

        <label className="mb-1.5 block text-meta font-medium text-ink">Add available dates</label>
        {slots.map((slot, i) => (
          <div key={i} className="mb-2 flex gap-2">
            <input
              name="slot"
              type="datetime-local"
              value={slot}
              min={minDateTime}
              onChange={(e) => setSlots((prev) => prev.map((v, idx) => (idx === i ? e.target.value : v)))}
              className="flex-1 rounded-2xl border border-line bg-card px-3.5 py-2.5 text-meta outline-none"
            />
            {slots.length > 1 && (
              <button
                type="button"
                onClick={() => setSlots((prev) => prev.filter((_, idx) => idx !== i))}
                className="rounded-2xl border border-line px-3 text-meta text-muted"
              >
                Remove
              </button>
            )}
          </div>
        ))}
        <button
          type="button"
          onClick={() => setSlots((prev) => [...prev, ""])}
          className="mt-1 text-meta font-semibold text-blue"
        >
          + Add another date
        </button>
        <div className="mt-6 text-center">
          <Link href="/profile" className="text-meta font-semibold text-muted">
            Back to profile
          </Link>
        </div>
      </div>
    </AppScreen>
  );
}

export default function AvailabilityPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <RequireAuth>
      <AvailabilityContent id={id} />
    </RequireAuth>
  );
}
