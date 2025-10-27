import { xchacha20poly1305 } from "@noble/ciphers/chacha";
import { AEADProvider, CryptoError, CryptoErrorCode } from "../types";

export class XChaCha20Poly1305Provider implements AEADProvider {
  readonly algorithm = "xchacha20-poly1305";
  readonly nonceLength = 24; // 192 bits (XChaCha20 uses 24-byte nonce)
  readonly tagLength = 16; // 128 bits (Poly1305 tag)

  // Allow configurable key lengths for testing purposes
  constructor(readonly keyLength: number = 32) {}

  async encrypt(
    plaintext: Uint8Array,
    key: Uint8Array,
    nonce: Uint8Array,
    associatedData?: Uint8Array
  ): Promise<Uint8Array> {
    this.validateInputs(plaintext, key, nonce);

    try {
      const cipher = xchacha20poly1305(key, nonce, associatedData);
      return cipher.encrypt(plaintext);
    } catch (error) {
      throw new CryptoError(
        "Encryption failed",
        CryptoErrorCode.DECRYPTION_FAILED,
        error
      );
    }
  }

  async decrypt(
    ciphertext: Uint8Array,
    key: Uint8Array,
    nonce: Uint8Array,
    associatedData?: Uint8Array
  ): Promise<Uint8Array> {
    this.validateInputs(ciphertext, key, nonce);

    if (ciphertext.length < this.tagLength) {
      throw new CryptoError(
        "Ciphertext too short",
        CryptoErrorCode.DECRYPTION_FAILED
      );
    }

    try {
      const cipher = xchacha20poly1305(key, nonce, associatedData);
      return cipher.decrypt(ciphertext);
    } catch (error) {
      throw new CryptoError(
        "Decryption failed",
        CryptoErrorCode.DECRYPTION_FAILED,
        error
      );
    }
  }

  private validateInputs(
    plaintext: Uint8Array,
    key: Uint8Array,
    nonce: Uint8Array
  ): void {
    if (key.length !== this.keyLength) {
      throw new CryptoError(
        `Invalid key length: expected ${this.keyLength}, got ${key.length}`,
        CryptoErrorCode.INVALID_PARAMS
      );
    }

    if (nonce.length !== this.nonceLength) {
      throw new CryptoError(
        `Invalid nonce length: expected ${this.nonceLength}, got ${nonce.length}`,
        CryptoErrorCode.INVALID_PARAMS
      );
    }
  }
}
