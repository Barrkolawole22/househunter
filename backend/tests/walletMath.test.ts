import { describe, it, expect } from "vitest";
import { planCashDebit } from "../src/services/walletService.js";

// planCashDebit decides which wallet bucket pays for a deposit or withdrawal. A wrong
// answer here moves real money from the wrong place, so the edges are pinned down.
describe("planCashDebit", () => {
  it("takes funded money first, then refunded money", () => {
    expect(planCashDebit({ withdrawable: 20_000, refunded: 50_000 }, 30_000)).toEqual({
      fromWithdrawable: 20_000,
      fromRefunded: 10_000,
    });
  });

  it("uses only withdrawable when it covers the amount", () => {
    expect(planCashDebit({ withdrawable: 40_000, refunded: 5_000 }, 30_000)).toEqual({
      fromWithdrawable: 30_000,
      fromRefunded: 0,
    });
  });

  it("spends refunded money when nothing was funded", () => {
    expect(planCashDebit({ withdrawable: 0, refunded: 30_000 }, 30_000)).toEqual({
      fromWithdrawable: 0,
      fromRefunded: 30_000,
    });
  });

  it("returns null when the two buckets together fall short", () => {
    expect(planCashDebit({ withdrawable: 10_000, refunded: 19_999 }, 30_000)).toBeNull();
  });

  it("allows an exact-total debit", () => {
    expect(planCashDebit({ withdrawable: 10_000, refunded: 20_000 }, 30_000)).not.toBeNull();
  });

  it("rejects a negative amount rather than crediting through a debit path", () => {
    expect(planCashDebit({ withdrawable: 10_000, refunded: 0 }, -5_000)).toBeNull();
  });

  it("never plans a negative draw from either bucket", () => {
    for (const [w, r, a] of [[0, 0, 0], [5, 0, 5], [0, 5, 5], [3, 4, 7], [100, 100, 1]]) {
      const plan = planCashDebit({ withdrawable: w, refunded: r }, a)!;
      expect(plan.fromWithdrawable).toBeGreaterThanOrEqual(0);
      expect(plan.fromRefunded).toBeGreaterThanOrEqual(0);
      expect(plan.fromWithdrawable + plan.fromRefunded).toBe(a);
    }
  });
});
