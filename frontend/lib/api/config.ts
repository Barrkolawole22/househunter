import { apiFetch } from "@/lib/api-client";
import { useCachedData, isObjectWith } from "@/lib/use-cached-data";

/** The money figures the backend charges, from GET /api/config/public. */
export interface PublicConfig {
  viewingDeposit: number;
  commitmentFee: number;
  posterIncentive: number;
  serviceFeePercent: number;
  lowRentThreshold: number;
}

/**
 * Used only until the server's answer arrives (it's cached after the first visit)
 * or if it can't be reached. They match the backend's own defaults in config/env.ts;
 * the real values always come from the server's .env.
 */
const FALLBACK: PublicConfig = {
  viewingDeposit: 30000,
  commitmentFee: 1000,
  posterIncentive: 25000,
  serviceFeePercent: 10,
  lowRentThreshold: 300000,
};

export function getPublicConfig(): Promise<PublicConfig> {
  return apiFetch<PublicConfig>("/api/config/public");
}

/** The app's prices, as the server charges them. Never blocks rendering. */
export function usePublicConfig(): PublicConfig {
  const { data } = useCachedData("public-config", getPublicConfig, {
    validate: isObjectWith("viewingDeposit", "commitmentFee", "posterIncentive", "serviceFeePercent"),
    onError: "return",
  });
  return { ...FALLBACK, ...(data ?? {}) };
}

/** Same sums as computeFees in backend/src/services/listingService.ts. */
export function estimateServiceFee(price: number, cfg: PublicConfig): number {
  if (!price) return 0;
  if (price < cfg.lowRentThreshold) return cfg.viewingDeposit;
  return Math.max(Math.round(price * (cfg.serviceFeePercent / 100)), cfg.viewingDeposit);
}
