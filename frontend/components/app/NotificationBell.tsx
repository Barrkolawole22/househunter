"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BellIcon } from "@/components/icons/Icons";
import { useCachedData } from "@/lib/use-cached-data";
import { getNotifications, markNotificationRead, markAllNotificationsRead } from "@/lib/api/notifications";
import { useAuth } from "@/lib/auth-context";

function timeAgo(iso: string): string {
  const hours = Math.floor((Date.now() - new Date(iso).getTime()) / 3_600_000);
  if (hours < 1) return "Just now";
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

/**
 * Rendered only for a signed-in user. The bell used to mount (and fetch) for
 * logged-out visitors too and just hide itself, so every page load made two
 * pointless requests that came back 401. The cache key includes the user id, so
 * after switching accounts the previous person's notifications never flash up.
 */
export function NotificationBell() {
  const { isLoggedIn, user } = useAuth();
  if (!isLoggedIn || !user) return null;
  return <SignedInBell key={user.id} userId={user.id} />;
}

function SignedInBell({ userId }: { userId: string }) {
  const { data, refresh } = useCachedData(`notifications-badge:${userId}`, getNotifications, { onError: "return" });
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  // useCachedData only fetches once on mount, so without this a new notification
  // (chat message, booking, reminder) never showed up until a full page reload.
  useEffect(() => {
    const interval = setInterval(refresh, 20000);
    return () => clearInterval(interval);
  }, [refresh]);

  useEffect(() => {
    if (open) refresh();
  }, [open, refresh]);

  useEffect(() => {
    if (!open) return;
    const handleClick = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [open]);

  const unreadCount = data?.unreadCount ?? 0;
  const items = data?.notifications ?? [];

  return (
    <div className="relative" ref={wrapperRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"}
        aria-expanded={open}
        className="pressable relative flex h-11 w-11 items-center justify-center rounded-full text-ink hover:bg-paper-2"
      >
        <BellIcon size={22} />
        {unreadCount > 0 && (
          <span className="absolute right-1 top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-card bg-red px-1 text-caption font-bold leading-none text-white">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-[calc(100%+6px)] z-20 max-h-[360px] w-[300px] overflow-y-auto rounded-2xl border border-line bg-card p-1.5 shadow-[0_16px_40px_-12px_rgba(23,24,28,0.3)]">
          <div className="flex items-center justify-between px-2 py-1.5">
            <div className="text-meta font-semibold">Notifications</div>
            {unreadCount > 0 && (
              <button
                onClick={async () => {
                  await markAllNotificationsRead();
                  refresh();
                }}
                className="text-caption font-semibold text-primary"
              >
                Mark all read
              </button>
            )}
          </div>

          {items.length === 0 ? (
            <div className="px-2 py-6 text-center text-caption text-muted">Nothing yet.</div>
          ) : (
            items.slice(0, 12).map((n) => {
              const row = (
                <div
                  className={`mb-1 rounded-xl px-2.5 py-2 ${n.read ? "" : "bg-blue/5"}`}
                  onClick={async () => {
                    if (!n.read) {
                      await markNotificationRead(n.id);
                      refresh();
                    }
                    setOpen(false);
                  }}
                >
                  <div className="text-meta font-semibold">{n.title}</div>
                  <div className="text-caption text-ink/60">{n.message}</div>
                  <div className="mt-0.5 text-caption text-muted">{timeAgo(n.createdAt)}</div>
                </div>
              );
              // A chat-message notification opens the chat thread, an expired-slots
              // reminder opens the availability page — everything else with a
              // listingId still goes to the listing page.
              const href =
                n.type === "new_message" && n.applicationId
                  ? `/inspection/${n.applicationId}/chat`
                  : n.type === "listing_slots_expired" && n.listingId
                    ? `/post/availability/${n.listingId}`
                    : n.type === "referral_reward"
                      ? "/profile#invite"
                    : n.type === "support_ticket_new" || n.type === "support_customer_reply"
                    ? "/cs/support"
                    : n.type === "listing_submitted"
                    ? "/admin/listings"
                    : n.type === "phone_reverify"
                    ? "/profile"
                    : n.type === "listing_submitted_cs"
                    ? "/cs/listings"
                    : n.type === "support_escalated"
                    ? "/admin/support"
                    : n.type === "support_reply"
                    ? "/support"
                      : n.listingId
                        ? `/listings/${n.listingId}`
                        : null;
              return href ? (
                <Link key={n.id} href={href} onClick={() => setOpen(false)}>
                  {row}
                </Link>
              ) : (
                <div key={n.id}>{row}</div>
              );
            })
          )}

          <Link
            href="/notifications"
            onClick={() => setOpen(false)}
            className="mt-1 block rounded-xl px-2.5 py-2 text-center text-caption font-semibold text-blue"
          >
            See all
          </Link>
        </div>
      )}
    </div>
  );
}
