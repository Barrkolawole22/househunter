/**
 * Batch 17: the money figures public pages show, read from the backend
 * (GET /api/config/public) so they always match what people are charged.
 * Falls back to the defaults if the backend can't be reached. Server-side only.
 */
export type SiteFigures = {
  deposit: number;
  commitment: number;
  incentive: number;
  feePercent: number;
  lowRent: number;
};

export const DEFAULT_FIGURES: SiteFigures = { deposit: 30000, commitment: 1000, incentive: 25000, feePercent: 10, lowRent: 150000 };

const apiBase = () => (process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000").replace(/\/$/, "");

export async function getSiteFigures(): Promise<SiteFigures> {
  try {
    const res = await fetch(`${apiBase()}/api/config/public`, { next: { revalidate: 300 } });
    if (!res.ok) return DEFAULT_FIGURES;
    const d = (await res.json()) as Record<string, unknown>;
    const n = (v: unknown, fallback: number) => (Number.isFinite(Number(v)) && v !== null && v !== "" ? Number(v) : fallback);
    return {
      deposit: n(d.viewingDeposit, DEFAULT_FIGURES.deposit),
      commitment: n(d.commitmentFee, DEFAULT_FIGURES.commitment),
      incentive: n(d.posterIncentive, DEFAULT_FIGURES.incentive),
      feePercent: n(d.serviceFeePercent, DEFAULT_FIGURES.feePercent),
      lowRent: n(d.lowRentThreshold, DEFAULT_FIGURES.lowRent),
    };
  } catch {
    return DEFAULT_FIGURES;
  }
}

export const naira = (v: number) => `\u20A6${Math.round(v).toLocaleString("en-NG")}`;

/**
 * Same rule as the backend's computeFees (services/listingService.ts), plus what the
 * renter actually pays in total: the whole viewing deposit is spent when they accept,
 * so the total is never below the deposit, even when the percentage works out lower.
 */
export function feesFor(rent: number, f: SiteFigures) {
  if (rent < f.lowRent) return { serviceFee: f.deposit, atViewing: f.deposit, onAcceptance: 0, total: f.deposit, flat: true };
  const serviceFee = Math.round((rent * f.feePercent) / 100);
  const onAcceptance = Math.max(serviceFee - f.deposit, 0);
  return { serviceFee, atViewing: f.deposit, onAcceptance, total: f.deposit + onAcceptance, flat: false };
}

/** Rent above which the percentage is more than the deposit. */
export const breakEvenRent = (f: SiteFigures) => Math.ceil((f.deposit * 100) / Math.max(f.feePercent, 0.0001));
