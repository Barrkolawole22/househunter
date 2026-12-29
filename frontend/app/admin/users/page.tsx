"use client";

import { useState, Fragment } from "react";
import { DataTable, Btn } from "@/components/admin/DataTable";
import { UserActivity } from "@/components/admin/UserActivity";
import { StatusPill } from "@/components/ui/StatusPill";
import { TableRowSkeleton } from "@/components/ui/Skeleton";
import { useCachedData, isObjectWith } from "@/lib/use-cached-data";
import {
  getUsersPage,
  suspendUser,
  reinstateUser,
  deleteUser,
  changeUserRole,
  decideNin,
  refundUser,
  resetUser2fa,
  requirePhoneReverify,
  staffErrorMessage,
  type Paged,
  type AdminUserWith2fa,
} from "@/lib/api/admin";
import { ApiError } from "@/lib/api-client";
import { formatNaira } from "@/lib/format";
import { useNow } from "@/lib/hooks/useNow";
import { useAuth } from "@/lib/auth-context";
import { Pager, inputClass } from "@/components/admin/Pager";

type RoleFilter = "" | "renter" | "staff" | "admin" | "cs";
type FlagFilter = "" | "suspended" | "flagged" | "locked_credit" | "nin_pending";

const AVATAR_TONES = ["bg-blue", "bg-green", "bg-navy", "bg-[#B4531F]", "bg-[#7A3E9D]", "bg-[#0F766E]"];
const avatarTone = (id: string) => AVATAR_TONES[parseInt(id.slice(-4), 36) % AVATAR_TONES.length] ?? "bg-navy";
const ROLE_TONE: Record<string, string> = {
  admin: "bg-navy text-white",
  cs: "bg-blue text-white",
  renter: "bg-primary-soft text-primary-ink",
};

/** Money that goes back to the user if their account is closed. */
const owedTo = (u: AdminUserWith2fa) =>
  (u.walletBreakdown?.withdrawable_unapplied ?? 0) + (u.walletBreakdown?.withdrawable_refunded ?? 0) + (u.heldBalance ?? 0);

function Money({ u }: { u: AdminUserWith2fa }) {
  const owed = owedTo(u);
  const credit = u.walletBreakdown?.locked_to_reuse ?? 0;
  if (!owed && !credit) return <span className="text-grey">{formatNaira(0)}</span>;
  return (
    <div className="rounded-[12px] border border-green bg-green-soft px-3 py-2 text-green">
      <div className="text-title font-bold tabular-nums">{formatNaira(owed)}</div>
      <div className="text-caption">
        {u.heldBalance ? `${formatNaira(u.heldBalance)} held on applications. ` : ""}
        {credit ? `Plus ${formatNaira(credit)} reusable credit. ` : ""}
        {u.bankAccount ? `${u.bankAccount.bankName} ******${u.bankAccount.accountNumber.slice(-4)}` : "No bank account linked"}
      </div>
    </div>
  );
}

/** Batch 16: role, NIN decision, refund and 2FA reset for one person. */
function UserActions({ u, onDone }: { u: AdminUserWith2fa; onDone: () => void }) {
  const { user: me } = useAuth();
  const [panel, setPanel] = useState<"" | "role" | "nin" | "refund">("");
  const [role, setRole] = useState<"renter" | "cs" | "admin">(u.role === "admin" || u.role === "cs" ? u.role : "renter");
  const [ninDecision, setNinDecision] = useState<"passed" | "failed">("passed");
  const [text, setText] = useState("");
  const [amount, setAmount] = useState("");
  const [source, setSource] = useState<"locked_to_reuse" | "goodwill">("locked_to_reuse");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const isMe = me?.id === u.id;
  const locked = u.walletBreakdown?.locked_to_reuse ?? 0;

  const run = async (fn: () => Promise<string>) => {
    setBusy(true);
    setMsg(null);
    try {
      const done = await fn();
      setMsg({ ok: true, text: done });
      setPanel("");
      setText("");
      setAmount("");
      onDone();
    } catch (err) {
      setMsg({ ok: false, text: staffErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };
  // White with a border: the expanded row's background is the same cream as Btn's default.
  const tab = (id: typeof panel, label: string, disabled = false) => (
    <button
      type="button"
      onClick={() => setPanel(panel === id ? "" : id)}
      disabled={disabled}
      title={disabled ? "You can't change your own role" : undefined}
      className={`min-h-11 rounded-[9px] border px-3.5 text-caption font-semibold disabled:opacity-40 ${
        panel === id ? "border-navy bg-navy text-white" : "border-line-admin bg-white text-ink"
      }`}
    >
      {panel === id ? "Close" : label}
    </button>
  );

  if (u.deletedAt) return null;
  return (
    <div className="mt-3 border-t border-line-admin pt-3">
      <div className="mb-2 text-caption font-semibold uppercase tracking-[0.08em] text-muted">STAFF ACTIONS</div>
      <div className="flex flex-wrap gap-1.5">
        {tab("role", "Change role", isMe)}
        {tab("nin", "NIN decision")}
        {tab("refund", "Refund")}
        {u.role !== "admin" && u.role !== "cs" && (
          <Btn
            disabled={busy}
            onClick={() => {
              if (!window.confirm(`Ask ${u.name} to verify their phone? Their listings stay live.`)) return;
              run(async () => {
                await requirePhoneReverify(u.id);
                return "Done. They've been notified and must verify again.";
              });
            }}
          >
            {u.phoneVerified ? "Re-verify phone" : "Remind to verify phone"}
          </Btn>
        )}
        {u.twoFactorEnabled && !isMe && (
          <Btn
            variant="reject"
            disabled={busy}
            onClick={() => {
              if (!window.confirm(`Turn off two-step sign-in for ${u.name}? Do this only if they've lost their phone. They'll be signed out.`)) return;
              run(async () => {
                await resetUser2fa(u.id);
                return "Two-step sign-in turned off. They can set it up again under Security.";
              });
            }}
          >
            Reset two-step sign-in
          </Btn>
        )}
      </div>

      {panel === "role" && (
        <form
          className="mt-2.5 flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!window.confirm(`Make ${u.name} ${role === "renter" ? "a normal account" : role === "cs" ? "customer support" : "an admin"}? They'll be signed out and need to sign in again.`)) return;
            run(async () => {
              await changeUserRole(u.id, role);
              return "Role changed. They've been signed out.";
            });
          }}
        >
          <select value={role} onChange={(e) => setRole(e.target.value as typeof role)} className={inputClass}>
            <option value="renter">Normal account (rent and post)</option>
            <option value="cs">Customer support (CS area)</option>
            <option value="admin">Admin (everything, including money)</option>
          </select>
          <Btn variant="approve" disabled={busy}>{busy ? "…" : "Save role"}</Btn>
          <span className="text-caption text-grey">Staff need a verified phone and no active listing.</span>
        </form>
      )}

      {panel === "nin" && (
        <form
          className="mt-2.5 space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              await decideNin(u.id, ninDecision, text.trim());
              return ninDecision === "passed" ? "Marked NIN verified. The badge now shows on their listings." : "Marked NIN not verified.";
            });
          }}
        >
          <div className="flex flex-wrap gap-2">
            <select value={ninDecision} onChange={(e) => setNinDecision(e.target.value as typeof ninDecision)} className={inputClass}>
              <option value="passed">Verified (checked by hand)</option>
              <option value="failed">Not verified</option>
            </select>
          </div>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="What did you check? e.g. Video call 19 Dec, NIN slip name matches account and selfie"
            className="min-h-[60px] w-full resize-y rounded-[10px] border border-line-admin p-2.5 text-meta focus:outline-none focus:ring-1 focus:ring-blue"
          />
          <Btn variant="approve" disabled={busy || text.trim().length < 10}>{busy ? "…" : "Save NIN decision"}</Btn>
        </form>
      )}

      {panel === "refund" && (
        <form
          className="mt-2.5 space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            const n = Number(amount.replace(/[^\d]/g, ""));
            if (!window.confirm(`Refund ${formatNaira(n)} to ${u.name}'s withdrawable balance?`)) return;
            run(async () => {
              const res = await refundUser(u.id, { amount: n, source, reason: text.trim() });
              return `${formatNaira(res.amount)} is now in their withdrawable balance.`;
            });
          }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <select value={source} onChange={(e) => setSource(e.target.value as typeof source)} className={inputClass}>
              <option value="locked_to_reuse">From their reusable credit ({formatNaira(locked)} available)</option>
              <option value="goodwill">Goodwill credit from GoodNeighbour (max ₦100,000)</option>
            </select>
            <input
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              inputMode="numeric"
              placeholder="Amount (₦)"
              className={`${inputClass} w-36`}
            />
            {source === "locked_to_reuse" && locked > 0 && (
              <button type="button" className="min-h-11 text-caption font-semibold text-blue" onClick={() => setAmount(String(locked))}>
                All of it
              </button>
            )}
          </div>
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Reason, e.g. Complaint #142 upheld: listing address was wrong"
            className={`${inputClass} w-full`}
          />
          <Btn variant="approve" disabled={busy || !Number(amount.replace(/[^\d]/g, "")) || text.trim().length < 5}>
            {busy ? "…" : "Refund to withdrawable"}
          </Btn>
        </form>
      )}

      {msg && <div role="status" className={`mt-2 rounded-lg px-3 py-2 text-meta ${msg.ok ? "bg-green-soft text-green" : "bg-red-soft text-red"}`}>{msg.text}</div>}
    </div>
  );
}

export default function AdminUsersPage() {
  const { user: me } = useAuth();
  const now = useNow();
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [role, setRole] = useState<RoleFilter>("");
  const [filter, setFilter] = useState<FlagFilter>("");
  const { data, isLoading, refresh } = useCachedData<Paged<AdminUserWith2fa>>(
    `admin-users-page-${page}-${search}-${role}-${filter}`,
    () => getUsersPage({ page, q: search, role: role || undefined, filter: filter || undefined }),
    { validate: isObjectWith("items", "total") }
  );
  const users = data?.items;
  const [busyId, setBusyId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleSuspend = async (id: string) => {
    setBusyId(id);
    setDeleteError(null);
    try {
      await suspendUser(id);
      refresh();
    } catch (err) {
      setDeleteError(staffErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleReinstate = async (id: string) => {
    setBusyId(id);
    setDeleteError(null);
    try {
      await reinstateUser(id);
      refresh();
    } catch (err) {
      setDeleteError(staffErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (u: AdminUserWith2fa) => {
    const { id } = u;
    const owed = owedTo(u);
    const refund = owed ? ` ${formatNaira(owed)} will be queued for refund for your approval.` : "";
    const credit = u.walletBreakdown?.locked_to_reuse ? ` ${formatNaira(u.walletBreakdown.locked_to_reuse)} reusable credit is lost.` : "";
    if (!window.confirm(`Delete ${u.name}'s account?${refund}${credit} This can't be undone.`)) return;
    setDeleteError(null);
    setBusyId(id);
    try {
      await deleteUser(id);
      refresh();
    } catch (err) {
      setDeleteError(err instanceof ApiError ? err.message : "Couldn't delete this user. Try again.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      <div className="mb-4.5">
        <div className="font-display text-title font-semibold">Users</div>
        <div className="mt-0.5 text-caption text-grey">{data ? data.total.toLocaleString("en-NG") : "…"} accounts</div>
      </div>

      <form
        className="mb-3.5 flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          setSearch(q.trim());
        }}
      >
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, email or phone" className={`${inputClass} min-w-[220px] flex-1`} />
        <select value={role} onChange={(e) => { setRole(e.target.value as RoleFilter); setPage(1); }} className={inputClass} aria-label="Role">
          <option value="">Everyone</option>
          <option value="renter">Customers</option>
          <option value="staff">Staff (admin + CS)</option>
          <option value="admin">Admins</option>
          <option value="cs">Customer support</option>
        </select>
        <select value={filter} onChange={(e) => { setFilter(e.target.value as FlagFilter); setPage(1); }} className={inputClass} aria-label="Filter">
          <option value="">Any status</option>
          <option value="suspended">Suspended</option>
          <option value="flagged">Flagged</option>
          <option value="locked_credit">Has reusable credit</option>
          <option value="nin_pending">NIN pending or failed</option>
        </select>
        <button type="submit" className="min-h-11 rounded-[9px] bg-navy px-4 text-meta font-semibold text-white">Search</button>
      </form>

      {deleteError && (
        <div className="mb-3 rounded-lg bg-red-soft px-3 py-2 text-meta text-red">{deleteError}</div>
      )}

      <DataTable columns={["Name", "Role", "NIN", "Money", "Flags", "Action"]}>
        {isLoading || !users ? (
          <>
            <TableRowSkeleton />
            <TableRowSkeleton />
            <TableRowSkeleton />
          </>
        ) : users.length === 0 ? (
          <tr>
            <td colSpan={6} className="p-8 text-center text-meta text-grey">No accounts match.</td>
          </tr>
        ) : (
          users.map((u) => (
            <Fragment key={u.id}>
              <tr>
                <td className="border-b border-line-admin px-2.5 py-2.5">
                  <div className="flex items-center gap-3">
                    <span aria-hidden className={`flex h-11 w-11 flex-none items-center justify-center rounded-full text-title font-bold text-white ${avatarTone(u.id)}`}>
                      {u.name.charAt(0).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <div className="text-body font-semibold">{u.name}</div>
                      <div className="text-caption text-grey">{u.email}</div>
                    </div>
                  </div>
                </td>
                <td className="border-b border-line-admin px-2.5 py-2.5 capitalize">
                  <span className={`inline-block rounded-full px-2.5 py-0.5 text-caption font-semibold ${ROLE_TONE[u.role] ?? "bg-paper text-ink"}`}>
                    {u.role === "cs" ? "CS" : u.role}
                  </span>
                  {(u.role === "admin" || u.role === "cs") && (
                    <span className={`ml-1.5 text-caption font-semibold normal-case ${u.twoFactorEnabled ? "text-green" : "text-accent-ink"}`}>
                      {u.twoFactorEnabled ? "· 2-step on" : "· 2-step off"}
                    </span>
                  )}
                </td>
                <td className="border-b border-line-admin px-2.5 py-2.5">
                  <StatusPill status={u.ninVerified ? "verified" : "pending"} label={u.ninVerified ? "Verified" : "Pending"} />
                </td>
                <td data-wide className="border-b border-line-admin px-2.5 py-2.5 font-data">
                  <Money u={u} />
                </td>
                <td className="border-b border-line-admin px-2.5 py-2.5">
                  {u.flags?.length ? (
                    <StatusPill status="flagged" label={u.flags[0]} />
                  ) : u.suspended ? (
                    <StatusPill status="flagged" label="Suspended" />
                  ) : (
                    <span className="text-grey">None</span>
                  )}
                </td>
                <td className="border-b border-line-admin px-2.5 py-2.5">
                  <div className="flex gap-1.5">
                    <Btn onClick={() => setExpandedId(expandedId === u.id ? null : u.id)}>
                      {expandedId === u.id ? "Hide" : "View"}
                    </Btn>
                    {u.suspended ? (
                      <Btn variant="approve" disabled={busyId === u.id} onClick={() => handleReinstate(u.id)}>
                        Reinstate
                      </Btn>
                    ) : (
                      <Btn variant="reject" disabled={busyId === u.id} onClick={() => handleSuspend(u.id)}>
                        Suspend
                      </Btn>
                    )}
                    {u.id !== me?.id && (
                    <Btn variant="reject" disabled={busyId === u.id} onClick={() => handleDelete(u)}>
                      Delete
                    </Btn>
                    )}
                  </div>
                </td>
              </tr>
              {expandedId === u.id && (
                <tr>
                  <td colSpan={6} className="border-b border-line-admin bg-paper px-4 py-4 text-caption">
                    <UserActivity userId={u.id} />

                    {/* Registration / account */}
                    <div className="mb-2 text-caption font-semibold uppercase tracking-[0.08em] text-muted">ACCOUNT</div>
                    <div className="mb-3.5 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
                      <div>
                        <div className="text-grey">Email</div>
                        <div className="font-semibold">{u.email}</div>
                      </div>
                      <div>
                        <div className="text-grey">Phone</div>
                        <div className="font-semibold">{u.phone}</div>
                      </div>
                      <div>
                        <div className="text-grey">Joined</div>
                        <div className="font-semibold">
                          {u.createdAt ? new Date(u.createdAt).toLocaleDateString() : "—"}
                        </div>
                      </div>
                      <div>
                        <div className="text-grey">Signed up via</div>
                        <div className="font-semibold">{u.signedUpWithGoogle ? "Google" : "Email/password"}</div>
                      </div>
                      <div>
                        <div className="text-grey">Age 18+ confirmed</div>
                        <div className="font-semibold">
                          {u.ageConfirmedAt ? new Date(u.ageConfirmedAt).toLocaleString() : "Not on record"}
                        </div>
                      </div>
                      <div>
                        <div className="text-grey">Email verified</div>
                        <div className="font-semibold">{u.emailVerified ? "Yes" : "No"}</div>
                      </div>
                      <div>
                        <div className="text-grey">Phone verified</div>
                        <div className="font-semibold">{u.phoneVerified ? "Yes" : "No"}</div>
                      </div>
                      <div>
                        <div className="text-grey">Account status</div>
                        <div className="font-semibold">
                          {u.deletedAt ? "Deleted" : u.suspended ? "Suspended" : "Active"}
                        </div>
                      </div>
                    </div>

                    {/* NIN */}
                    <div className="mb-2 text-caption font-semibold uppercase tracking-[0.08em] text-muted">NIN VERIFICATION</div>
                    <div className="mb-3.5 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
                      <div>
                        <div className="text-grey">Status</div>
                        <StatusPill
                          status={u.ninVerified ? "verified" : "pending"}
                          label={u.ninVerification?.status ?? (u.ninVerified ? "passed" : "pending")}
                        />
                      </div>
                      <div>
                        <div className="text-grey">Matched name</div>
                        <div className="font-semibold">{u.ninVerification?.matchedName ?? "—"}</div>
                      </div>
                      <div>
                        <div className="text-grey">Provider</div>
                        <div className="font-semibold">{u.ninVerification?.provider ?? "—"}</div>
                      </div>
                      <div>
                        <div className="text-grey">Checked</div>
                        <div className="font-semibold">
                          {u.ninVerification?.checkedAt ? new Date(u.ninVerification.checkedAt).toLocaleString() : "—"}
                        </div>
                      </div>
                    </div>

                    {/* Social links, if any */}
                    {u.socialLinks && Object.values(u.socialLinks).some(Boolean) && (
                      <>
                        <div className="mb-2 text-caption font-semibold uppercase tracking-[0.08em] text-muted">SOCIAL LINKS</div>
                        <div className="mb-3.5 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
                          {u.socialLinks.whatsapp && (
                            <div>
                              <div className="text-grey">WhatsApp</div>
                              <div className="font-semibold">{u.socialLinks.whatsapp}</div>
                            </div>
                          )}
                          {u.socialLinks.instagram && (
                            <div>
                              <div className="text-grey">Instagram</div>
                              <div className="font-semibold">{u.socialLinks.instagram}</div>
                            </div>
                          )}
                          {u.socialLinks.facebook && (
                            <div>
                              <div className="text-grey">Facebook</div>
                              <div className="font-semibold">{u.socialLinks.facebook}</div>
                            </div>
                          )}
                          {u.socialLinks.x && (
                            <div>
                              <div className="text-grey">X (Twitter)</div>
                              <div className="font-semibold">{u.socialLinks.x}</div>
                            </div>
                          )}
                        </div>
                      </>
                    )}

                    {/* Wallet */}
                    <div className="mb-2 text-caption font-semibold uppercase tracking-[0.08em] text-muted">WALLET</div>
                    <div className="mb-3.5 grid grid-cols-3 gap-3">
                      <div>
                        <div className="text-grey">Withdrawable</div>
                        <div className="font-semibold">
                          {formatNaira(u.walletBreakdown?.withdrawable_unapplied ?? 0)}
                        </div>
                      </div>
                      <div>
                        <div className="text-grey">Locked (reuse)</div>
                        <div className="font-semibold">
                          {formatNaira(u.walletBreakdown?.locked_to_reuse ?? 0)}
                        </div>
                      </div>
                      <div>
                        <div className="text-grey">Refunded</div>
                        <div className="font-semibold">
                          {formatNaira(u.walletBreakdown?.withdrawable_refunded ?? 0)}
                        </div>
                      </div>
                    </div>

                    {/* Security */}
                    {((u.failedLoginAttempts ?? 0) > 0 || u.lockedUntil) && (
                      <>
                        <div className="mb-2 text-caption font-semibold uppercase tracking-[0.08em] text-muted">SECURITY</div>
                        <div className="mb-1 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
                          <div>
                            <div className="text-grey">Failed login attempts</div>
                            <div className="font-semibold">{u.failedLoginAttempts ?? 0}</div>
                          </div>
                          {u.lockedUntil && new Date(u.lockedUntil).getTime() > now && (
                            <div>
                              <div className="text-grey">Locked until</div>
                              <div className="font-semibold">{new Date(u.lockedUntil).toLocaleString()}</div>
                            </div>
                          )}
                        </div>
                      </>
                    )}

                    {u.flags && u.flags.length > 0 && (
                      <div className="mt-1">
                        <span className="text-grey">All flags: </span>
                        {u.flags.join(", ")}
                      </div>
                    )}

                    <UserActions u={u} onDone={refresh} />
                  </td>
                </tr>
              )}
            </Fragment>
          ))
        )}
      </DataTable>
      {data && <Pager page={data.page} total={data.total} limit={data.limit} hasMore={data.hasMore} onPage={setPage} />}
    </div>
  );
}
