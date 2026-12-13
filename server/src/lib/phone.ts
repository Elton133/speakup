/**
 * Phone numbers. Ghana first: people type them every way ("024 123 4567",
 * "0241234567", "233241234567", "+233 24 123 4567"), and they are stored in
 * one form, E.164: "+233241234567".
 */

/** Ghana mobile numbers: 9 digits after the country code, starting 2 or 5. */
const GH_NATIONAL = /^[25]\d{8}$/;

export function normalizeGhanaPhone(input: string): string | null {
  let digits = input.replace(/[\s\-().]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  if (digits.startsWith("00233")) digits = digits.slice(5);
  else if (digits.startsWith("233")) digits = digits.slice(3);
  else if (digits.startsWith("0")) digits = digits.slice(1);
  if (!/^\d+$/.test(digits) || !GH_NATIONAL.test(digits)) return null;
  return `+233${digits}`;
}

/** "+233241234567" → "024 123 4567", the way people in Ghana write it. */
export function displayGhanaPhone(e164: string) {
  const n = e164.replace(/^\+233/, "0");
  return `${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}`;
}

/**
 * Every account has an email address (it is the unique key the database was
 * built on). An account made with a phone number alone gets this stand-in,
 * which is never shown and never mailed.
 */
export const placeholderEmailForPhone = (e164: string) => `p${e164.replace(/\D/g, "")}@phone.forooms.invalid`;

/** Stand-in addresses: phone-only accounts, and social sign-ins that shared no email. */
export function isPlaceholderEmail(email: string | null | undefined) {
  return !email || /@(phone\.forooms\.invalid|users\.speakup\.local)$/.test(email);
}
