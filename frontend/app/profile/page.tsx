"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AppScreen } from "@/components/app/AppScreen";
import { TopBar } from "@/components/app/TopBar";
import { BottomNav } from "@/components/app/BottomNav";
import { useAuth } from "@/lib/auth-context";
import { VerifyPhoneCard } from "@/components/app/VerifyPhoneCard";
import { fundWallet, withdrawFromWallet } from "@/lib/api/wallet";
import { getMyPayouts, appealPayout, type OccupantPayoutSummary } from "@/lib/api/applications";
import { getMyListings } from "@/lib/api/post";
import { exportMyData, deleteMyAccount, logoutAllDevices } from "@/lib/api/account";
import { SettingsGroup, SettingsRow } from "@/components/ui/SettingsRow";
import { InviteCard } from "@/components/profile/InviteCard";
import { PushToggle } from "@/components/settings/PushToggle";
import { AppearanceToggle } from "@/components/settings/AppearanceToggle";
import { formatNaira } from "@/lib/format";
import { RequireAuth } from "@/components/app/RequireAuth";
import { ApiError, resolveUploadUrl } from "@/lib/api-client";
import { useCachedData, isList } from "@/lib/use-cached-data";
import type { Listing } from "@/lib/types";

function ProfilePage() {
  const { user, logout, refreshSession, sendEmailOtp, verifyEmail } = useAuth();
  const router = useRouter();
  const { data: myListings } = useCachedData<Listing[]>("my-listings", getMyListings, { validate: isList, onError: "return" });
  const [mode, setMode] = useState<null | "fund" | "withdraw">(null);
  const [amount, setAmount] = useState("");
  const [bankCode, setBankCode] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [withdrawSent, setWithdrawSent] = useState(false);
  const [payouts, setPayouts] = useState<OccupantPayoutSummary[] | null>(null);
  const [appealingId, setAppealingId] = useState<string | null>(null);
  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [emailCode, setEmailCode] = useState("");
  const [emailSubmitting, setEmailSubmitting] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);

  const handleSendEmailOtp = async () => {
    setEmailError(null);
    setEmailSubmitting(true);
    try {
      await sendEmailOtp();
      setEmailOtpSent(true);
    } catch (err) {
      setEmailError(err instanceof ApiError ? err.message : "Couldn't send the code. Try again.");
    } finally {
      setEmailSubmitting(false);
    }
  };

  const handleVerifyEmail = async () => {
    if (emailCode.trim().length !== 6) return;
    setEmailError(null);
    setEmailSubmitting(true);
    try {
      await verifyEmail(emailCode.trim());
    } catch (err) {
      setEmailError(err instanceof ApiError ? err.message : "Incorrect code. Try again.");
    } finally {
      setEmailSubmitting(false);
    }
  };

  const userId = user?.id;
  useEffect(() => {
    // One account type: anyone may have posted listings, so anyone may have payouts.
    // Keyed on the id, not the user object, so a profile refresh doesn't refetch.
    if (userId) {
      getMyPayouts().then(setPayouts).catch(() => setPayouts([]));
    }
  }, [userId]);

  const handleAppeal = async (applicationId: string) => {
    const note = window.prompt(
      "Describe why you think this confirmation is being unfairly withheld:"
    );
    if (!note) return;
    setAppealingId(applicationId);
    try {
      await appealPayout(applicationId, note);
      const refreshed = await getMyPayouts();
      setPayouts(refreshed);
    } finally {
      setAppealingId(null);
    }
  };

  const handleExport = async () => {
    const data = await exportMyData();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "goodneighbour-my-data.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDeleteAccount = async () => {
    const confirmed = window.confirm(
      "This permanently anonymizes your account and can't be undone. Continue?"
    );
    if (!confirmed) return;
    try {
      await deleteMyAccount();
      logout();
      router.push("/");
    } catch (err) {
      window.alert(err instanceof ApiError ? err.message : "Couldn't delete account. Try again.");
    }
  };

  const breakdown = user?.walletBreakdown;

  const resetForm = () => {
    setAmount("");
    setBankCode("");
    setAccountNumber("");
    setAccountName("");
    setError(null);
  };

  const handleFund = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const res = await fundWallet(Number(amount));
      window.location.href = res.authorizationUrl;
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't start payment. Try again.");
      setSubmitting(false);
    }
  };

  const handleWithdraw = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await withdrawFromWallet({
        amount: Number(amount),
        bankCode,
        accountNumber,
        accountName,
      });
      setWithdrawSent(true);
      await refreshSession();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't submit withdrawal. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const verifiedBits = [
    { label: "Email", on: Boolean(user?.emailVerified) },
    { label: "Phone", on: Boolean(user?.phoneVerified) },
    { label: "NIN", on: Boolean(user?.ninVerified) },
  ];
  const fieldClass = "h-12 w-full rounded-[var(--radius-control)] border border-line bg-field px-3.5 text-body outline-none focus:border-primary";

  return (
    <AppScreen bottomNav={<BottomNav />}>
      <TopBar locationLabel="Profile" />
      <div className="px-4 pb-6 pt-1">
        {user && !user.phoneVerified && (
          <div className="-mx-5">
            <VerifyPhoneCard returnTo="/profile" title="Verify your phone number" />
          </div>
        )}
        {/* ---- Who you are ---- */}
        <section className="mb-4 rounded-[var(--radius-card)] border border-line bg-card p-5">
          <div className="flex items-center gap-4">
            {user?.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={resolveUploadUrl(user.avatarUrl)} alt="" className="h-16 w-16 flex-none rounded-full object-cover" />
            ) : (
              <span className="flex h-16 w-16 flex-none items-center justify-center rounded-full bg-primary-soft text-heading font-bold text-primary">
                {(user?.name ?? "?").charAt(0).toUpperCase()}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-title font-bold">{user?.name ?? "Guest"}</h2>
              <p className="truncate text-meta text-muted">{user?.email}</p>
            </div>
            <Link
              href="/profile/edit"
              aria-label="Edit profile"
              className="pressable flex h-11 w-11 flex-none items-center justify-center rounded-full bg-paper"
            >
              <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
              </svg>
            </Link>
          </div>
          <ul className="mt-4 flex flex-wrap gap-2" aria-label="Verification">
            {verifiedBits.map((v) => (
              <li
                key={v.label}
                className={`flex h-8 items-center gap-1.5 rounded-full px-3 text-meta font-semibold ${
                  v.on ? "bg-primary-soft text-primary-ink" : "border border-dashed border-ink/30 text-muted"
                }`}
              >
                {v.on && (
                  <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                )}
                {v.on ? v.label : `${v.label} not verified`}
              </li>
            ))}
          </ul>
        </section>

        {!user?.ninVerified && (
          <Link
            href="/post/verify-nin?redirect=%2Fprofile"
            className="pressable mb-4 flex items-center gap-3.5 rounded-[var(--radius-card)] border border-accent/40 bg-accent-soft p-4"
          >
            <span aria-hidden="true" className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-accent text-on-accent">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" />
                <path d="m9 12 2 2 4-4" />
              </svg>
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-body font-semibold">Verify your NIN</span>
              <span className="block text-meta text-muted">Earns the Verified badge and higher placement in search</span>
            </span>
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="m9 6 6 6-6 6" />
            </svg>
          </Link>
        )}

        {!user?.emailVerified && (
          <section className="mb-4 rounded-[var(--radius-card)] border border-line bg-card p-4">
            {!emailOtpSent ? (
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-body font-semibold">Verify your email</div>
                  <div className="text-meta text-muted">Optional. Helps us reach you if needed.</div>
                </div>
                <button
                  onClick={handleSendEmailOtp}
                  disabled={emailSubmitting}
                  className="pressable h-11 flex-none rounded-xl bg-paper px-4 text-meta font-semibold text-primary disabled:opacity-40"
                >
                  {emailSubmitting ? "Sending…" : "Send code"}
                </button>
              </div>
            ) : (
              <div>
                <label htmlFor="email-code" className="mb-2 block text-body font-semibold">
                  Enter the code we emailed you
                </label>
                <div className="flex gap-2">
                  <input
                    id="email-code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={emailCode}
                    onChange={(e) => setEmailCode(e.target.value.replace(/\D/g, ""))}
                    placeholder="123456"
                    className={`${fieldClass} flex-1 text-center tracking-[6px]`}
                  />
                  <button
                    onClick={handleVerifyEmail}
                    disabled={emailSubmitting || emailCode.trim().length !== 6}
                    className="pressable h-12 rounded-[var(--radius-control)] bg-primary px-5 text-body font-semibold text-on-primary disabled:opacity-40"
                  >
                    {emailSubmitting ? "…" : "Verify"}
                  </button>
                </div>
                <button
                  onClick={handleSendEmailOtp}
                  disabled={emailSubmitting}
                  className="mt-2 h-10 text-meta font-semibold text-primary disabled:opacity-40"
                >
                  Resend code
                </button>
              </div>
            )}
            {emailError && <p role="alert" className="mt-2 text-meta text-red">{emailError}</p>}
          </section>
        )}

        {/* ---- Wallet ---- */}
        <section aria-labelledby="wallet-title" className="mb-4 rounded-[var(--radius-card)] bg-primary p-5 text-on-primary">
          <div className="flex items-center justify-between">
            <h2 id="wallet-title" className="text-meta font-semibold opacity-90">
              Wallet balance
            </h2>
            <Link href="/wallet/transactions" className="flex h-9 items-center text-meta font-semibold underline underline-offset-4">
              History
            </Link>
          </div>
          <div className="mt-1 text-[2.25rem] font-bold leading-tight tracking-tight tabular-nums">
            {formatNaira(user?.walletBalance ?? 0)}
          </div>
          {breakdown && (
            <dl className="mt-4 grid grid-cols-3 gap-2">
              {[
                { label: "Withdrawable", value: breakdown.withdrawable_unapplied },
                { label: "Refunded", value: breakdown.withdrawable_refunded },
                { label: "For reuse", value: breakdown.locked_to_reuse },
              ].map((b) => (
                <div key={b.label} className="rounded-xl bg-white/12 p-2.5">
                  <dt className="text-caption opacity-90">{b.label}</dt>
                  <dd className="text-body font-bold tabular-nums">{formatNaira(b.value)}</dd>
                </div>
              ))}
            </dl>
          )}
          {(breakdown?.held_for_inspections ?? 0) > 0 && (
            <p className="mt-3 rounded-xl bg-white/12 px-3 py-2 text-meta">
              <b className="tabular-nums">{formatNaira(breakdown!.held_for_inspections!)}</b>{" "}is your viewing deposit, in use
              on your open applications. One deposit covers all of them. It can&apos;t be withdrawn: when your last
              application ends it comes back as reusable credit, or counts toward your fee if you take the home.
            </p>
          )}
          <div className="mt-4 flex gap-2.5">
            <button
              onClick={() => {
                setMode("fund");
                resetForm();
                setWithdrawSent(false);
              }}
              aria-pressed={mode === "fund"}
              className="pressable h-12 flex-1 rounded-[var(--radius-control)] bg-white text-body font-semibold text-primary-ink"
            >
              Fund wallet
            </button>
            <button
              onClick={() => {
                setMode("withdraw");
                resetForm();
                setWithdrawSent(false);
              }}
              aria-pressed={mode === "withdraw"}
              className="pressable h-12 flex-1 rounded-[var(--radius-control)] border-[1.5px] border-white/70 text-body font-semibold"
            >
              Withdraw
            </button>
          </div>
        </section>

        {mode && (
          <section className="mb-4 rounded-[var(--radius-card)] border border-line bg-card p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-title font-semibold">{mode === "fund" ? "Fund your wallet" : "Withdraw funds"}</h2>
              <button
                onClick={() => setMode(null)}
                aria-label="Close"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-paper"
              >
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </div>

            <label htmlFor="amount" className="mb-1.5 block text-meta font-medium">
              Amount (₦)
            </label>
            <input
              id="amount"
              name="amount"
              type="number"
              inputMode="numeric"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="50000"
              className={`${fieldClass} mb-3`}
            />

            {mode === "withdraw" && !withdrawSent && (
              <>
                <label htmlFor="bankCode" className="mb-1.5 block text-meta font-medium">
                  Bank code
                </label>
                <input id="bankCode" name="bankCode" value={bankCode} onChange={(e) => setBankCode(e.target.value)} placeholder="058" className={`${fieldClass} mb-3`} />
                <label htmlFor="accountNumber" className="mb-1.5 block text-meta font-medium">
                  Account number
                </label>
                <input
                  id="accountNumber"
                  name="accountNumber"
                  inputMode="numeric"
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                  placeholder="0123456789"
                  className={`${fieldClass} mb-3`}
                />
                <label htmlFor="accountName" className="mb-1.5 block text-meta font-medium">
                  Account name
                </label>
                <input
                  id="accountName"
                  name="accountName"
                  value={accountName}
                  onChange={(e) => setAccountName(e.target.value)}
                  placeholder="Name on the account"
                  className={`${fieldClass} mb-4`}
                />
              </>
            )}

            {error && <p role="alert" className="mb-3 text-meta text-red">{error}</p>}

            {withdrawSent ? (
              <p role="status" className="rounded-[var(--radius-control)] bg-primary-soft px-4 py-3 text-meta text-primary-ink">
                Withdrawal request submitted. We&apos;ll review it and send the money to your bank.
              </p>
            ) : (
              <button
                onClick={mode === "fund" ? handleFund : handleWithdraw}
                disabled={submitting || !amount || (mode === "withdraw" && (!bankCode || !accountNumber || !accountName))}
                className="pressable h-[52px] w-full rounded-[var(--radius-control)] bg-primary text-body font-semibold text-on-primary disabled:opacity-40"
              >
                {submitting ? "Processing…" : mode === "fund" ? "Continue to payment" : "Submit withdrawal"}
              </button>
            )}
          </section>
        )}

        {/* ---- Your listings ---- */}
        {myListings && myListings.length > 0 && (
          <section className="mb-4">
            <h2 className="mb-2 px-1 text-meta font-semibold text-muted">Your listings</h2>
            <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-line bg-card">
              {myListings.map((l) => (
                <li key={l.id} className="flex items-center gap-3 px-4 py-3">
                  <Link href={`/listings/${l.id}`} className="min-w-0 flex-1">
                    <span className="line-clamp-2 text-body font-semibold">{l.title}</span>
                    <span className="block text-meta capitalize text-muted">{l.expired ? "Expired: tap, then Edit to renew" : l.status.replace(/_/g, " ")}</span>
                  </Link>
                  <Link
                    href={`/post/applicants/${l.id}`}
                    className="pressable flex h-10 flex-none items-center rounded-full border border-primary px-3.5 text-meta font-semibold text-primary"
                  >
                    {l.applicantsCount} applicant{l.applicantsCount === 1 ? "" : "s"}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {payouts && payouts.length > 0 && (
          <section className="mb-4">
            <h2 className="mb-2 px-1 text-meta font-semibold text-muted">Your incentive payouts</h2>
            <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-line bg-card">
              {payouts.map((p) => (
                <li key={p.id} className="px-4 py-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="truncate text-body font-medium">{p.listingTitle}</span>
                    <span className="flex-none text-body font-semibold tabular-nums">{formatNaira(p.amount)}</span>
                  </div>
                  <div className="text-meta capitalize text-muted">
                    {p.status}
                    {p.appealStatus === "pending" && " · appeal under review"}
                    {p.appealStatus === "resolved" && " · appeal resolved"}
                  </div>
                  {p.status === "held" && p.appealStatus === "none" && (
                    <button
                      onClick={() => handleAppeal(p.applicationId)}
                      disabled={appealingId === p.applicationId}
                      className="mt-1 h-10 text-meta font-semibold text-primary underline underline-offset-2 disabled:opacity-40"
                    >
                      Appeal to admin
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        <InviteCard />

        <div className="mb-4">
          <PushToggle />
        </div>

        <AppearanceToggle />

        <SettingsGroup>
          <SettingsRow
            href="/saved-searches"
            label="Saved searches and alerts"
            icon={
              <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7}>
                <circle cx="11" cy="11" r="6.5" />
                <path strokeLinecap="round" d="m20 20-4-4" />
              </svg>
            }
          />
        </SettingsGroup>

        <SettingsGroup>
          <SettingsRow
            href="/support"
            label="Contact support"
            icon={
              <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 4.5h16v11H8l-4 4v-4H4v-11z" />
              </svg>
            }
          />
          <SettingsRow
            href="/profile/blocked"
            label="Blocked users"
            icon={
              <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7}>
                <circle cx="12" cy="12" r="8.5" />
                <path strokeLinecap="round" d="M6.5 6.5l11 11" />
              </svg>
            }
          />
          <SettingsRow
            onClick={handleExport}
            label="Download my data"
            icon={
              <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 3.5v11M8 11l4 4 4-4M5 19.5h14" />
              </svg>
            }
          />
        </SettingsGroup>

        <SettingsGroup>
          <SettingsRow
            href="/profile/password"
            label="Change password"
            icon={
              <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7}>
                <rect x="5" y="10.5" width="14" height="9.5" rx="2.5" />
                <path strokeLinecap="round" d="M8.5 10.5V8a3.5 3.5 0 017 0v2.5" />
              </svg>
            }
          />
        </SettingsGroup>

        <SettingsGroup>
          {[
            { href: "/how-it-works", label: "How GoodNeighbour works" },
            { href: "/terms", label: "Terms of Service" },
            { href: "/privacy", label: "Privacy Policy" },
            { href: "/refund-policy", label: "Refund & deposit policy" },
          ].map((item) => (
            <SettingsRow
              key={item.href}
              href={item.href}
              label={item.label}
              icon={
                <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M7 3.5h7l4 4V20.5H7V3.5zM14 3.5v4h4M9.5 12h5M9.5 15.5h5" />
                </svg>
              }
            />
          ))}
        </SettingsGroup>

        <SettingsGroup>
          <SettingsRow
            onClick={async () => {
              try {
                await logoutAllDevices();
              } catch {
                // best-effort — still log this device out locally either way
              }
              logout();
              router.push("/");
            }}
            label="Log out of all devices"
            icon={
              <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12a7.5 7.5 0 1 0 2.5-5.6M4.5 4.5v4h4" />
              </svg>
            }
          />
          <SettingsRow
            danger
            onClick={() => {
              logout();
              router.push("/");
            }}
            label="Log out (this device)"
            icon={
              <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 20H5V4h4M16 16l4-4-4-4M20 12H9" />
              </svg>
            }
          />
        </SettingsGroup>

        <button
          onClick={handleDeleteAccount}
          className="mb-6 h-11 w-full text-center text-meta text-muted underline underline-offset-2"
        >
          Delete my account
        </button>
      </div>
    </AppScreen>
  );
}

export default function ProfilePageWrapper() {
  return (
    <RequireAuth>
      <ProfilePage />
    </RequireAuth>
  );
}
