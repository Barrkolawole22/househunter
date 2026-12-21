"use client";

import { useState } from "react";
import { Btn } from "@/components/admin/DataTable";
import { CheckIcon } from "@/components/icons/Icons";
import { resolveUploadUrl, ApiError } from "@/lib/api-client";
import { useCachedData } from "@/lib/use-cached-data";
import { useAuth } from "@/lib/auth-context";
import {
  getAdminListing,
  approveListing,
  rejectListing,
  logLandlordCall,
  confirmLandlordCall,
  takeDownListing,
  staffErrorMessage,
} from "@/lib/api/admin";
import type { AdminListingDetail, CallLogOutcome } from "@/lib/types";

function CheckLine({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 border-b border-line-admin py-2 text-meta last:border-b-0">
      {ok ? (
        <span className="flex h-4 w-4 flex-shrink-0 items-center justify-center rounded-full bg-green">
          <CheckIcon size={9} className="text-white" />
        </span>
      ) : (
        <span className="h-4 w-4 flex-shrink-0 rounded-full bg-amber" />
      )}
      {children}
    </div>
  );
}

const OUTCOMES: { id: CallLogOutcome; label: string }[] = [
  { id: "no_answer", label: "No answer" },
  { id: "confirmed", label: "Confirmed" },
  { id: "denied", label: "Denied" },
  { id: "callback_requested", label: "Callback requested" },
  { id: "other", label: "Other" },
];

export function ListingReviewPanel({ id }: { id: string }) {
  const { user } = useAuth();
  const canDecide = user?.role === "admin";
  const { data: listing, refresh } = useCachedData<AdminListingDetail | null>(
    `admin-listing-${id}`,
    () => getAdminListing(id)
  );
  const [note, setNote] = useState("");
  const [outcome, setOutcome] = useState<CallLogOutcome>("no_answer");
  const [submittingLog, setSubmittingLog] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [deciding, setDeciding] = useState(false);
  const [decisionError, setDecisionError] = useState<string | null>(null);

  if (!listing) return null;

  const decidable = listing.status === "pending_review" || listing.status === "flagged";

  const handleLogAttempt = async () => {
    if (!note.trim()) return;
    setSubmittingLog(true);
    try {
      await logLandlordCall(id, note.trim(), outcome);
      setNote("");
      refresh();
    } finally {
      setSubmittingLog(false);
    }
  };

  const handleMarkConfirmed = async () => {
    setConfirming(true);
    try {
      await confirmLandlordCall(id);
      refresh();
    } finally {
      setConfirming(false);
    }
  };

  const handleApprove = async () => {
    setDecisionError(null);
    setDeciding(true);
    try {
      await approveListing(id);
      refresh();
    } catch (err) {
      setDecisionError(err instanceof ApiError ? err.message : "Couldn't approve this listing.");
    } finally {
      setDeciding(false);
    }
  };

  const handleReject = async () => {
    const reason = window.prompt("Reason for rejecting (shown to the poster):");
    if (reason === null) return;
    setDecisionError(null);
    setDeciding(true);
    try {
      await rejectListing(id, reason.trim() || undefined);
      refresh();
    } catch (err) {
      setDecisionError(err instanceof ApiError ? err.message : "Couldn't reject this listing.");
    } finally {
      setDeciding(false);
    }
  };

  const handleTakeDown = async () => {
    const reason = window.prompt("Take this listing down? Renters waiting on it get their viewing deposit back.\n\nReason (kept on record):");
    if (!reason || reason.trim().length < 3) return;
    setDecisionError(null);
    setDeciding(true);
    try {
      const r = await takeDownListing(id, reason.trim());
      setDecisionError(null);
      window.alert(`Taken down. ${r.refunded} renter(s) refunded.`);
      refresh();
    } catch (err) {
      setDecisionError(staffErrorMessage(err, "Couldn't take this listing down."));
    } finally {
      setDeciding(false);
    }
  };

  const v = listing.verification;
  // Batch 16: approval refuses a poster without a verified phone; say so up front.
  const phoneBlocks = v.posterPhoneVerified === false;

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <div>
          <div className="font-display text-title font-semibold">{listing.title}</div>
          <div className="mt-0.5 text-caption text-grey">
            Submitted by {listing.poster.name} · {listing.postedDaysAgo} days ago
          </div>
          <div className="mt-0.5 text-caption text-grey">
            {listing.poster.email || "No email on file"} · {listing.poster.phone || "No phone on file"}
          </div>
        </div>
        {canDecide &&
          (decidable ? (
            <div className="flex gap-1.5">
              <Btn
                variant="approve"
                disabled={deciding || phoneBlocks}
                onClick={handleApprove}
                title={phoneBlocks ? "The poster must verify their phone number first" : undefined}
              >
                {deciding ? "…" : "Approve listing"}
              </Btn>
              <Btn variant="reject" disabled={deciding} onClick={handleReject}>
                {deciding ? "…" : "Reject"}
              </Btn>
              {listing.status === "flagged" && (
                <Btn variant="reject" disabled={deciding} onClick={handleTakeDown}>
                  Take down
                </Btn>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <span className="rounded-full bg-paper px-3 py-1.5 text-caption font-semibold capitalize text-ink/60">
                {listing.status.replace(/_/g, " ")}
              </span>
              {listing.status === "live" && (
                <Btn variant="reject" disabled={deciding} onClick={handleTakeDown}>
                  Take down
                </Btn>
              )}
            </div>
          ))}
      </div>
      {decisionError && <div className="mb-3 text-meta text-red">{decisionError}</div>}
      {canDecide && decidable && phoneBlocks && (
        <div className="mb-3 rounded-lg bg-amber-soft px-3 py-2 text-meta">
          Can’t approve yet: the poster hasn’t verified their phone number. Ask them to verify it in the app, then refresh.
        </div>
      )}
      {listing.takedownReason && (
        <div className="mb-3 rounded-lg bg-red-soft px-3 py-2 text-meta text-red">Taken down: {listing.takedownReason}</div>
      )}

      <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr]">
        <div>
          <div className={`relative mb-2.5 h-[190px] overflow-hidden rounded-xl ${listing.thumbnailGradient}`}>
            {v.photoUrls[0] && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={resolveUploadUrl(v.photoUrls[0])} alt="" className="absolute inset-0 h-full w-full object-cover" />
            )}
          </div>
          <div className="rounded-[14px] border border-line-admin bg-white p-4">
            <div className="mb-3 text-meta font-semibold">Media checklist</div>
            {v.locationFlags?.map((flag) => (
              <div key={flag} role="alert" className="mb-2 rounded-lg bg-red-soft px-3 py-2 text-caption font-semibold text-red">
                {flag}
              </div>
            ))}
            {!v.mediaItems?.length && <CheckLine ok={false}>No photos or video</CheckLine>}
            <ul className="mb-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {v.mediaItems?.map((item) => (
                <li key={item.url ?? item.videoId} className="rounded-lg border border-line-admin p-1.5 text-caption">
                  {item.url ? (
                    <a href={resolveUploadUrl(item.url)} target="_blank" rel="noopener noreferrer">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={resolveUploadUrl(item.url)} alt="Listing photo" className="aspect-square w-full rounded-md object-cover" />
                    </a>
                  ) : (
                    <a
                      href={`https://iframe.videodelivery.net/${item.videoId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex aspect-square items-center justify-center rounded-md bg-paper font-semibold text-blue underline"
                    >
                      Play video
                    </a>
                  )}
                  <div className={`mt-1 font-semibold ${item.source === "live" ? "text-green" : "text-accent-ink"}`}>
                    {item.source === "live" ? "Live" : "Uploaded"}
                  </div>
                  {item.source === "live" && (
                    <div className="text-muted">
                      {item.distanceMeters ?? "?"} m from pin, accurate to {Math.round(item.accuracyMeters ?? 0)} m
                      <br />
                      {item.capturedAt &&
                        new Date(item.capturedAt).toLocaleString("en-NG", { timeZone: "Africa/Lagos", dateStyle: "medium", timeStyle: "short" })}
                    </div>
                  )}
                  {item.flags.map((flag) => (
                    <div key={flag} className="font-semibold text-red">{flag}</div>
                  ))}
                </li>
              ))}
            </ul>
            <CheckLine ok={!!v.tenancyDocumentUrl}>
              {v.tenancyDocumentUrl ? (
                <a
                  href={resolveUploadUrl(v.tenancyDocumentUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue underline"
                >
                  Tenancy agreement uploaded
                </a>
              ) : (
                "Tenancy agreement missing"
              )}
            </CheckLine>
            <CheckLine ok={Boolean(v.pinLive)}>
              {v.pinLive ? "Live GPS pin" : "No live GPS pin"}{v.gpsAccuracy ? `, accuracy ~${Math.round(v.gpsAccuracy)}m` : ""}
            </CheckLine>
          </div>
        </div>
        <div>
          {v.posterPhoneVerified !== undefined && (
            <div className="mb-4 rounded-[14px] border border-line-admin bg-white p-4">
              <div className="mb-1 text-meta font-semibold">Required to go live</div>
              <CheckLine ok={v.posterPhoneVerified}>
                {v.posterPhoneVerified ? "Poster’s phone number is verified" : "Poster’s phone number is not verified yet"}
              </CheckLine>
            </div>
          )}
          <div className="mb-4 rounded-[14px] border border-line-admin bg-white p-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="text-meta font-semibold">Verification status</div>
              {(() => {
                const verified = v.ninMatch || v.landlordConfirmed || Boolean(v.tenancyDocumentUrl);
                return (
                  <span
                    className={`rounded-full px-2.5 py-1 text-caption font-bold uppercase tracking-wide ${
                      verified ? "bg-green/15 text-green" : "bg-amber/15 text-accent-ink"
                    }`}
                  >
                    {verified ? "Verified" : "Not verified"}
                  </span>
                );
              })()}
            </div>
            <div className="mb-3 text-caption text-muted">
              Verified if any one of the three checks below passes — a poster doesn&apos;t need all three.
            </div>
            <CheckLine ok={v.ninMatch}>
              {v.ninMatch ? `NIN verified: ${v.ninMatchedName ?? listing.poster.name}` : "NIN not yet verified (optional)"}
            </CheckLine>
            <CheckLine ok={v.landlordConfirmed}>
              {v.landlordConfirmed
                ? "Landlord confirmed"
                : `Landlord not yet reached — ${listing.callLog.length} attempt(s) logged`}
            </CheckLine>
            <CheckLine ok={Boolean(v.tenancyDocumentUrl)}>
              {v.tenancyDocumentUrl ? (
                <a
                  href={resolveUploadUrl(v.tenancyDocumentUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue underline"
                >
                  View tenancy agreement
                </a>
              ) : (
                "No tenancy agreement uploaded"
              )}
            </CheckLine>
          </div>
          <div className="rounded-[14px] border border-line-admin bg-white p-4">
            <div className="mb-2 text-meta font-semibold">Landlord confirmation call log</div>

            {listing.callLog.length > 0 && (
              <div className="mb-2.5 max-h-[120px] space-y-1.5 overflow-y-auto">
                {listing.callLog.map((entry) => (
                  <div key={entry.id} className="rounded-[8px] bg-paper px-2.5 py-1.5 text-caption">
                    <span className="font-semibold capitalize">{entry.outcome.replace(/_/g, " ")}</span>{" "}
                    — {entry.note}
                  </div>
                ))}
              </div>
            )}

            <select
              value={outcome}
              onChange={(e) => setOutcome(e.target.value as CallLogOutcome)}
              className="mb-2 w-full rounded-[10px] border border-line-admin p-2 text-caption"
            >
              {OUTCOMES.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Log call outcome..."
              className="min-h-[60px] w-full resize-none rounded-[10px] border border-line-admin p-2.5 text-caption focus:outline-none focus:ring-1 focus:ring-blue"
            />
            <div className="mt-2 flex gap-1.5">
              <Btn onClick={handleLogAttempt}>{submittingLog ? "Logging…" : "Log attempt"}</Btn>
              <Btn variant="approve" onClick={handleMarkConfirmed}>
                {confirming ? "Confirming…" : "Mark confirmed"}
              </Btn>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
