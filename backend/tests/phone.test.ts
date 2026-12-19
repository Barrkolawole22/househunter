import { describe, it, expect } from "vitest";
import { isDialablePhone, normalizePhone } from "../src/utils/phone.js";

describe("isDialablePhone", () => {
  it("accepts Nigerian numbers however they're typed", () => {
    for (const p of ["08031234567", "0803 123 4567", "2348031234567", "+234 803 123 4567"]) {
      expect(isDialablePhone(p)).toBe(true);
    }
    expect(normalizePhone("0803 123 4567")).toBe("+2348031234567");
  });
  it("accepts other countries' full numbers", () => {
    expect(isDialablePhone("+447911123456")).toBe(true);
  });
  it("rejects emails, short numbers and staff placeholders", () => {
    expect(isDialablePhone("superadmin@test.com")).toBe(false);
    expect(isDialablePhone("12345")).toBe(false);
    expect(isDialablePhone("+0001797536874")).toBe(false);
    expect(isDialablePhone("")).toBe(false);
    expect(isDialablePhone(undefined)).toBe(false);
  });
});
