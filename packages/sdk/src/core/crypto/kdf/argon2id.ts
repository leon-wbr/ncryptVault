import { argon2id } from "@noble/hashes/argon2";
import {
  Argon2idParams,
  CryptoError,
  CryptoErrorCode,
  KDFProvider,
} from "../types";

export class Argon2idProvider implements KDFProvider {
  readonly algorithm = "argon2id";

  async deriveKey(
    password: Uint8Array,
    salt: Uint8Array,
    params: Argon2idParams
  ): Promise<Uint8Array> {
    if (!this.validateParams(params)) {
      throw new CryptoError(
        "Invalid Argon2id parameters",
        CryptoErrorCode.INVALID_PARAMS,
        params
      );
    }

    const { memory, time, parallelism, keyLength } = params;

    try {
      return argon2id(password, salt, {
        t: time,
        m: memory,
        p: parallelism,
        dkLen: keyLength,
      });
    } catch (error) {
      throw new CryptoError(
        "Argon2id key derivation failed",
        CryptoErrorCode.INVALID_PARAMS,
        error
      );
    }
  }

  validateParams(params: Argon2idParams): boolean {
    const { memory, time, parallelism, keyLength } = params;

    // Validate memory (must be at least 8 KiB, reasonable upper limit)
    if (
      !Number.isInteger(memory) ||
      memory < 8192 ||
      memory > 1024 * 1024 * 1024
    ) {
      return false;
    }

    // Validate time (iterations, must be positive)
    if (!Number.isInteger(time) || time < 1 || time > 1000) {
      return false;
    }

    // Validate parallelism (must be positive, reasonable upper limit)
    if (
      !Number.isInteger(parallelism) ||
      parallelism < 1 ||
      parallelism > 256
    ) {
      return false;
    }

    // Validate keyLength (must be positive and reasonable)
    if (!Number.isInteger(keyLength) || keyLength < 1 || keyLength > 64) {
      return false;
    }

    return true;
  }
}
