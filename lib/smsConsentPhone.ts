/** A conservative E.164-shaped input check, not proof of a real number, ownership,
 * or permission to send. Intentionally never infers a country prefix. */
export function normalizeSmsConsentPhone(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const phone = value.trim().replace(/[ ().-]/g, "");
  return /^\+[1-9]\d{7,14}$/.test(phone) ? phone : null;
}

/** SMS is always optional; local numbers are valid for non-SMS intake. */
export function needsInternationalSmsPhone(selected: boolean, value: unknown): boolean {
  return selected && normalizeSmsConsentPhone(value) === null;
}
