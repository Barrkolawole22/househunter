import { describe, it, expect, vi, afterEach } from "vitest";
import Fastify from "fastify";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

async function originsWith(value: string | undefined, frontendUrl = "https://househunter.example") {
  vi.resetModules();
  if (value === undefined) vi.stubEnv("ALLOWED_ORIGINS", undefined as unknown as string);
  else vi.stubEnv("ALLOWED_ORIGINS", value);
  vi.stubEnv("FRONTEND_URL", frontendUrl);
  vi.stubEnv("NODE_ENV", "test");
  const { env } = await import("../src/config/env.js");
  return env.allowedOrigins;
}

describe("ALLOWED_ORIGINS", () => {
  it("an empty line falls back to FRONTEND_URL instead of blocking every site", async () => {
    expect(await originsWith("")).toContain("https://househunter.example");
    expect(await originsWith("  ,  ")).toContain("https://househunter.example");
  });
  it("a listed value is used as given", async () => {
    expect(await originsWith("https://a.ng, https://b.ng")).toEqual(["https://a.ng", "https://b.ng"]);
  });
});

describe("GET /api/config/public", () => {
  it("returns the money figures from .env", async () => {
    vi.stubEnv("VIEWING_DEPOSIT_AMOUNT", "35000");
    vi.stubEnv("SERVICE_FEE_PERCENT_OF_RENT", "15");
    const app = Fastify();
    await app.register((await import("../src/routes/config.js")).default);
    const res = await app.inject({ method: "GET", url: "/api/config/public" });
    expect(res.json()).toMatchObject({ viewingDeposit: 35000, serviceFeePercent: 15, commitmentFee: expect.any(Number) });
    await app.close();
  });
});
