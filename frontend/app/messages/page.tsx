"use client";

import Link from "next/link";
import { AppScreen } from "@/components/app/AppScreen";
import { TopBar } from "@/components/app/TopBar";
import { BottomNav } from "@/components/app/BottomNav";
import { RequireAuth } from "@/components/app/RequireAuth";
import { useCachedData, isList } from "@/lib/use-cached-data";
import { getThreads, type ChatThread } from "@/lib/api/messages";

function timeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d`;
  return new Date(iso).toLocaleDateString();
}

function ThreadRow({ thread }: { thread: ChatThread }) {
  const preview = thread.lastMessage
    ? `${thread.lastMessage.mine ? "You: " : ""}${thread.lastMessage.body}`
    : "No messages yet";

  return (
    <Link
      href={`/inspection/${thread.applicationId}/chat`}
      className="flex items-center gap-3 border-b border-line px-5 py-3.5"
    >
      <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full bg-paper-2 text-body font-semibold text-ink/60">
        {thread.otherPartyName ? thread.otherPartyName[0].toUpperCase() : "?"}
      </div>
      <div className="min-w-0 flex-1">
        <div className="mb-0.5 flex items-center justify-between gap-2">
          <span className="truncate text-meta font-semibold">
            {thread.otherPartyName || (thread.party === "poster" ? "Customer" : "Poster")}
          </span>
          {thread.lastMessage && (
            <span className="flex-shrink-0 text-caption text-muted">{timeAgo(thread.lastMessage.createdAt)}</span>
          )}
        </div>
        <div className="truncate text-caption text-muted">{thread.listingTitle}</div>
        <div
          className={`mt-0.5 truncate text-meta ${thread.unreadCount > 0 ? "font-semibold text-ink" : "text-muted"}`}
        >
          {preview}
        </div>
      </div>
      {thread.unreadCount > 0 && (
        <span className="flex h-[20px] min-w-[20px] flex-shrink-0 items-center justify-center rounded-full bg-red px-1.5 text-caption font-bold text-white">
          {thread.unreadCount > 9 ? "9+" : thread.unreadCount}
        </span>
      )}
    </Link>
  );
}

function MessagesPage() {
  const { data, isLoading } = useCachedData("message-threads", () => getThreads().then((r) => r.threads), { validate: isList });

  return (
    <AppScreen bottomNav={<BottomNav />}>
      <TopBar locationLabel="Messages" />

      {isLoading || !data ? (
        <div className="px-5 pt-10 text-center text-meta text-muted">Loading…</div>
      ) : data.length === 0 ? (
        <div className="px-5 pt-14 text-center">
          <div className="mb-1.5 font-display text-body font-semibold">No conversations yet</div>
          <div className="text-meta leading-relaxed text-muted">
            Messages with posters and customers show up here once you&apos;ve applied to a listing or someone
            applies to yours.
          </div>
        </div>
      ) : (
        <div>
          {data.map((thread) => (
            <ThreadRow key={thread.applicationId} thread={thread} />
          ))}
        </div>
      )}
    </AppScreen>
  );
}

export default function Messages() {
  return (
    <RequireAuth>
      <MessagesPage />
    </RequireAuth>
  );
}
