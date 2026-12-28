"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getUserActivity, staffErrorMessage, type UserActivityListing } from "@/lib/api/admin";
import { formatNaira } from "@/lib/format";

type Activity = Awaited<ReturnType<typeof getUserActivity>>;

function List({ title, items, empty }: { title: string; items: UserActivityListing[]; empty: string }) {
  return (
    <div className="mb-3.5">
      <div className="mb-1 text-caption font-semibold uppercase tracking-[0.08em] text-muted">
        {title} ({items.length})
      </div>
      {items.length === 0 ? (
        <div className="text-grey">{empty}</div>
      ) : (
        <ul className="divide-y divide-line-admin rounded-[10px] border border-line-admin bg-white">
          {items.map((l) => (
            <li key={l.id}>
              <Link href={`/admin/listings/${l.id}`} className="block min-h-11 px-3 py-2 hover:bg-paper">
                <span className="block font-semibold text-blue">{l.title}</span>
                <span className="block text-grey">
                  {[l.area, formatNaira(l.price), l.status.replace("_", " ")].filter(Boolean).join(" · ")}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** One user's live listings and watchlist, loaded when their row is opened. */
export function UserActivity({ userId }: { userId: string }) {
  const [data, setData] = useState<Activity | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getUserActivity(userId)
      .then((d) => !cancelled && setData(d))
      .catch((err) => !cancelled && setError(staffErrorMessage(err)));
    return () => {
      cancelled = true;
    };
  }, [userId]);

  if (error) return <div role="alert" className="mb-3.5 text-red">{error}</div>;
  if (!data) return <div className="mb-3.5 text-grey">Loading listings and watchlist…</div>;
  return (
    <>
      <List title="Live listings" items={data.listings} empty="No live listings." />
      <List title="Watchlist" items={data.watchlist} empty="Nothing saved." />
    </>
  );
}
