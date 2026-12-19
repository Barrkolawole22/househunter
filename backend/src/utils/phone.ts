/**
 * Normalizes a Nigerian phone number to one canonical form (+234XXXXXXXXXX) so the
 * same real number can't be stored as "0803...", "234803...", and "+234 803..." as
 * three different-looking strings — which would otherwise let the uniqueness checks
 * in routes/auth.ts be trivially bypassed by typing the same number differently.
 * Numbers that don't match a recognizable Nigerian pattern are returned with only
 * whitespace/punctuation stripped, so non-Nigerian numbers still work, just unnormalized.
 */
export function normalizePhone(raw: string): string {
  const digits = raw.replace(/[^\d+]/g, "");
  if (/^0\d{10}$/.test(digits)) return `+234${digits.slice(1)}`;
  if (/^234\d{10}$/.test(digits)) return `+${digits}`;
  if (/^\+234\d{10}$/.test(digits)) return digits;
  return digits;
}

/**
 * True for something an SMS can actually be sent to: 10 to 15 digits, optionally
 * with a leading +, after normalizePhone. Rejects an email typed into the phone
 * field (how "superadmin@test.com" ended up stored as a phone number) and the
 * "+000..." placeholders scripts/create-admin.ts gives staff accounts.
 */
export function isDialablePhone(phone: string | undefined | null): boolean {
  if (!phone) return false;
  const p = normalizePhone(phone);
  return /^\+?\d{10,15}$/.test(p) && !p.startsWith("+000");
}

export const PHONE_HINT = "Enter a valid phone number, for example 0803 123 4567";
