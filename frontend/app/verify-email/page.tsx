"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AppScreen } from "@/components/app/AppScreen";
import { verifyEmail } from "@/lib/api/account-auth";
import { useAuth } from "@/lib/auth-context";
import { CheckIcon, WarningIcon } from "@/components/icons/Icons";
import Link from "next/link";

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const { refreshSession, isLoggedIn } = useAuth();
  const token = searchParams.get("token");
  // No token in the link means there's nothing to check: start as failed.
  const [status, setStatus] = useState<"checking" | "success" | "failed">(token ? "checking" : "failed");

  useEffect(() => {
    if (!token) return;
    verifyEmail(token)
      .then(async () => {
        setStatus("success");
        if (isLoggedIn) await refreshSession();
      })
      .catch(() => setStatus("failed"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <AppScreen>
      <div className="flex h-full flex-col items-center justify-center px-8 text-center">
        {status === "checking" && <div className="text-meta text-muted">Verifying…</div>}
        {status === "success" && (
          <>
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-green/15">
              <CheckIcon size={22} className="text-green" />
            </div>
            <div className="mb-1 text-body font-semibold">Email verified</div>
            <Link href="/" className="mt-3 text-meta font-semibold text-blue">
              Continue to GoodNeighbour
            </Link>
          </>
        )}
        {status === "failed" && (
          <>
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-red-soft">
              <WarningIcon size={22} className="text-red" />
            </div>
            <div className="mb-1 text-body font-semibold">Link invalid or expired</div>
            <div className="text-meta text-muted">
              {isLoggedIn ? (
                <>
                  Go to your{" "}
                  <Link href="/profile" className="font-semibold text-primary">
                    profile
                  </Link>{" "}
                  to request a new link.
                </>
              ) : (
                <>
                  <Link href="/login" className="font-semibold text-primary">
                    Sign in
                  </Link>{" "}
                  and request a new link from your profile.
                </>
              )}
            </div>
          </>
        )}
      </div>
    </AppScreen>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={null}>
      <VerifyEmailContent />
    </Suspense>
  );
}
