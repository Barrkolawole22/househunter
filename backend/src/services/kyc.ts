import { env } from "../config/env.js";

export interface NinVerificationResult {
  status: "pending" | "passed" | "failed";
  matchedName?: string;
  reference: string;
  provider: string;
}

/**
 * Youverify NIN + selfie liveness verification. Provider is swappable (Prembly/QoreID
 * expose an equivalent synchronous-or-pending REST shape) — only this function needs
 * to change if the provider is swapped later.
 */
export async function verifyNin(params: {
  nin: string;
  selfieImageBase64: string;
  expectedName: string;
}): Promise<NinVerificationResult> {
  if (env.kycBypass) {
    // Dev-only bypass (KYC_BYPASS=true, non-production only — see config/env.ts).
    // eslint-disable-next-line no-console
    console.warn("[kyc] KYC_BYPASS active — skipping Youverify, returning passed.");
    return {
      status: "passed",
      matchedName: params.expectedName,
      reference: `dev_bypass_${Date.now()}`,
      provider: "dev-bypass",
    };
  }

  if (!env.kycApiKey) {
    // No provider configured (e.g. local dev) — return pending so the flow doesn't silently fake-pass.
    return { status: "pending", reference: `local_${Date.now()}`, provider: env.kycProvider };
  }

  const res = await fetch(`${env.kycBaseUrl}/identity/ng/nin`, {
    method: "POST",
    headers: {
      token: env.kycApiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      id: params.nin,
      isSubjectConsent: true,
      selfieImage: params.selfieImageBase64,
    }),
  });

  if (!res.ok) {
    return { status: "failed", reference: `error_${Date.now()}`, provider: env.kycProvider };
  }

  const data = (await res.json()) as {
    success: boolean;
    status?: string;
    data?: { firstName?: string; lastName?: string; livenessCheck?: { isMatch: boolean } };
    id?: string;
  };

  const matchedName = [data.data?.firstName, data.data?.lastName].filter(Boolean).join(" ");
  const nameMatches = matchedName
    ? matchedName.toLowerCase().trim() === params.expectedName.toLowerCase().trim()
    : false;
  const livenessOk = data.data?.livenessCheck?.isMatch ?? false;

  if (data.status === "pending") {
    return { status: "pending", reference: data.id ?? "", provider: env.kycProvider };
  }

  return {
    status: data.success && livenessOk && nameMatches ? "passed" : "failed",
    matchedName,
    reference: data.id ?? "",
    provider: env.kycProvider,
  };
}
