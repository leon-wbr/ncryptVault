import { hkdf } from "@noble/hashes/hkdf";
import { sha256, sha384, sha512 } from "@noble/hashes/sha2";
import {
  CryptoError,
  CryptoErrorCode,
  HKDFParams,
  KDFProvider,
} from "../types";

export class HKDFProvider implements KDFProvider {
  readonly algorithm = "hkdf";

  async deriveKey(
    password: Uint8Array,
    salt: Uint8Array,
    params: HKDFParams
  ): Promise<Uint8Array> {
    if (!this.validateParams(params)) {
      throw new CryptoError(
        "Invalid HKDF parameters",
        CryptoErrorCode.INVALID_PARAMS,
        params
      );
    }

    const { hash, keyLength, info } = params;

    try {
      const hashFn = this.getHashFunction(hash);
      return hkdf(hashFn, password, salt, info || new Uint8Array(0), keyLength);
    } catch (error) {
      throw new CryptoError(
        "HKDF key derivation failed",
        CryptoErrorCode.INVALID_PARAMS,
        error
      );
    }
  }

  private getHashFunction(hash: string) {
    switch (hash.toLowerCase()) {
      case "sha256":
      case "sha-256":
        return sha256;
      case "sha384":
      case "sha-384":
        return sha384;
      case "sha512":
      case "sha-512":
        return sha512;
      default:
        throw new CryptoError(
          `Unsupported hash algorithm: ${hash}`,
          CryptoErrorCode.UNSUPPORTED_ALGORITHM
        );
    }
  }

  validateParams(params: HKDFParams): boolean {
    const { hash, keyLength } = params;

    // Validate hash algorithm
    const supportedHashes = [
      "sha256",
      "sha384",
      "sha512",
      "sha-256",
      "sha-384",
      "sha-512",
    ];
    if (!supportedHashes.includes(hash.toLowerCase())) {
      return false;
    }

    // Validate keyLength (must be positive and reasonable)
    if (!Number.isInteger(keyLength) || keyLength < 1 || keyLength > 64) {
      return false;
    }

    // Validate info if provided
    if (params.info && !(params.info instanceof Uint8Array)) {
      return false;
    }

    return true;
  }
}
