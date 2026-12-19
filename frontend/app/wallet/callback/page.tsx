"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AppScreen } from "@/components/app/AppScreen";
import { RequireAuth } from "@/components/app/RequireAuth";
import { verifyPayment } from "@/lib/api/wallet";
import { useAuth } from "@/lib/auth-context";
import { CheckIcon, WarningIcon } from "@/components/icons/Icons";

function WalletCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { refreshSession } = useAuth();
  const reference = searchParams.get("reference") ?? searchParams.get("trxref");
  // No reference in the URL means there's nothing to verify: start as failed.
  const [status, setStatus] = useState<"checking" | "success" | "failed">(reference ? "checking" : "failed");
  const [message, setMessage] = useState<string | null>(reference ? null : "No payment reference found.");

  useEffect(() => {
    if (!reference) return;
    verifyPayment(reference)
      .then(async (res) => {
        if (res.success) {
          setStatus("success");
          await refreshSession(); // pulls the updated wallet balance into context
        } else {
          setStatus("failed");
          setMessage(res.reason ?? "Payment could not be verified.");
        }
      })
      .catch(() => {
        setStatus("failed");
        setMessage("Something went wrong verifying the payment.");
      })
      .finally(() => {
        const next = searchParams.get("next") ?? "/profile";
        setTimeout(() => router.replace(next), 1800);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <AppScreen>
      <div className="flex h-full flex-col items-center justify-center px-8 text-center">
        {status === "checking" && (
          <div className="text-meta text-muted">Confirming your payment...</div>
        )}
        {status === "success" && (
          <>
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-green/15">
              <CheckIcon size={22} className="text-green" />
            </div>
            <div className="mb-1 text-body font-semibold">Wallet funded</div>
            <div className="text-meta text-muted">Taking you back to your profile...</div>
          </>
        )}
        {status === "failed" && (
          <>
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-red-soft">
              <WarningIcon size={22} className="text-red" />
            </div>
            <div className="mb-1 text-body font-semibold">Couldn&apos;t confirm payment</div>
            <div className="text-meta text-muted">{message}</div>
          </>
        )}
      </div>
    </AppScreen>
  );
}

export default function WalletCallbackPage() {
  return (
    <RequireAuth>
      <Suspense fallback={null}>
        <WalletCallbackContent />
      </Suspense>
    </RequireAuth>
  );
}
