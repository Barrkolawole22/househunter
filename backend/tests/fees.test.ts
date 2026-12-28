import { describe, it, expect } from "vitest";
import { computeFees, platformOccupantSplit } from "../src/services/listingService.js";
import { env } from "../src/config/env.js";

describe("computeFees", () => {
  it("below the low-rent threshold the service fee is just the viewing deposit", () => {
    const f = computeFees({ price: env.lowRentThreshold - 1 });
    expect(f.serviceFee).toBe(env.viewingDepositAmount);
    expect(f.balancePayment).toBe(0);
  });

  it("at the threshold the percentage fee applies and the deposit counts toward it", () => {
    const f = computeFees({ price: env.lowRentThreshold });
    expect(f.serviceFee).toBe(Math.max(Math.round(env.lowRentThreshold * 0.1), f.viewingDeposit));
    expect(computeFees({ price: 2_500_000 }).serviceFee).toBe(250_000);
    expect(f.balancePayment).toBe(Math.max(f.serviceFee - f.viewingDeposit, 0));
  });

  it("balance payment is never negative", () => {
    for (const price of [0, 1, 150_000, 151_000, 500_000, 10_000_000]) {
      expect(computeFees({ price }).balancePayment).toBeGreaterThanOrEqual(0);
    }
  });

  it("deposit + balance always equals the service fee", () => {
    for (const price of [150_000, 400_000, 1_250_000, 7_000_000]) {
      const f = computeFees({ price });
      expect(f.viewingDeposit + f.balancePayment).toBe(Math.max(f.serviceFee, f.viewingDeposit));
    }
  });
});

describe("platformOccupantSplit", () => {
  it("never pays the occupant more than the fee collected", () => {
    const { occupantIncentive, platformShare } = platformOccupantSplit(10_000);
    expect(occupantIncentive).toBeLessThanOrEqual(10_000);
    expect(platformShare).toBeGreaterThanOrEqual(0);
  });

  it("splits a normal fee into incentive + platform share with nothing lost", () => {
    const fee = 200_000;
    const { occupantIncentive, platformShare } = platformOccupantSplit(fee);
    expect(occupantIncentive + platformShare).toBe(fee);
  });
});
