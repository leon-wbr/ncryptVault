/**
 * Unicode normalization utility for passwords.
 * Normalizes passwords to NFKC form for consistent key derivation.
 */
export function normalizePassword(password: string): Uint8Array {
  const normalized = password.normalize("NFKC");
  return new TextEncoder().encode(normalized);
}

/**
 * Validates that a password is not empty after normalization.
 */
export function validatePassword(password: string): boolean {
  const normalized = normalizePassword(password);
  return normalized.length > 0;
}
