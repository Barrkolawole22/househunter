import { describe, it, expect, beforeAll } from "vitest";
import crypto from "node:crypto";

// The webhook is how money arrives. The code comment in routes/payments.ts asks for
// this path to be tested explicitly because a raw-body bug broke it once before.
let verifyWebhookSignature: (raw: string, sig: string | undefined) => boolean;
const SECRET = "sk_test_unit_only";

beforeAll(async () => {
  process.env.PAYSTACK_SECRET_KEY = SECRET;
  ({ verifyWebhookSignature } = await import("../src/services/paystack.js"));
});

const sign = (body: string, secret = SECRET) => crypto.createHmac("sha512", secret).update(body).digest("hex");

describe("verifyWebhookSignature", () => {
  const body = JSON.stringify({ event: "charge.success", data: { reference: "ref_123", amount: 3000000 } });

  it("accepts a signature made with the secret over the exact raw body", () => {
    expect(verifyWebhookSignature(body, sign(body))).toBe(true);
  });

  it("rejects a missing signature", () => {
    expect(verifyWebhookSignature(body, undefined)).toBe(false);
  });

  it("rejects a signature made with a different secret", () => {
    expect(verifyWebhookSignature(body, sign(body, "sk_attacker"))).toBe(false);
  });

  it("rejects when the body was altered after signing (e.g. amount changed)", () => {
    const tampered = body.replace("3000000", "9000000");
    expect(verifyWebhookSignature(tampered, sign(body))).toBe(false);
  });

  it("is whitespace-sensitive: re-serialised JSON does not verify", () => {
    // Why the server keeps the raw body: JSON.stringify(JSON.parse(raw)) can differ.
    const pretty = JSON.stringify(JSON.parse(body), null, 2);
    expect(verifyWebhookSignature(pretty, sign(body))).toBe(false);
  });

  it("rejects a truncated signature without throwing", () => {
    expect(verifyWebhookSignature(body, sign(body).slice(0, 20))).toBe(false);
  });
});
