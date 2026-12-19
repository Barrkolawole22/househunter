"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AppScreen } from "@/components/app/AppScreen";
import { BottomNav } from "@/components/app/BottomNav";
import { TopBar } from "@/components/app/TopBar";
import { RequireAuth } from "@/components/app/RequireAuth";
import { PushToggle } from "@/components/settings/PushToggle";
import { deleteSavedSearch, getSavedSearches, updateSavedSearch, type SavedSearch } from "@/lib/api/savedSearches";
import { BEDROOM_TYPE_LABELS, type BedroomType } from "@/lib/listing-taxonomy";
import { formatNaira } from "@/lib/format";

function summary(s: SavedSearch): string {
  const f = s.filters ?? {};
  const parts: string[] = [];
  if (f.bedrooms)
    parts.push(
      f.bedrooms
        .split(",")
        .map((b) => BEDROOM_TYPE_LABELS[b as BedroomType] ?? b)
        .join(", ")
    );
  if (f.area || f.state) parts.push([f.area, f.state].filter(Boolean).join(", "));
  if (f.minPrice != null || f.maxPrice != null)
    parts.push(
      f.minPrice != null && f.maxPrice != null
        ? `${formatNaira(f.minPrice, true)}–${formatNaira(f.maxPrice, true)}`
        : f.maxPrice != null
          ? `under ${formatNaira(f.maxPrice, true)}`
          : `over ${formatNaira(f.minPrice!, true)}`
    );
  if (f.verifiedOnly === "true") parts.push("verified only");
  if (f.hasVideo === "true") parts.push("with video");
  if (f.q) parts.push(`"${f.q}"`);
  return parts.join(" · ");
}

function toQuery(s: SavedSearch) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(s.filters ?? {})) if (v !== undefined && v !== null && v !== "") sp.set(k, String(v));
  return sp.toString();
}

function SavedSearchesContent() {
  const [items, setItems] = useState<SavedSearch[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getSavedSearches()
      .then((r) => setItems(r.savedSearches))
      .catch(() => setError("Couldn't load your saved searches."));
  }, []);

  const toggle = async (s: SavedSearch) => {
    const next = !s.alertsEnabled;
    setItems((cur) => cur?.map((x) => (x.id === s.id ? { ...x, alertsEnabled: next } : x)) ?? null);
    try {
      await updateSavedSearch(s.id, { alertsEnabled: next });
    } catch {
      setItems((cur) => cur?.map((x) => (x.id === s.id ? { ...x, alertsEnabled: !next } : x)) ?? null);
    }
  };

  const remove = async (s: SavedSearch) => {
    const before = items;
    setItems((cur) => cur?.filter((x) => x.id !== s.id) ?? null);
    try {
      await deleteSavedSearch(s.id);
    } catch {
      setItems(before);
    }
  };

  return (
    <AppScreen bottomNav={<BottomNav />}>
      <TopBar locationLabel="Saved searches" />
      <div className="px-4 pb-10">
        <p className="mb-4 px-1 text-meta text-muted">
          When a new listing goes live that matches one of these, we&apos;ll tell you in the app, by email, and on this
          device if notifications are on.
        </p>

        <div className="mb-4">
          <PushToggle />
        </div>

        {error && <p className="px-1 text-body text-red">{error}</p>}
        {!items && !error && <div className="h-24 animate-skeleton rounded-[var(--radius-card)] bg-paper-2" />}
        {items?.length === 0 && (
          <div className="rounded-[var(--radius-card)] border border-dashed border-line px-6 py-10 text-center">
            <p className="font-display text-title font-semibold">No saved searches yet</p>
            <p className="mx-auto mt-1 max-w-sm text-meta text-muted">
              Set some filters on the home page, then tap &quot;Save search&quot;.
            </p>
            <Link href="/" className="pressable mt-5 inline-flex h-12 items-center rounded-[var(--radius-control)] bg-primary px-5 text-body font-semibold text-on-primary">
              Find homes
            </Link>
          </div>
        )}

        <ul className="flex flex-col gap-3">
          {items?.map((s) => (
            <li key={s.id} className="rounded-[var(--radius-card)] border border-line bg-card p-4">
              <div className="flex items-start justify-between gap-3">
                <Link href={`/?${toQuery(s)}`} className="min-w-0 flex-1">
                  <p className="truncate text-body font-semibold">{s.name}</p>
                  <p className="mt-0.5 text-meta text-muted">{summary(s) || "All homes"}</p>
                </Link>
                <button
                  type="button"
                  role="switch"
                  aria-checked={s.alertsEnabled}
                  aria-label={`Alerts for ${s.name}`}
                  onClick={() => toggle(s)}
                  className={`relative mt-0.5 h-8 w-[52px] flex-none rounded-full transition-colors ${s.alertsEnabled ? "bg-primary" : "bg-ink/20"}`}
                >
                  <span className={`absolute top-[3px] h-[26px] w-[26px] rounded-full bg-white shadow transition-[left] ${s.alertsEnabled ? "left-[23px]" : "left-[3px]"}`} />
                </button>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-line pt-3">
                <span className="text-caption text-muted">
                  {s.lastMatchedAt ? `Last match ${new Date(s.lastMatchedAt).toLocaleDateString("en-NG")}` : "No matches yet"}
                </span>
                <button type="button" onClick={() => remove(s)} className="h-9 text-meta font-semibold text-red">
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </AppScreen>
  );
}

export default function SavedSearchesPage() {
  return (
    <RequireAuth>
      <SavedSearchesContent />
    </RequireAuth>
  );
}
