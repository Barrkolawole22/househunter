"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { AppScreen } from "@/components/app/AppScreen";
import type { UserRole } from "@/lib/types";
import NotFound from "@/app/not-found";

/** Set once a staff account has signed in on this browser (see below). */
const STAFF_DEVICE_KEY = "hh_staff_device";
const isStaffRole = (r?: string) => r === "admin" || r === "cs";

/**
 * Wrap any page that needs a logged-in user (and optionally a specific role, or
 * one of several — e.g. a CS-only page that admins should also be able to open).
 * Redirects to /login (preserving the intended destination) while the
 * session is still loading nothing is rendered, avoiding a flash of the
 * protected screen for logged-out visitors.
 *
 * Staff-only pages (admin/cs) don't advertise themselves: a renter or poster sees the
 * normal "page not found" screen, and so does a signed-out visitor, unless a staff
 * account has signed in on this browser before (then it's a staff member whose
 * session ended, and they're sent to sign in as usual).
 */
export function RequireAuth({
  children,
  role,
}: {
  children: React.ReactNode;
  role?: UserRole | UserRole[];
}) {
  const { user, isLoggedIn, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [redirectHome, setRedirectHome] = useState(false);
  const allowedRoles = role ? (Array.isArray(role) ? role : [role]) : null;
  // "renter" and "occupant" are the same account type now (browse, apply AND post), so
  // a page allowing either one allows both. Staff roles (admin/cs) stay distinct.
  const normalize = (r: UserRole) => (r === "occupant" ? "renter" : r);
  const roleOk =
    !allowedRoles || (user?.role && allowedRoles.map(normalize).includes(normalize(user.role)));

  const staffOnly = Boolean(allowedRoles && allowedRoles.every((r) => isStaffRole(r)));
  const [staffDevice, setStaffDevice] = useState<boolean | null>(null);
  useEffect(() => {
    try {
      if (isStaffRole(user?.role)) localStorage.setItem(STAFF_DEVICE_KEY, "1");
      setStaffDevice(localStorage.getItem(STAFF_DEVICE_KEY) === "1");
    } catch {
      setStaffDevice(false);
    }
  }, [user?.role]);
  const hideAsNotFound = staffOnly && !loading && staffDevice !== null && ((!isLoggedIn && !staffDevice) || (isLoggedIn && !roleOk && !isStaffRole(user?.role)));

  useEffect(() => {
    if (loading || hideAsNotFound) return;
    if (!isLoggedIn) {
      if (staffOnly && staffDevice === null) return; // still checking this browser
      router.replace(`/login?redirect=${encodeURIComponent(pathname ?? "/")}`);
      return;
    }
    if (!roleOk) {
      const timer = setTimeout(() => setRedirectHome(true), 2000);
      return () => clearTimeout(timer);
    }
  }, [loading, isLoggedIn, roleOk, router, pathname, hideAsNotFound, staffOnly, staffDevice]);

  useEffect(() => {
    if (redirectHome) router.replace("/");
  }, [redirectHome, router]);

  if (hideAsNotFound) return <NotFound />;
  if (loading || !isLoggedIn) return null;

  if (!roleOk) {
    return (
      <AppScreen>
        <div className="flex h-full flex-col items-center justify-center px-8 text-center">
          <div className="mb-2 text-body font-semibold">
            This section is for {allowedRoles?.join(" or ")} accounts
          </div>
          <div className="text-meta text-muted">
            Your account is a {user?.role}. Taking you back to the homepage...
          </div>
        </div>
      </AppScreen>
    );
  }

  return <>{children}</>;
}
