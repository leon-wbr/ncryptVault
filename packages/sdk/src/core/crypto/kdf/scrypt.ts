import { scrypt, ScryptOpts } from "@noble/hashes/scrypt";
import {
  CryptoError,
  CryptoErrorCode,
  KDFProvider,
  ScryptParams,
} from "../types";

export const DEFAULT_SCRYPT_OPTS: ScryptOpts = {
  N: 2 ** 14, // 16384
  r: 8,
  p: 1,
  dkLen: 32,
};

export class ScryptProvider implements KDFProvider {
  readonly algorithm = "scrypt";

  async deriveKey(
    password: Uint8Array,
    salt: Uint8Array,
    params: ScryptParams
  ): Promise<Uint8Array> {
    // Convert ScryptParams to ScryptOpts
    const scryptOpts: ScryptOpts = {
      N: 2 ** params.log_n,
      r: params.r,
      p: params.p,
      dkLen: params.keyLength,
    };

    if (!this.validateParams(scryptOpts)) {
      throw new CryptoError(
        "Invalid Scrypt parameters",
        CryptoErrorCode.INVALID_PARAMS,
        params
      );
    }

    try {
      return scrypt(password, salt, scryptOpts);
    } catch (error) {
      throw new CryptoError(
        "Scrypt key derivation failed",
        CryptoErrorCode.INVALID_PARAMS,
        error
      );
    }
  }

  validateParams(params: ScryptOpts): boolean {
    const { N, r, p, dkLen } = params;

    // Validate N (must be a power of 2 between 2 and 2^32)
    if (!Number.isInteger(N) || N < 2 || N > 2 ** 32 || (N & (N - 1)) !== 0) {
      return false;
    }

    // Validate r (block size, typically 8)
    if (!Number.isInteger(r) || r < 1 || r > 256) {
      return false;
    }

    // Validate p (parallelization, typically 1)
    if (!Number.isInteger(p) || p < 1 || p > 256) {
      return false;
    }

    // Validate dkLen (must be positive and reasonable)
    if (
      dkLen === undefined ||
      !Number.isInteger(dkLen) ||
      dkLen < 1 ||
      dkLen > 1024
    ) {
      return false;
    }

    // Check memory usage (rough estimate: N * r * 128 bytes)
    const estimatedMemory = N * r * 128;
    if (estimatedMemory > 1024 * 1024 * 1024) {
      // 1GB limit
      return false;
    }

    return true;
  }
}
