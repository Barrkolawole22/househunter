"use client";

import { useAuth } from "@/lib/auth-context";
import { VerifyPhoneCard } from "@/components/app/VerifyPhoneCard";

/** The verification card, only for a signed-in user whose phone isn't verified. */
export function PhoneGate({ returnTo }: { returnTo: string }) {
  const { user } = useAuth();
  if (!user || user.phoneVerified) return null;
  return <VerifyPhoneCard returnTo={returnTo} title="Verify your phone to continue" />;
}
