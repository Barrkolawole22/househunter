import { describe, it, expect } from "vitest";
import { normalizePhone } from "../src/utils/phone.js";
import { generateReferralCode } from "../src/services/referralService.js";

describe("normalizePhone", () => {
  it("collapses every Nigerian format to +234", () => {
    for (const raw of ["08031234567", "2348031234567", "+2348031234567", "+234 803 123 4567", "0803-123-4567"]) {
      expect(normalizePhone(raw)).toBe("+2348031234567");
    }
  });
  it("leaves non-Nigerian numbers alone apart from punctuation", () => {
    expect(normalizePhone("+44 20 7946 0958")).toBe("+442079460958");
  });
});

describe("generateReferralCode", () => {
  it("uses only unambiguous characters", () => {
    for (let i = 0; i < 500; i++) expect(generateReferralCode()).toMatch(/^[A-HJKMNP-Z2-9]{8}$/);
  });
  it("does not repeat in practice", () => {
    const seen = new Set(Array.from({ length: 2000 }, () => generateReferralCode()));
    expect(seen.size).toBe(2000);
  });
});
