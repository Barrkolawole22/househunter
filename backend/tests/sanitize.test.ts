import { describe, it, expect } from "vitest";
import { escapeRegex, literalContains } from "../src/utils/sanitize.js";

describe("escapeRegex / literalContains", () => {
  it("treats regex syntax as literal text", () => {
    const rx = literalContains(".*");
    expect(rx.test("Lekki Phase 1")).toBe(false);
    expect(rx.test("weird .* title")).toBe(true);
  });

  it("is case-insensitive substring matching", () => {
    expect(literalContains("lekki").test("Lekki Phase 1")).toBe(true);
    expect(literalContains("PHASE 1").test("Lekki Phase 1")).toBe(true);
  });

  it("neutralises catastrophic-backtracking input", () => {
    const rx = literalContains("(a+)+$");
    const start = Date.now();
    expect(rx.test("a".repeat(5000) + "!")).toBe(false);
    expect(Date.now() - start).toBeLessThan(50);
  });

  it("caps very long input at 80 characters", () => {
    expect(literalContains("x".repeat(500)).source.length).toBe(80);
  });

  it("escapes every special character", () => {
    expect(escapeRegex("a.b*c+d?e^f$g{h}i(j)k|l[m]n\\o")).toBe(
      "a\\.b\\*c\\+d\\?e\\^f\\$g\\{h\\}i\\(j\\)k\\|l\\[m\\]n\\\\o"
    );
  });
});
