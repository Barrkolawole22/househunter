"use client";

import { useState } from "react";
import { Btn } from "@/components/admin/DataTable";
import { WarningIcon } from "@/components/icons/Icons";
import { useCachedData } from "@/lib/use-cached-data";
import { getDisputes, resolveDispute, flagRenterFromComplaint, dismissComplaint, messageRenterFromComplaint } from "@/lib/api/admin";
import { formatNaira } from "@/lib/format";
import type { Dispute, Complaint } from "@/lib/types";

export default function AdminDisputesPage() {
  const { data, isLoading, refresh } = useCachedData<{
    disputes: Dispute[];
    complaints: Complaint[];
  }>("admin-disputes", getDisputes);
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleResolve = async (id: string, action: "approve" | "deny" | "request_more_evidence") => {
    setBusyId(id);
    await resolveDispute(id, action);
    setBusyId(null);
    refresh();
  };

  const handleFlagRenter = async (id: string) => {
    const reason = window.prompt("Reason for flagging this renter?");
    if (!reason) return;
    setBusyId(id);
    await flagRenterFromComplaint(id, reason);
    setBusyId(null);
    refresh();
  };

  const handleDismiss = async (id: string) => {
    setBusyId(id);
    await dismissComplaint(id);
    setBusyId(null);
    refresh();
  };

  const handleMessageRenter = async (id: string) => {
    const message = window.prompt("Message to send to this renter:");
    if (!message) return;
    setBusyId(id);
    try {
      await messageRenterFromComplaint(id, message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      <div className="mb-4.5">
        <div className="font-display text-title font-semibold">Disputes</div>
        <div className="mt-0.5 text-caption text-grey">
          {isLoading ? "Loading…" : `${data?.disputes.length ?? 0} open Tier 1 claims`}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <div>
          <div className="mb-2.5 text-meta font-semibold">Tier 1 refund claims</div>
          {(data?.disputes ?? []).map((dispute) => (
            <div key={dispute.id} className="mb-3.5 rounded-[14px] border border-line-admin bg-white p-4">
              <div className="mb-2.5 flex items-start justify-between">
                <div>
                  <div className="text-meta font-semibold">
                    Claim {dispute.claimNumber} · {dispute.renterName}
                  </div>
                  <div className="text-caption text-grey">{dispute.listingTitle}</div>
                </div>
                {dispute.slaBreached && (
                  <div className="flex items-center gap-1 rounded-full bg-red-soft px-2 py-1 text-caption font-semibold text-red">
                    <WarningIcon size={11} />
                    SLA breached
                  </div>
                )}
              </div>
              <div className="mb-2.5 rounded-[10px] bg-paper px-3 py-2.5 text-meta">
                <span className="font-semibold">Reason: </span>
                {dispute.reason}
              </div>
              <div className="mb-3 flex gap-1.5">
                {Array.from({ length: dispute.evidenceCount }).map((_, i) => (
                  <div key={i} className="h-14 w-14 rounded-lg bg-primary" />
                ))}
              </div>
              <div className="mb-3 flex items-center justify-between text-caption text-grey">
                <span>Submitted {dispute.submittedHoursAgo}h ago</span>
                <span className="font-data font-semibold text-ink">
                  {formatNaira(dispute.depositAmount)} deposit
                </span>
              </div>
              <div className="flex gap-1.5">
                <Btn
                  variant="approve"
                  disabled={busyId === dispute.id}
                  onClick={() => handleResolve(dispute.id, "approve")}
                >
                  Approve refund
                </Btn>
                <Btn
                  variant="reject"
                  disabled={busyId === dispute.id}
                  onClick={() => handleResolve(dispute.id, "deny")}
                >
                  Deny
                </Btn>
                <Btn disabled={busyId === dispute.id} onClick={() => handleResolve(dispute.id, "request_more_evidence")}>
                  Request more evidence
                </Btn>
              </div>
            </div>
          ))}
        </div>

        <div>
          <div className="mb-2.5 text-meta font-semibold">Occupant complaints</div>
          {(data?.complaints ?? []).map((c) => (
            <div key={c.id} className="mb-3.5 rounded-[14px] border border-line-admin bg-white p-4">
              <div className="mb-1 text-meta font-semibold">{c.type}</div>
              <div className="mb-2 text-caption text-grey">
                Filed by {c.filedBy} · {c.slotLabel}
              </div>
              <div className="mb-3 rounded-[10px] bg-paper px-3 py-2.5 text-meta italic text-ink/70">
                &ldquo;{c.note}&rdquo;
              </div>
              <div className="flex gap-1.5">
                <Btn disabled={busyId === c.id} onClick={() => handleMessageRenter(c.id)}>
                  Message renter
                </Btn>
                <Btn disabled={busyId === c.id} onClick={() => handleDismiss(c.id)}>
                  Dismiss
                </Btn>
                <Btn variant="reject" disabled={busyId === c.id} onClick={() => handleFlagRenter(c.id)}>
                  Flag renter
                </Btn>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
