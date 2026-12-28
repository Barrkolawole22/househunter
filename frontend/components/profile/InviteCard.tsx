"use client";

import { useEffect, useState } from "react";
import { getMyReferral, type ReferralSummary } from "@/lib/api/referrals";
import { formatNaira } from "@/lib/format";

/**
 * Invite friends. GoodNeighbour grows when people moving out post their place, so
 * every user gets a personal link. Uses the phone's share sheet where available
 * (WhatsApp is one tap away), otherwise copies the link.
 */
export function InviteCard() {
  const [data, setData] = useState<ReferralSummary | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    getMyReferral().then(setData).catch(() => {});
  }, []);

  if (!data) return null;

  const message = `I'm using GoodNeighbour to rent directly from people moving out, with no agent fees. Join with my link:`;
  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: "GoodNeighbour", text: message, url: data.shareUrl });
        return;
      } catch {
        // cancelled: fall through to copy
      }
    }
    await navigator.clipboard.writeText(`${message} ${data.shareUrl}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <section id="invite" aria-labelledby="invite-title" className="mb-4 rounded-[var(--radius-card)] bg-primary-soft p-5">
      <h2 id="invite-title" className="font-display text-title font-semibold text-primary-ink">
        Invite friends
      </h2>
      <p className="mt-1 text-meta text-primary-ink">
        {data.rewardAmount > 0
          ? `Get ${formatNaira(data.rewardAmount)} viewing credit when someone you invite completes their first lease.`
          : "Know someone moving out, or looking? Send them your link."}
      </p>
      <div className="mt-4 flex items-center gap-2">
        <code className="flex h-12 min-w-0 flex-1 items-center rounded-[var(--radius-control)] bg-card px-3.5 text-body font-semibold tracking-[0.12em]">
          {data.code}
        </code>
        <button
          type="button"
          onClick={share}
          className="pressable h-12 flex-none rounded-[var(--radius-control)] bg-primary px-5 text-body font-semibold text-on-primary"
        >
          {copied ? "Link copied" : "Share link"}
        </button>
      </div>
      {(data.joined > 0 || data.leased > 0) && (
        <p className="mt-3 text-meta text-primary-ink">
          {data.joined} joined · {data.leased} completed a lease
        </p>
      )}
    </section>
  );
}
