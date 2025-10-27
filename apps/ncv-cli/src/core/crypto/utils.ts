/**
 * Unicode normalization utility for passwords.
 * Normalizes passwords to NFKC form for consistent key derivation.
 */
export function normalizePassword(password: string): Uint8Array {
  // Normalize to NFKC (Normalization Form KC - Compatibility Decomposition, followed by Canonical Composition)
  // This ensures consistent representation of equivalent characters
  const normalized = password.normalize('NFKC');

  // Convert to UTF-8 bytes
  return new TextEncoder().encode(normalized);
}

/**
 * Validates that a password is not empty after normalization.
 */
export function validatePassword(password: string): boolean {
  const normalized = normalizePassword(password);
  return normalized.length > 0;
}

/**
 * Secure random byte generation using Node.js crypto.
 */
export function generateRandomBytes(length: number): Uint8Array {
  const crypto = require('crypto');
  return crypto.randomBytes(length);
}

/**
 * Constant-time comparison for cryptographic operations.
 */
export function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) {
    return false;
  }

  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }

  return result === 0;
}