import { apiFetch } from "@/lib/api-client";

/** GET /api/auth/export — the user's own data (profile, listings, applications, wallet history). */
export async function exportMyData(): Promise<Record<string, unknown>> {
  return apiFetch("/api/auth/export");
}

/** DELETE /api/auth/account — anonymizes the account; blocked while funds are held
 *  or a listing is active. */
export async function deleteMyAccount(): Promise<{ success: boolean }> {
  return apiFetch("/api/auth/account", { method: "DELETE" });
}

/** POST /api/auth/logout-all — invalidates every other logged-in session/device;
 *  this device must log in again too. */
export async function logoutAllDevices(): Promise<{ success: boolean }> {
  return apiFetch("/api/auth/logout-all", { method: "POST" });
}

/** POST /api/auth/change-password — returns a fresh token so this device stays signed in
 *  (every other device is logged out). */
export async function changePassword(
  currentPassword: string,
  newPassword: string
): Promise<{ success: boolean; token: string }> {
  return apiFetch("/api/auth/change-password", { method: "POST", body: { currentPassword, newPassword } });
}
