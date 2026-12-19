import crypto from "node:crypto";
import { env } from "../config/env.js";

const BASE = "https://api.paystack.co";

function headers() {
  return {
    Authorization: `Bearer ${env.paystackSecretKey}`,
    "Content-Type": "application/json",
  };
}

export async function initializeTransaction(params: {
  email: string;
  amountKobo: number;
  metadata?: Record<string, unknown>;
  callbackUrl?: string;
}) {
  const res = await fetch(`${BASE}/transaction/initialize`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({
      email: params.email,
      amount: params.amountKobo,
      metadata: params.metadata,
      callback_url: params.callbackUrl,
    }),
  });
  if (!res.ok) throw new Error(`Paystack initialize failed: ${res.status}`);
  return res.json() as Promise<{
    status: boolean;
    data: { authorization_url: string; access_code: string; reference: string };
  }>;
}

export async function verifyTransaction(reference: string) {
  const res = await fetch(`${BASE}/transaction/verify/${encodeURIComponent(reference)}`, {
    headers: headers(),
  });
  if (!res.ok) throw new Error(`Paystack verify failed: ${res.status}`);
  return res.json() as Promise<{
    status: boolean;
    data: { status: string; amount: number; reference: string; metadata: Record<string, unknown> };
  }>;
}

export async function initiateTransfer(params: {
  amountKobo: number;
  recipientCode: string;
  reason: string;
}) {
  const res = await fetch(`${BASE}/transfer`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({
      source: "balance",
      amount: params.amountKobo,
      recipient: params.recipientCode,
      reason: params.reason,
    }),
  });
  if (!res.ok) throw new Error(`Paystack transfer failed: ${res.status}`);
  return res.json() as Promise<{ status: boolean; data: { reference: string; status: string } }>;
}

export async function createTransferRecipient(params: {
  name: string;
  accountNumber: string;
  bankCode: string;
}) {
  const res = await fetch(`${BASE}/transferrecipient`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({
      type: "nuban",
      name: params.name,
      account_number: params.accountNumber,
      bank_code: params.bankCode,
      currency: "NGN",
    }),
  });
  if (!res.ok) throw new Error(`Paystack recipient creation failed: ${res.status}`);
  return res.json() as Promise<{ status: boolean; data: { recipient_code: string } }>;
}

/**
 * Verifies the `x-paystack-signature` header against the raw request body using HMAC-SHA512.
 * Critical: must be run on the raw (unparsed) body — this is the exact class of bug that
 * previously broke ContomatorAI's webhook handling.
 */
export function verifyWebhookSignature(rawBody: string, signatureHeader: string | undefined): boolean {
  if (!signatureHeader) return false;
  const expected = crypto
    .createHmac("sha512", env.paystackSecretKey)
    .update(rawBody)
    .digest("hex");
  // Constant-time comparison to avoid timing attacks.
  const a = Buffer.from(expected);
  const b = Buffer.from(signatureHeader);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
