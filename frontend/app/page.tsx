"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { AppScreen } from "@/components/app/AppScreen";
import { TopBar } from "@/components/app/TopBar";
import { BottomNav } from "@/components/app/BottomNav";
import { ListingCard } from "@/components/app/ListingCard";
import { FilterPanel, FilterSheet } from "@/components/app/FilterSheet";
import { HomeFeedSkeleton } from "@/components/ui/Skeleton";
import { LegalFooter } from "@/components/legal/LegalFooter";
import { searchListings } from "@/lib/api/listings";
import { createSavedSearch } from "@/lib/api/savedSearches";
import { useAuth } from "@/lib/auth-context";
import { getToken } from "@/lib/api-client";
import { idbGet, idbSet } from "@/lib/indexeddb";
import { BEDROOM_TYPE_LABELS } from "@/lib/listing-taxonomy";
import {
  EMPTY_FILTERS,
  SORT_LABELS,
  activeFilterCount,
  describeFilters,
  filtersFromSearchParams,
  filtersToSavedSearch,
  filtersToSearchParams,
  type ListingFilters,
} from "@/lib/listing-filters";
import type { Listing } from "@/lib/types";

// Leaflet is ~40KB and only needed when someone opens the map.
const MapView = dynamic(() => import("@/components/app/MapView").then((m) => m.MapView), {
  ssr: false,
  loading: () => <div className="h-[70dvh] min-h-[420px] animate-skeleton rounded-[var(--radius-card)] bg-paper-2" />,
});

const PAGE_SIZE = 20;

/**
 * Home feed, rebuilt on the search API:
 *  - filtering, sorting and paging happen on the server. The old page downloaded
 *    every listing and filtered in the browser, which grows without limit.
 *  - filters live in the URL, so a search can be shared, bookmarked, and survives
 *    refresh and the back button
 *  - search works on phones (the box used to be desktop-only)
 *  - grid or map view; "Save this search" turns the current filters into alerts
 */
function HomeFeed() {
  const router = useRouter();
  const params = useSearchParams();
  const { isLoggedIn } = useAuth();

  // First visit (batch 15): a logged-out visitor opening plain "/" for the first time
  // sees the /welcome homepage instead. /welcome sets hh_welcome_seen, so "Browse homes"
  // and every later visit land on this feed. Signed-in users and any URL with filters
  // are never redirected.
  useEffect(() => {
    if (params.toString() !== "") return;
    if (getToken()) return;
    try {
      if (window.localStorage.getItem("hh_welcome_seen")) return;
    } catch {
      return;
    }
    router.replace("/welcome");
  }, [params, router]);

  const filters = useMemo(() => filtersFromSearchParams(new URLSearchParams(params.toString())), [params]);
  const view = params.get("view") === "map" ? "map" : "grid";

  const [query, setQuery] = useState(filters.q);
  const [items, setItems] = useState<Listing[] | null>(null);
  const [total, setTotal] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | string>("idle");
  const [retry, setRetry] = useState(0);
  const requestId = useRef(0);

  const pushFilters = useCallback(
    (next: ListingFilters, extra?: { view?: "grid" | "map" }) => {
      const sp = filtersToSearchParams(next);
      const v = extra?.view ?? view;
      if (v === "map") sp.set("view", "map");
      const qs = sp.toString();
      router.replace(qs ? `/?${qs}` : "/", { scroll: false });
    },
    [router, view]
  );

  // Keep the box in step when the URL changes from outside (back button, chip removal).
  const [lastUrlQ, setLastUrlQ] = useState(filters.q);
  if (filters.q !== lastUrlQ) {
    setLastUrlQ(filters.q);
    setQuery(filters.q);
  }

  // Typing updates the URL (and so the results) after a short pause, not per key.
  useEffect(() => {
    if (query === filters.q) return;
    const t = setTimeout(() => pushFilters({ ...filters, q: query }), 400);
    return () => clearTimeout(t);
  }, [query, filters, pushFilters]);

  // First page: show the cached copy instantly, then refresh from the network.
  useEffect(() => {
    if (view === "map") return;
    const id = ++requestId.current;
    const cacheKey = `search:${filtersToSearchParams(filters).toString()}`;
    idbGet<{ items: Listing[]; total: number; hasMore: boolean }>(cacheKey).then((cached) => {
      if (cached && id === requestId.current) {
        setItems((cur) => cur ?? cached.items);
        setTotal((cur) => cur ?? cached.total);
      }
    });
    searchListings(filters, 1, PAGE_SIZE)
      .then((res) => {
        if (id !== requestId.current) return; // a newer search started meanwhile
        setItems(res.items);
        setTotal(res.total);
        setHasMore(res.hasMore);
        setPage(1);
        setError(null);
        idbSet(cacheKey, { items: res.items, total: res.total, hasMore: res.hasMore });
      })
      .catch(() => {
        if (id === requestId.current) setError("Couldn't load listings. Check your connection and try again.");
      });
  }, [filters, view, retry]);

  // Reset to the skeleton when the search itself changes (not on load-more).
  const filterKey = filtersToSearchParams(filters).toString();
  const [lastFilterKey, setLastFilterKey] = useState(filterKey);
  if (filterKey !== lastFilterKey) {
    setLastFilterKey(filterKey);
    setItems(null);
    setTotal(null);
    setSaveState("idle");
  }

  const loadMore = async () => {
    if (loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await searchListings(filters, page + 1, PAGE_SIZE);
      setItems((cur) => [...(cur ?? []), ...res.items.filter((n) => !(cur ?? []).some((c) => c.id === n.id))]);
      setPage(page + 1);
      setHasMore(res.hasMore);
    } catch {
      setError("Couldn't load more. Try again.");
    } finally {
      setLoadingMore(false);
    }
  };

  const saveSearch = async () => {
    if (!isLoggedIn) {
      router.push(`/login?next=${encodeURIComponent(`/?${filtersToSearchParams(filters).toString()}`)}`);
      return;
    }
    setSaveState("saving");
    try {
      await createSavedSearch({
        name: describeFilters(filters, (b) => BEDROOM_TYPE_LABELS[b]),
        filters: filtersToSavedSearch(filters),
      });
      setSaveState("saved");
    } catch (e) {
      setSaveState(e instanceof Error ? e.message : "Couldn't save this search.");
    }
  };

  const count = activeFilterCount(filters);
  const chips: { label: string; clear: ListingFilters }[] = [];
  if (filters.state) chips.push({ label: filters.state, clear: { ...filters, state: "" } });
  if (filters.area) chips.push({ label: filters.area, clear: { ...filters, area: "" } });
  for (const b of filters.bedrooms)
    chips.push({ label: BEDROOM_TYPE_LABELS[b], clear: { ...filters, bedrooms: filters.bedrooms.filter((x) => x !== b) } });
  if (filters.minPrice != null || filters.maxPrice != null)
    chips.push({ label: "Price range", clear: { ...filters, minPrice: null, maxPrice: null } });
  if (filters.verifiedOnly) chips.push({ label: "Verified only", clear: { ...filters, verifiedOnly: false } });
  if (filters.hasVideo) chips.push({ label: "Video tour", clear: { ...filters, hasVideo: false } });
  const canSave = count > 0 || filters.q.trim() !== "";

  const resultsHeading =
    total == null ? "Homes" : `${total.toLocaleString("en-NG")} ${total === 1 ? "home" : "homes"}${filters.state ? ` in ${filters.state}` : ""}`;

  return (
    <AppScreen bottomNav={<BottomNav />} wide surface="plain">
      <div className="lg:flex lg:gap-8">
        <aside aria-label="Filters" className="hidden w-[300px] flex-none lg:block">
          <div className="sticky top-8 rounded-[var(--radius-card)] bg-card p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-title font-semibold">Filters</h2>
              {count > 0 && (
                <button
                  type="button"
                  onClick={() => pushFilters({ ...EMPTY_FILTERS, q: filters.q, sort: filters.sort })}
                  className="h-9 text-meta font-semibold text-primary"
                >
                  Clear all
                </button>
              )}
            </div>
            <FilterPanel value={filters} onChange={(f) => pushFilters(f)} compact />
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <TopBar
            searchValue={query}
            onSearchChange={setQuery}
            onSearchSubmit={() => pushFilters({ ...filters, q: query })}
            onOpenFilters={() => setSheetOpen(true)}
            activeFilterCount={count}
          />

          {chips.length > 0 && (
            <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pb-3 lg:hidden">
              {chips.map((c) => (
                <button
                  key={c.label}
                  type="button"
                  onClick={() => pushFilters(c.clear)}
                  aria-label={`Remove filter: ${c.label}`}
                  className="pressable flex h-9 flex-none items-center gap-1.5 rounded-full bg-primary-soft pl-3.5 pr-2.5 text-meta font-medium text-ink"
                >
                  {c.label}
                  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                    <path d="M18 6 6 18M6 6l12 12" />
                  </svg>
                </button>
              ))}
              <button
                type="button"
                onClick={() => pushFilters({ ...EMPTY_FILTERS, q: filters.q, sort: filters.sort })}
                className="h-9 flex-none px-2 text-meta font-semibold text-primary"
              >
                Clear all
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-5 pb-4 lg:px-0 lg:pt-6">
            <h1 className="text-meta text-muted lg:font-display lg:text-display lg:font-semibold lg:tracking-tight lg:text-ink">
              <span className="font-semibold text-ink lg:font-semibold">{resultsHeading}</span>
            </h1>
            <div className="flex items-center gap-2">
              <div role="group" aria-label="View" className="flex rounded-xl bg-paper-2 p-1">
                {(["grid", "map"] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={view === v}
                    onClick={() => pushFilters(filters, { view: v })}
                    className={`h-9 rounded-[9px] px-3.5 text-meta ${view === v ? "bg-card font-semibold text-ink shadow-sm" : "font-medium text-muted"}`}
                  >
                    {v === "grid" ? "List" : "Map"}
                  </button>
                ))}
              </div>
              <label className="sr-only" htmlFor="sort">Sort</label>
              <select
                id="sort"
                value={filters.sort}
                onChange={(e) => pushFilters({ ...filters, sort: e.target.value as ListingFilters["sort"] })}
                className="h-11 rounded-xl border border-line bg-card px-3 text-meta font-medium text-ink outline-none focus:border-primary"
              >
                {Object.entries(SORT_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {canSave && (
            <div className="mx-4 mb-4 flex items-center justify-between gap-3 rounded-[var(--radius-control)] bg-accent-soft px-4 py-3 lg:mx-0">
              <p className="text-meta">
                {saveState === "saved"
                  ? "Saved. We'll tell you when a new listing matches."
                  : "Get alerted when a new listing matches these filters."}
              </p>
              {saveState !== "saved" && (
                <button
                  type="button"
                  onClick={saveSearch}
                  disabled={saveState === "saving"}
                  className="pressable h-10 flex-none rounded-xl bg-card px-3.5 text-meta font-semibold text-ink disabled:opacity-60"
                >
                  {saveState === "saving" ? "Saving…" : "Save search"}
                </button>
              )}
            </div>
          )}
          {saveState !== "idle" && saveState !== "saving" && saveState !== "saved" && (
            <p role="alert" className="-mt-2 mb-3 px-5 text-meta text-red lg:px-0">
              {saveState}
            </p>
          )}

          {view === "map" ? (
            <div className="px-4 lg:px-0">
              <MapView filters={filters} />
            </div>
          ) : error && !items ? (
            <div className="px-5 py-12 text-center">
              <p className="text-body">{error}</p>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setRetry((n) => n + 1);
                }}
                className="pressable mt-4 h-11 rounded-xl bg-primary px-5 text-meta font-semibold text-on-primary"
              >
                Try again
              </button>
            </div>
          ) : !items ? (
            <HomeFeedSkeleton />
          ) : items.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <p className="font-display text-title font-semibold">No homes match yet</p>
              <p className="mx-auto mt-1 max-w-sm text-meta text-muted">
                Try fewer filters, or save this search and we&apos;ll alert you when one goes live.
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-5 px-4 sm:grid-cols-2 lg:px-0 xl:grid-cols-3">
                {items.map((listing, i) => (
                  <ListingCard key={listing.id} listing={listing} priority={i < 2} />
                ))}
              </div>
              {hasMore && (
                <div className="mt-6 flex justify-center px-4">
                  <button
                    type="button"
                    onClick={loadMore}
                    disabled={loadingMore}
                    className="pressable h-12 w-full max-w-xs rounded-[var(--radius-control)] border border-line bg-card text-body font-semibold disabled:opacity-60"
                  >
                    {loadingMore ? "Loading…" : "Show more homes"}
                  </button>
                </div>
              )}
            </>
          )}

          <div className="pb-24 lg:pb-0">
            <LegalFooter />
          </div>
        </div>
      </div>

      <FilterSheet
        open={sheetOpen}
        value={filters}
        resultCount={total}
        onApply={(f) => pushFilters(f)}
        onClose={() => setSheetOpen(false)}
      />
    </AppScreen>
  );
}

export default function HomePage() {
  // useSearchParams needs a Suspense boundary so the page can still be prerendered.
  return (
    <Suspense
      fallback={
        <AppScreen bottomNav={<BottomNav />} wide surface="plain">
          <TopBar searchValue="" onSearchChange={() => {}} />
          <HomeFeedSkeleton />
        </AppScreen>
      }
    >
      <HomeFeed />
    </Suspense>
  );
}
