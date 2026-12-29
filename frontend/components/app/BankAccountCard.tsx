"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { ApiError } from "@/lib/api-client";
import { getBanks, linkBankAccount } from "@/lib/api/wallet";

const field = "h-12 w-full rounded-[var(--radius-control)] border border-line bg-field px-3.5 text-body outline-none focus:border-primary";

/** The account refunds and withdrawals are paid to. Required before adding money. */
export function BankAccountCard() {
  const { user, refreshSession } = useAuth();
  const saved = user?.bankAccount;
  const [editing, setEditing] = useState(false);
  const [banks, setBanks] = useState<{ name: string; code: string }[]>([]);
  const [bankCode, setBankCode] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const showForm = !saved || editing;

  useEffect(() => {
    if (!showForm || banks.length) return;
    getBanks()
      .then(setBanks)
      .catch(() => setError("Couldn't load the bank list. Reload the page."));
  }, [showForm, banks.length]);

  const save = async () => {
    setError(null);
    setSaving(true);
    try {
      await linkBankAccount({ bankCode, accountNumber });
      await refreshSession();
      setEditing(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't check the account. Try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section id="bank" className="mb-4 rounded-[var(--radius-card)] border border-line bg-card p-4">
      <h2 className="mb-1 text-title font-semibold">{saved ? "Bank account" : "Link your bank account"}</h2>
      {!showForm && saved ? (
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-body font-semibold">{saved.accountName}</div>
            <div className="text-meta text-muted">
              {saved.bankName} · ******{saved.accountNumber.slice(-4)}
            </div>
          </div>
          <button onClick={() => setEditing(true)} className="pressable h-11 flex-none rounded-xl bg-paper px-4 text-meta font-semibold text-primary">
            Change
          </button>
        </div>
      ) : (
        <>
          <p className="mb-3 text-meta text-muted">Refunds and withdrawals are paid here.</p>
          <select aria-label="Bank" value={bankCode} onChange={(e) => setBankCode(e.target.value)} className={`${field} mb-2.5`}>
            <option value="">Choose your bank</option>
            {banks.map((b) => (
              <option key={`${b.code}-${b.name}`} value={b.code}>
                {b.name}
              </option>
            ))}
          </select>
          <input
            aria-label="Account number"
            inputMode="numeric"
            maxLength={10}
            value={accountNumber}
            onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ""))}
            placeholder="10-digit account number"
            className={`${field} mb-2.5`}
          />
          {error && <p role="alert" className="mb-2.5 text-meta text-red">{error}</p>}
          <button
            onClick={save}
            disabled={saving || !bankCode || accountNumber.length !== 10}
            className="pressable h-12 w-full rounded-[var(--radius-control)] bg-primary text-body font-semibold text-on-primary disabled:opacity-40"
          >
            {saving ? "Checking…" : "Link account"}
          </button>
        </>
      )}
    </section>
  );
}
