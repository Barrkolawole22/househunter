// frontend/app/support/new/page.tsx
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AppScreen } from "@/components/app/AppScreen";
import { RequireAuth } from "@/components/app/RequireAuth";
import { openTicket, getTicketableListings, type TicketableListing } from "@/lib/api/support";
import { SUPPORT_CATEGORIES, SUPPORT_CATEGORY_LABELS, type SupportCategory } from "@/lib/support-categories";
import { ApiError } from "@/lib/api-client";

function NewTicketContent() {
  const router = useRouter();
  const [category, setCategory] = useState<SupportCategory | null>(null);
  // Deep links from inspection emails preselect the listing (?listingId=...). This
  // only renders client-side (RequireAuth renders nothing until the session loads),
  // so reading the URL in the initial state is safe.
  const [listingId, setListingId] = useState<string>(
    () => new URLSearchParams(window.location.search).get("listingId") ?? ""
  );
  const [listings, setListings] = useState<TicketableListing[]>([]);
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // A failed fetch just leaves the listing picker empty; the ticket can still be sent.
    getTicketableListings().then(setListings).catch(() => undefined);
  }, []);

  const valid = Boolean(category) && message.trim().length > 0;

  const handleSubmit = async () => {
    if (!valid || !category) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await openTicket(category, message.trim(), listingId || undefined);
      router.push(`/support/${res.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't open a ticket. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppScreen
      cta={
        <div className="pb-safe border-t border-line bg-card/95 px-5 pt-3.5 backdrop-blur-lg">
          {error && <div className="mb-2 text-caption text-red">{error}</div>}
          <button
            onClick={handleSubmit}
            disabled={!valid || submitting}
            className="pressable w-full rounded-[var(--radius-control)] bg-primary py-3.5 text-center text-body font-semibold text-on-primary disabled:opacity-40 min-h-[52px] hover:bg-primary-hover"
          >
            {submitting ? "Opening…" : "Open ticket"}
          </button>
        </div>
      }
    >
      <div className="px-5 pt-9">
        <div className="mb-2 font-display text-heading font-semibold tracking-tight">New ticket</div>
        <div className="mb-5 text-body leading-relaxed text-muted">
          What&apos;s this about? Picking the right category helps it reach the right person faster.
        </div>
      </div>

      <div className="mx-5 mb-4">
        <label className="mb-1.5 block text-meta font-medium text-ink">Category</label>
        <div className="flex flex-wrap gap-1.5">
          {SUPPORT_CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              className={`rounded-full border px-3 py-1.5 text-caption font-medium ${
                category === c ? "border-blue bg-blue text-white" : "border-line text-ink/70"
              }`}
            >
              {SUPPORT_CATEGORY_LABELS[c]}
            </button>
          ))}
        </div>
      </div>

      {listings.length > 0 && (
        <div className="mx-5 mb-4">
          <label className="mb-1.5 block text-meta font-medium text-ink">
            Which listing? (optional)
          </label>
          <select
            value={listingId}
            onChange={(e) => setListingId(e.target.value)}
            className="w-full rounded-[var(--radius-control)] border border-line bg-field px-3.5 py-3 text-body outline-none placeholder:text-muted focus:border-primary"
          >
            <option value="">Not about a specific listing</option>
            {listings.map((l) => (
              <option key={l.id} value={l.id}>
                {l.title} ({l.status.replace(/_/g, " ")})
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="mx-5 mb-4">
        <label className="mb-1.5 block text-meta font-medium text-ink">
          Describe what&apos;s going on
        </label>
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          rows={5}
          placeholder="Give us enough detail to help right away..."
          className="w-full resize-none rounded-2xl border border-line bg-card px-3.5 py-3 text-meta outline-none placeholder:text-ink/35"
        />
      </div>
    </AppScreen>
  );
}

export default function NewTicketPage() {
  return (
    <RequireAuth>
      <NewTicketContent />
    </RequireAuth>
  );
}
