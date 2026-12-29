// frontend/app/notifications/page.tsx
"use client";

import Link from "next/link";
import { PushToggle } from "@/components/settings/PushToggle";
import { AppScreen } from "@/components/app/AppScreen";
import { BottomNav } from "@/components/app/BottomNav";
import { RequireAuth } from "@/components/app/RequireAuth";
import { useCachedData } from "@/lib/use-cached-data";
import { getNotifications, markNotificationRead, markAllNotificationsRead } from "@/lib/api/notifications";

function timeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const hours = Math.floor(diffMs / 3_600_000);
  if (hours < 1) return "Just now";
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function NotificationsContent() {
  const { data, refresh } = useCachedData("notifications-list", getNotifications);

  const handleOpen = async (id: string, read: boolean) => {
    if (!read) {
      await markNotificationRead(id);
      refresh();
    }
  };

  return (
    <AppScreen bottomNav={<BottomNav />}>
      <div className="flex items-center justify-between px-5 pt-6">
        <div className="font-display text-title font-semibold">Notifications</div>
        {data && data.unreadCount > 0 && (
          <button
            onClick={async () => {
              await markAllNotificationsRead();
              refresh();
            }}
            className="text-meta font-semibold text-blue"
          >
            Mark all read
          </button>
        )}
      </div>

      <div className="mt-4 px-5">
        <PushToggle />
      </div>

      <div className="mt-3 px-5 pb-6">
        {!data || data.notifications.length === 0 ? (
          <div className="py-10 text-center text-meta text-muted">No notifications yet.</div>
        ) : (
          data.notifications.map((n) => {
            const body = (
              <div
                className={`mb-2 rounded-2xl border p-3.5 ${
                  n.read ? "border-line" : "border-blue/30 bg-blue/5"
                }`}
              >
                <div className="mb-0.5 text-meta font-semibold">{n.title}</div>
                <div className="mb-1 text-meta text-ink/65">{n.message}</div>
                <div className="text-caption text-muted">{timeAgo(n.createdAt)}</div>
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
              <Link key={n.id} href={href} onClick={() => handleOpen(n.id, n.read)}>
                {body}
              </Link>
            ) : (
              <div key={n.id} onClick={() => handleOpen(n.id, n.read)}>
                {body}
              </div>
            );
          })
        )}
      </div>
    </AppScreen>
  );
}

export default function NotificationsPage() {
  return (
    <RequireAuth>
      <NotificationsContent />
    </RequireAuth>
  );
}
