"use client";

import { useEffect, useRef, useState } from "react";
import { BEDROOM_TYPES, BEDROOM_TYPE_LABELS } from "@/lib/listing-taxonomy";
import { NIGERIA_STATES } from "@/lib/nigeria-locations";
import { EMPTY_FILTERS, type ListingFilters } from "@/lib/listing-filters";

const SHORT_BEDROOM: Record<string, string> = {
  room: "Self-contain",
  studio: "Studio",
  "1_bed": "1 bed",
  "2_bed": "2 bed",
  "3_bed": "3 bed",
  "4plus_bed": "4+ bed",
  duplex: "Duplex",
};

const STATES = [...NIGERIA_STATES].sort((a, b) => a.name.localeCompare(b.name));

/**
 * Every filter in one place. Replaces two horizontal chip rows, a state dropdown and
 * an area dropdown that together pushed the first listing below the fold on phones.
 * Rendered two ways from the same fields:
 *  - FilterSheet: a bottom sheet on phones, opened from the Filters button
 *  - FilterPanel inline: a sidebar on desktop
 */
export function FilterPanel({
  value,
  onChange,
  compact = false,
}: {
  value: ListingFilters;
  onChange: (next: ListingFilters) => void;
  compact?: boolean;
}) {
  const set = <K extends keyof ListingFilters>(key: K, v: ListingFilters[K]) => onChange({ ...value, [key]: v });
  const chip = compact ? "h-10 px-3 text-meta" : "h-11 px-4 text-body";
  const field =
    "h-12 w-full rounded-[var(--radius-control)] border border-line bg-field px-3.5 text-body text-ink outline-none focus:border-primary";

  return (
    <div className="flex flex-col gap-6">
      <fieldset className="min-w-0">
        <legend className="mb-2.5 text-meta font-semibold">Where</legend>
        <div className="flex flex-col gap-2">
          <label className="sr-only" htmlFor="filter-state">State</label>
          <select id="filter-state" value={value.state} onChange={(e) => set("state", e.target.value)} className={field}>
            <option value="">Any state</option>
            {STATES.map((s) => (
              <option key={s.name} value={s.name}>
                {s.name}
              </option>
            ))}
          </select>
          <label className="sr-only" htmlFor="filter-area">Area or estate</label>
          <input
            id="filter-area"
            value={value.area}
            onChange={(e) => set("area", e.target.value)}
            placeholder="Area or estate, e.g. Yaba"
            className={`${field} placeholder:text-muted`}
          />
        </div>
      </fieldset>

      <fieldset className="min-w-0">
        <legend className="mb-2.5 text-meta font-semibold">Bedrooms</legend>
        <div className="flex flex-wrap gap-2">
          {BEDROOM_TYPES.map((b) => {
            const on = value.bedrooms.includes(b);
            return (
              <button
                key={b}
                type="button"
                aria-pressed={on}
                title={BEDROOM_TYPE_LABELS[b]}
                onClick={() => set("bedrooms", on ? value.bedrooms.filter((x) => x !== b) : [...value.bedrooms, b])}
                className={`pressable rounded-full border ${chip} ${
                  on ? "border-primary bg-primary font-semibold text-on-primary" : "border-line bg-field text-ink"
                }`}
              >
                {SHORT_BEDROOM[b]}
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="min-w-0">
        <legend className="mb-2.5 text-meta font-semibold">Rent per year</legend>
        <div className="flex items-center gap-2.5">
          <PriceInput label="Minimum rent" placeholder="Min" value={value.minPrice} onChange={(n) => set("minPrice", n)} />
          <span aria-hidden="true" className="text-muted">–</span>
          <PriceInput label="Maximum rent" placeholder="Max" value={value.maxPrice} onChange={(n) => set("maxPrice", n)} />
        </div>
      </fieldset>

      <div className="flex flex-col">
        <Toggle
          label="Verified posters only"
          hint="Poster's NIN has been checked"
          checked={value.verifiedOnly}
          onChange={(v) => set("verifiedOnly", v)}
        />
        <Toggle
          label="Has a video tour"
          hint="See inside before you pay to view"
          checked={value.hasVideo}
          onChange={(v) => set("hasVideo", v)}
        />
      </div>
    </div>
  );
}

function PriceInput({
  label,
  placeholder,
  value,
  onChange,
}: {
  label: string;
  placeholder: string;
  value: number | null;
  onChange: (n: number | null) => void;
}) {
  return (
    <label className="flex h-12 min-w-0 flex-1 items-center gap-1.5 rounded-[var(--radius-control)] border border-line bg-field px-3.5 text-muted focus-within:border-primary">
      <span aria-hidden="true">₦</span>
      <span className="sr-only">{label}</span>
      <input
        size={1}
        inputMode="numeric"
        placeholder={placeholder}
        value={value == null ? "" : value.toLocaleString("en-NG")}
        onChange={(e) => {
          const digits = e.target.value.replace(/[^\d]/g, "");
          onChange(digits ? Number(digits) : null);
        }}
        className="min-w-0 flex-1 bg-transparent text-body text-ink outline-none placeholder:text-muted"
      />
    </label>
  );
}

function Toggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex min-h-14 cursor-pointer items-center justify-between gap-4 border-t border-line py-2 last:border-b">
      <span>
        <span className="block text-body font-medium">{label}</span>
        <span className="block text-meta text-muted">{hint}</span>
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span
        aria-hidden="true"
        className="relative h-8 w-[52px] flex-none rounded-full bg-ink/20 transition-colors peer-checked:bg-primary peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary"
      >
        <span
          className={`absolute top-[3px] h-[26px] w-[26px] rounded-full bg-white shadow transition-[left] ${
            checked ? "left-[23px]" : "left-[3px]"
          }`}
        />
      </span>
    </label>
  );
}

export function FilterSheet({
  open,
  value,
  resultCount,
  onApply,
  onClose,
}: {
  open: boolean;
  value: ListingFilters;
  resultCount?: number | null;
  onApply: (next: ListingFilters) => void;
  onClose: () => void;
}) {
  // Edits are staged here and only applied on "Show results", so the feed behind
  // the sheet doesn't reload on every tap.
  const [draft, setDraft] = useState(value);
  const closeRef = useRef<HTMLButtonElement>(null);

  // Re-seed the draft each time the sheet opens (adjusting state during render,
  // React's recommended alternative to a setState-in-effect).
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setDraft(value);
  }

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 lg:hidden">
      <div aria-hidden="true" className="animate-fade-in absolute inset-0 bg-scrim" onClick={onClose} />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="filters-title"
        className="animate-sheet-up absolute inset-x-0 bottom-0 flex max-h-[88dvh] flex-col rounded-t-[var(--radius-sheet)] bg-card shadow-[0_-12px_40px_-12px_rgba(0,0,0,0.3)]"
      >
        <div aria-hidden="true" className="mx-auto mb-1 mt-2.5 h-[5px] w-10 rounded-full bg-ink/20" />
        <div className="flex items-center justify-between py-1.5 pl-6 pr-3">
          <h2 id="filters-title" className="font-display text-heading font-semibold">
            Filters
          </h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close filters"
            className="pressable flex h-11 w-11 items-center justify-center rounded-full bg-paper"
          >
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-6 pb-4 pt-2">
          <FilterPanel value={draft} onChange={setDraft} />
        </div>
        <div className="pb-safe-lg flex gap-3 border-t border-line px-6 pt-4">
          <button
            type="button"
            onClick={() => setDraft({ ...EMPTY_FILTERS, q: draft.q, sort: draft.sort })}
            className="h-14 px-3 text-body font-semibold underline underline-offset-4"
          >
            Clear all
          </button>
          <button
            type="button"
            onClick={() => {
              onApply(draft);
              onClose();
            }}
            className="pressable h-14 flex-1 rounded-[var(--radius-control)] bg-primary text-body font-semibold text-on-primary"
          >
            {resultCount != null ? `Show results` : "Apply filters"}
          </button>
        </div>
      </section>
    </div>
  );
}
