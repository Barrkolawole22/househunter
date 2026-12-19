// frontend/app/support/page.tsx
"use client";

import Link from "next/link";
import { AppScreen } from "@/components/app/AppScreen";
import { BottomNav } from "@/components/app/BottomNav";
import { RequireAuth } from "@/components/app/RequireAuth";
import { useCachedData, isList } from "@/lib/use-cached-data";
import { getMyTickets } from "@/lib/api/support";
import { SUPPORT_CATEGORY_LABELS } from "@/lib/support-categories";

function timeAgo(iso: string): string {
  const hours = Math.floor((Date.now() - new Date(iso).getTime()) / 3_600_000);
  if (hours < 1) return "Just now";
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function SupportContent() {
  const { data: tickets, isLoading } = useCachedData("my-tickets", getMyTickets, { validate: isList });

  return (
    <AppScreen bottomNav={<BottomNav />}>
      <div className="flex items-center justify-between px-5 pt-6">
        <div className="font-display text-title font-semibold">Support</div>
        <Link
          href="/support/new"
          className="rounded-full bg-green-accent px-3.5 py-1.5 text-meta font-semibold text-white"
        >
          New ticket
        </Link>
      </div>
      <div className="mb-4 px-5 text-meta text-muted">
        Each issue gets its own ticket, so we can track it properly.
      </div>

      <div className="px-5 pb-6">
        {isLoading ? (
          <div className="py-10 text-center text-meta text-muted">Loading…</div>
        ) : !tickets || tickets.length === 0 ? (
          <div className="rounded-2xl bg-paper px-4 py-8 text-center text-meta text-muted">
            No tickets yet — tap &quot;New ticket&quot; to reach our team.
          </div>
        ) : (
          tickets.map((t) => (
            <Link
              key={t.id}
              href={`/support/${t.id}`}
              className="mb-2.5 block rounded-2xl border border-line p-3.5"
            >
              <div className="mb-1 flex items-center justify-between">
                <span className="text-meta font-semibold">
                  {SUPPORT_CATEGORY_LABELS[t.category]} · #{t.ticketNumber}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-caption font-bold uppercase ${
                    t.status === "open" ? "bg-blue/10 text-blue" : "bg-paper-2 text-muted"
                  }`}
                >
                  {t.status}
                </span>
              </div>
              {t.relatedListingTitle && (
                <div className="mb-1 text-caption text-muted">Re: {t.relatedListingTitle}</div>
              )}
              <div className="truncate text-meta text-ink/60">{t.lastMessage}</div>
              <div className="mt-1 text-caption text-muted">{timeAgo(t.updatedAt)}</div>
            </Link>
          ))
        )}
      </div>
    </AppScreen>
  );
}

export default function SupportPage() {
  return (
    <RequireAuth>
      <SupportContent />
    </RequireAuth>
  );
}
