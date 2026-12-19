"use client";

/** Previous/next for paged admin tables (batch 16). */
export function Pager({
  page,
  total,
  limit,
  hasMore,
  onPage,
}: {
  page: number;
  total: number;
  limit: number;
  hasMore: boolean;
  onPage: (page: number) => void;
}) {
  if (total <= limit && page === 1) return null;
  const from = total === 0 ? 0 : (page - 1) * limit + 1;
  const to = Math.min(page * limit, total);
  return (
    <div className="-mt-2 mb-4 flex items-center justify-between gap-3 text-caption text-grey">
      <span>
        {from.toLocaleString("en-NG")}–{to.toLocaleString("en-NG")} of {total.toLocaleString("en-NG")}
      </span>
      <div className="flex gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
          className="min-h-11 rounded-[9px] border border-line-admin bg-white px-3.5 font-semibold text-ink disabled:opacity-40"
        >
          Previous
        </button>
        <button
          type="button"
          disabled={!hasMore}
          onClick={() => onPage(page + 1)}
          className="min-h-11 rounded-[9px] border border-line-admin bg-white px-3.5 font-semibold text-ink disabled:opacity-40"
        >
          Next
        </button>
      </div>
    </div>
  );
}

export const inputClass =
  "min-h-11 rounded-[10px] border border-line-admin bg-white px-3 text-meta outline-none focus:border-blue focus:ring-1 focus:ring-blue";
