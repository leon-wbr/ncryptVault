import { AEADProvider, CryptoError, CryptoErrorCode } from "../types";
import { XChaCha20Poly1305Provider } from "./xchacha20-poly1305";

export class AEADManager {
  private providers: Map<string, AEADProvider> = new Map();

  constructor() {
    this.registerProvider(new XChaCha20Poly1305Provider());
  }

  // Allow creating providers with custom key lengths for testing
  createProvider(
    algorithm: string,
    keyLength?: number
  ): AEADProvider | undefined {
    if (algorithm === "xchacha20-poly1305") {
      return new XChaCha20Poly1305Provider(keyLength);
    }
    return this.providers.get(algorithm);
  }

  registerProvider(provider: AEADProvider): void {
    this.providers.set(provider.algorithm, provider);
  }

  async encrypt(
    algorithm: string,
    plaintext: Uint8Array,
    key: Uint8Array,
    nonce: Uint8Array,
    associatedData?: Uint8Array
  ): Promise<Uint8Array> {
    const provider = this.providers.get(algorithm);
    if (!provider) {
      throw new CryptoError(
        `Unsupported AEAD algorithm: ${algorithm}`,
        CryptoErrorCode.UNSUPPORTED_ALGORITHM
      );
    }

    return provider.encrypt(plaintext, key, nonce, associatedData);
  }

  async decrypt(
    algorithm: string,
    ciphertext: Uint8Array,
    key: Uint8Array,
    nonce: Uint8Array,
    associatedData?: Uint8Array
  ): Promise<Uint8Array> {
    const provider = this.providers.get(algorithm);
    if (!provider) {
      throw new CryptoError(
        `Unsupported AEAD algorithm: ${algorithm}`,
        CryptoErrorCode.UNSUPPORTED_ALGORITHM
      );
    }

    return provider.decrypt(ciphertext, key, nonce, associatedData);
  }

  getSupportedAlgorithms(): string[] {
    return Array.from(this.providers.keys());
  }

  getProvider(algorithm: string): AEADProvider | undefined {
    return this.providers.get(algorithm);
  }

  getAlgorithmParams(
    algorithm: string
  ): { keyLength: number; nonceLength: number; tagLength: number } | undefined {
    const provider = this.providers.get(algorithm);
    if (!provider) {
      return undefined;
    }

    return {
      keyLength: provider.keyLength,
      nonceLength: provider.nonceLength,
      tagLength: provider.tagLength,
    };
  }
}
