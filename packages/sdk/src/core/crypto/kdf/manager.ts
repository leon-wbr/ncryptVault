import {
  CryptoError,
  CryptoErrorCode,
  KDFParameters,
  KDFProvider,
} from "../types";
import { Argon2idProvider } from "./argon2id";
import { HKDFProvider } from "./hkdf";
import { ScryptProvider } from "./scrypt";

export class KDFManager {
  private providers: Map<string, KDFProvider> = new Map();

  constructor() {
    this.registerProvider(new ScryptProvider());
    this.registerProvider(new Argon2idProvider());
    this.registerProvider(new HKDFProvider());
  }

  registerProvider(provider: KDFProvider): void {
    this.providers.set(provider.algorithm, provider);
  }

  async deriveKey(
    algorithm: string,
    password: Uint8Array,
    salt: Uint8Array,
    params: KDFParameters
  ): Promise<Uint8Array> {
    const provider = this.providers.get(algorithm);
    if (!provider) {
      throw new CryptoError(
        `Unsupported KDF algorithm: ${algorithm}`,
        CryptoErrorCode.UNSUPPORTED_ALGORITHM
      );
    }

    return provider.deriveKey(password, salt, params);
  }

  validateParams(algorithm: string, params: KDFParameters): boolean {
    const provider = this.providers.get(algorithm);
    if (!provider) {
      return false;
    }

    return provider.validateParams(params);
  }

  getSupportedAlgorithms(): string[] {
    return Array.from(this.providers.keys());
  }

  getProvider(algorithm: string): KDFProvider | undefined {
    return this.providers.get(algorithm);
  }
}
