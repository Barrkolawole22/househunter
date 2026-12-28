"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Btn } from "@/components/admin/DataTable";
import { ApiError } from "@/lib/api-client";
import { getRevenue, downloadRevenueCsv, type RevenueReport, type RevenueFigures } from "@/lib/api/admin";

/** Batch 21: what GoodNeighbour has earned, from the money ledger. Admins only. */

const naira = (n: number) => `₦${Math.round(n).toLocaleString("en-NG")}`;
const short = (n: number) =>
  n >= 1_000_000 ? `₦${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M` : n >= 1000 ? `₦${Math.round(n / 1000)}k` : naira(n);

/** Today's date in Lagos as YYYY-MM-DD. */
function lagosToday(): Date {
  const l = new Date(Date.now() + 3600000);
  return new Date(Date.UTC(l.getUTCFullYear(), l.getUTCMonth(), l.getUTCDate()));
}
const ymd = (d: Date) => d.toISOString().slice(0, 10);

const PRESETS = [
  { key: "this-month", label: "This month" },
  { key: "last-month", label: "Last month" },
  { key: "last-30", label: "Last 30 days" },
  { key: "last-90", label: "Last 90 days" },
  { key: "this-year", label: "This year" },
] as const;
type PresetKey = (typeof PRESETS)[number]["key"] | "custom";

function presetRange(key: PresetKey): { from: string; to: string } {
  const t = lagosToday();
  const y = t.getUTCFullYear();
  const m = t.getUTCMonth();
  switch (key) {
    case "last-month":
      return { from: ymd(new Date(Date.UTC(y, m - 1, 1))), to: ymd(new Date(Date.UTC(y, m, 0))) };
    case "last-30":
      return { from: ymd(new Date(t.getTime() - 29 * 86400000)), to: ymd(t) };
    case "last-90":
      return { from: ymd(new Date(t.getTime() - 89 * 86400000)), to: ymd(t) };
    case "this-year":
      return { from: ymd(new Date(Date.UTC(y, 0, 1))), to: ymd(t) };
    default:
      return { from: ymd(new Date(Date.UTC(y, m, 1))), to: ymd(t) };
  }
}

const monthLabel = (ym: string) => {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleString("en-NG", { month: "short", year: "2-digit", timeZone: "UTC" });
};

function Change({ now, before }: { now: number; before: number }) {
  if (!before && !now) return null;
  if (!before) return <span className="text-caption font-semibold text-green">New this period</span>;
  const pct = Math.round(((now - before) / Math.abs(before)) * 100);
  if (pct === 0) return <span className="text-caption text-grey">Same as the period before</span>;
  return (
    <span className={`text-caption font-semibold ${pct > 0 ? "text-green" : "text-red"}`}>
      {pct > 0 ? "▲" : "▼"} {Math.abs(pct)}% on the period before
    </span>
  );
}

function Card({ label, value, sub, children, dark }: { label: string; value: string; sub?: string; children?: React.ReactNode; dark?: boolean }) {
  return (
    <div className={`rounded-[14px] border p-4 ${dark ? "border-[#1E3A0F] bg-[#14240B] text-white" : "border-line-admin bg-white"}`}>
      <div className={`mb-1.5 font-data text-caption uppercase tracking-wide ${dark ? "text-[#B8D98A]" : "text-grey"}`}>{label}</div>
      <div className="font-display text-heading font-semibold">{value}</div>
      {sub && <div className={`mt-0.5 text-caption ${dark ? "text-white/70" : "text-grey"}`}>{sub}</div>}
      {children && <div className="mt-1">{children}</div>}
    </div>
  );
}

function Row({ label, value, minus, strong, hint }: { label: string; value: number; minus?: boolean; strong?: boolean; hint?: string }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 py-2 ${strong ? "border-t border-line-admin font-semibold" : ""}`}>
      <div>
        <div className="text-meta">{label}</div>
        {hint && <div className="text-caption text-grey">{hint}</div>}
      </div>
      <div className={`font-data text-meta ${minus && value ? "text-red" : ""}`}>
        {minus && value ? "−" : ""}
        {naira(value)}
      </div>
    </div>
  );
}

export default function AdminRevenuePage() {
  const [preset, setPreset] = useState<PresetKey>("this-month");
  const [range, setRange] = useState(() => presetRange("this-month"));
  const [data, setData] = useState<RevenueReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await getRevenue(range.from, range.to));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't load revenue.");
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    load();
  }, [load]);

  const p: RevenueFigures | undefined = data?.period;
  const maxMonth = useMemo(() => Math.max(1, ...(data?.months ?? []).map((m) => m.gross)), [data]);
  const year = data?.months.reduce(
    (a, m) => ({ gross: a.gross + m.gross, net: a.net + m.net, homes: a.homes + m.homesLet }),
    { gross: 0, net: 0, homes: 0 }
  );

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="font-display text-title font-semibold">Revenue</div>
          <div className="mt-0.5 max-w-[640px] text-caption text-grey">
            What GoodNeighbour has earned: service fees on homes let and listing commitment fees, minus what we pay back out.
            Deposits that are held, refunded or kept as credit are still renters&apos; money and aren&apos;t counted.
          </div>
        </div>
        <Btn
          disabled={exporting}
          onClick={async () => {
            setExporting(true);
            try {
              await downloadRevenueCsv();
            } catch (err) {
              setError(err instanceof ApiError ? err.message : "Export failed.");
            } finally {
              setExporting(false);
            }
          }}
        >
          {exporting ? "Exporting…" : "Download 12 months (CSV)"}
        </Btn>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-1.5">
        {PRESETS.map((x) => (
          <button
            key={x.key}
            onClick={() => {
              setPreset(x.key);
              setRange(presetRange(x.key));
            }}
            className={`rounded-full border px-3 py-1.5 text-caption font-semibold ${
              preset === x.key ? "border-ink bg-ink text-white" : "border-line-admin bg-white text-ink/70"
            }`}
          >
            {x.label}
          </button>
        ))}
        <span className="ml-2 inline-flex items-center gap-1.5 text-caption text-grey">
          <input
            type="date"
            value={range.from}
            max={range.to}
            onChange={(e) => {
              setPreset("custom");
              setRange((r) => ({ ...r, from: e.target.value }));
            }}
            className="rounded-[8px] border border-line-admin bg-white px-2 py-1 text-caption text-ink"
            aria-label="From"
          />
          to
          <input
            type="date"
            value={range.to}
            min={range.from}
            onChange={(e) => {
              setPreset("custom");
              setRange((r) => ({ ...r, to: e.target.value }));
            }}
            className="rounded-[8px] border border-line-admin bg-white px-2 py-1 text-caption text-ink"
            aria-label="To"
          />
        </span>
      </div>

      {error && <div className="mb-3 rounded-[10px] bg-[#FBE4E2] px-3 py-2 text-meta text-[#9F2A1E]">{error}</div>}

      {!data || !p ? (
        <div className="rounded-[14px] border border-line-admin bg-white p-8 text-center text-meta text-grey">{loading ? "Loading…" : "No data"}</div>
      ) : (
        <div className={loading ? "opacity-60 transition-opacity" : ""}>
          <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Card dark label="Net revenue" value={naira(p.net)} sub="After poster incentives and credits">
              <Change now={p.net} before={data.previous.net} />
            </Card>
            <Card label="Gross revenue" value={naira(p.gross)} sub="Service fees + commitment fees">
              <Change now={p.gross} before={data.previous.gross} />
            </Card>
            <Card label="Service fees" value={naira(p.serviceFees)} sub={`${p.homesLet} home${p.homesLet === 1 ? "" : "s"} let`}>
              {p.homesLet > 0 && <span className="text-caption text-grey">Average {naira(p.serviceFees / p.homesLet)} per home</span>}
            </Card>
            <Card label="Commitment fees" value={naira(p.commitmentFees)} sub={`${p.listingsPaid} listing${p.listingsPaid === 1 ? "" : "s"} paid`} />
          </div>

          <div className="mb-4 grid gap-4 min-[1440px]:grid-cols-[minmax(0,1fr)_380px]">
            <div className="rounded-[14px] border border-line-admin bg-white p-4">
              <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
                <div className="text-body font-semibold">Last 12 months</div>
                {year && (
                  <div className="text-caption text-grey">
                    {naira(year.gross)} gross · {naira(year.net)} net · {year.homes} homes let
                  </div>
                )}
              </div>
              <div className="mb-3 flex gap-3 text-caption text-grey">
                <span className="inline-flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#C9DDB0]" /> Gross</span>
                <span className="inline-flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#3F6614]" /> Net</span>
              </div>
              <div className="flex h-[180px] items-end gap-1.5" role="img" aria-label="Gross and net revenue for each of the last 12 months">
                {data.months.map((m) => (
                  <div key={m.month} className="group relative flex h-full flex-1 flex-col justify-end" title={`${monthLabel(m.month)}: ${naira(m.gross)} gross, ${naira(m.net)} net`}>
                    <div className="relative w-full rounded-t-[4px] bg-[#C9DDB0]" style={{ height: `${(m.gross / maxMonth) * 100}%`, minHeight: m.gross ? 2 : 0 }}>
                      <div className="absolute bottom-0 w-full rounded-t-[4px] bg-[#3F6614]" style={{ height: m.gross ? `${(Math.max(m.net, 0) / m.gross) * 100}%` : 0 }} />
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-1.5 flex gap-1.5">
                {data.months.map((m) => (
                  <div key={m.month} className="flex-1 text-center font-data text-[10px] text-grey">{monthLabel(m.month).split(" ")[0]}</div>
                ))}
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-caption">
                  <thead className="border-b border-line-admin text-grey">
                    <tr>
                      <th className="py-2 font-semibold">Month</th>
                      <th className="py-2 text-right font-semibold">Homes let</th>
                      <th className="py-2 text-right font-semibold">Service fees</th>
                      <th className="py-2 text-right font-semibold">Commitment</th>
                      <th className="py-2 text-right font-semibold">Gross</th>
                      <th className="py-2 text-right font-semibold">Paid out</th>
                      <th className="py-2 text-right font-semibold">Net</th>
                    </tr>
                  </thead>
                  <tbody className="font-data">
                    {[...data.months].reverse().map((m) => (
                      <tr key={m.month} className="border-b border-line-admin last:border-b-0">
                        <td className="py-1.5 font-sans font-semibold">{monthLabel(m.month)}</td>
                        <td className="py-1.5 text-right">{m.homesLet || "–"}</td>
                        <td className="py-1.5 text-right">{m.serviceFees ? short(m.serviceFees) : "–"}</td>
                        <td className="py-1.5 text-right">{m.commitmentFees ? short(m.commitmentFees) : "–"}</td>
                        <td className="py-1.5 text-right">{m.gross ? short(m.gross) : "–"}</td>
                        <td className="py-1.5 text-right text-red">{m.costs ? `−${short(m.costs)}` : "–"}</td>
                        <td className="py-1.5 text-right font-semibold">{m.gross || m.costs ? short(m.net) : "–"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2 min-[1440px]:grid-cols-1 min-[1440px]:content-start">
              <div className="rounded-[14px] border border-line-admin bg-white p-4">
                <div className="mb-1 text-body font-semibold">This period, line by line</div>
                <div className="mb-1 text-caption text-grey">
                  {range.from} to {range.to} (Lagos time)
                </div>
                <Row label="Service fees" value={p.serviceFees} hint="Deposits spent on homes taken, plus balances paid" />
                <Row
                  label="Commitment fees"
                  value={p.commitmentFees}
                  hint={p.commitmentFeesEstimated ? `Includes ${naira(p.commitmentFeesEstimated)} estimated for listings paid before fees were recorded` : "₦1,000 per listing, non-refundable"}
                />
                <Row label="Gross revenue" value={p.gross} strong />
                <Row label="Poster incentives paid" value={p.incentives} minus />
                <Row label="Referral credits" value={p.referrals} minus />
                <Row label="Goodwill credits" value={p.goodwill} minus />
                <Row label="Net revenue" value={p.net} strong />
              </div>

              <div className="rounded-[14px] border border-line-admin bg-white p-4">
                <div className="mb-1 text-body font-semibold">Money moving through wallets</div>
                <div className="mb-1 text-caption text-grey">Cash flow, not revenue. Useful for matching against Paystack.</div>
                <Row label="Wallet top-ups" value={p.walletFunding} />
                <Row label="Withdrawals requested" value={p.withdrawals} />
              </div>

              <div className="rounded-[14px] border border-[#E8D9B5] bg-[#FFFAEE] p-4">
                <div className="mb-1 text-body font-semibold">Money held for users, right now</div>
                <div className="mb-1 text-caption text-[#6B5A2E]">This belongs to renters and posters. Keep it available; it isn&apos;t ours to spend.</div>
                <Row label="Withdrawable balances" value={data.held.withdrawable} />
                <Row label="Reusable credit" value={data.held.reusable} hint="Refunded to withdrawable after 180 days unused" />
                <Row label="Deposits held for open applications" value={data.held.held} />
                <Row label="Total user money" value={data.held.totalUserMoney} strong />
                <Row
                  label="Poster incentives owed"
                  value={data.held.incentivesOwed}
                  hint={`${data.held.incentivesOwedCount} waiting for confirmations or approval. See Payments.`}
                />
              </div>
            </div>
          </div>
          <p className="text-caption text-grey">
            Figures come from the payment ledger (see <Link href="/admin/payments" className="underline">Payments</Link> for every entry).
            The rent itself is paid to landlords directly and never passes through GoodNeighbour.
          </p>
        </div>
      )}
    </div>
  );
}
