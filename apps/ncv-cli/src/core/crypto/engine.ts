import { Logger } from "../../utils";
import { AEADManager } from "./aead";
import { KDFManager } from "./kdf";
import { PayloadSerializer } from "./serializer";
import {
  CryptoError,
  CryptoErrorCode,
  DataEncryptionKey,
  DEFAULT_KEK_KDF_PARAMS,
  DEKPayload,
  KEKDerivationOptions,
  KEKFactorType,
  KeyEncryptionKey,
} from "./types";
import { generateRandomBytes, normalizePassword } from "./utils";

const DEFAULT_AEAD_ALGO = "xchacha20-poly1305";

export class CryptoEngine {
  private textEncoder = new TextEncoder();
  private textDecoder = new TextDecoder();

  constructor(
    private kdfManager: KDFManager = new KDFManager(),
    private aeadManager: AEADManager = new AEADManager(),
    private serializer: PayloadSerializer = new PayloadSerializer()
  ) {}

  /**
   * Retrieves an AEAD (Authenticated Encryption with Associated Data) provider instance
   * based on the specified key length and algorithm.
   *
   * @param keyLen - The length of the cryptographic key in bytes.
   * @param algo - The AEAD algorithm to use. Defaults to {@link DEFAULT_AEAD_ALGO} if not provided.
   * @returns An instance of the AEAD provider for the specified algorithm and key length.
   * @throws {CryptoError} If the specified AEAD algorithm is not supported.
   */
  private getAeadProvider(keyLen: number, algo: string = DEFAULT_AEAD_ALGO) {
    const provider = this.aeadManager.createProvider(algo, keyLen);
    if (!provider) {
      throw new CryptoError(
        `Unsupported AEAD algorithm: ${algo}`,
        CryptoErrorCode.UNSUPPORTED_ALGORITHM
      );
    }
    return provider;
  }

  /**
   * Generate a random item ID using UUID
   */
  generateItemId(): string {
    const crypto = require("crypto");
    return crypto.randomUUID();
  }

  /**
   * Get supported KDF algorithms
   */
  getSupportedKDFAlgorithms(): string[] {
    return this.kdfManager.getSupportedAlgorithms();
  }

  /**
   * Get supported AEAD algorithms
   */
  getSupportedAEADAlgorithms(): string[] {
    return this.aeadManager.getSupportedAlgorithms();
  }

  /**
   * Generate a new DEK for data encryption
   */
  generateDEK(): DataEncryptionKey {
    return {
      key: generateRandomBytes(32),
    };
  }

  /**
   * Encrypt data with a DEK
   */
  async encryptWithDEK(
    dek: DataEncryptionKey,
    plaintext: string
  ): Promise<{ ciphertext: Uint8Array; nonce: Uint8Array }> {
    const aeadProvider = this.getAeadProvider(dek.key.length);

    const plaintextBytes = this.textEncoder.encode(plaintext);
    const nonce = generateRandomBytes(aeadProvider.nonceLength);

    const ciphertext = await aeadProvider.encrypt(
      plaintextBytes,
      dek.key,
      nonce
    );

    return { ciphertext, nonce };
  }

  /**
   * Decrypt data with a DEK
   */
  async decryptWithDEK(
    dek: DataEncryptionKey,
    ciphertext: Uint8Array,
    nonce: Uint8Array
  ): Promise<string> {
    const aeadProvider = this.getAeadProvider(dek.key.length);

    const plaintextBytes = await aeadProvider.decrypt(
      ciphertext,
      dek.key,
      nonce
    );

    return this.textDecoder.decode(plaintextBytes);
  }

  /**
   * Derive a KEK from a factor
   */
  async deriveKEK(
    factorSecret: string,
    factorType: KEKFactorType,
    options?: Partial<KEKDerivationOptions>
  ): Promise<{ kek: Uint8Array; salt: Uint8Array; kdfParams: any }> {
    const normalizedSecret = normalizePassword(factorSecret);
    const salt = generateRandomBytes(32);

    const kdfParams = {
      ...DEFAULT_KEK_KDF_PARAMS[factorType],
      ...options?.kdfParams,
    };
    const kdfAlgorithm =
      kdfParams.algorithm || DEFAULT_KEK_KDF_PARAMS[factorType].algorithm;
    delete (kdfParams as any).algorithm;

    const kek = await this.kdfManager.deriveKey(
      kdfAlgorithm,
      normalizedSecret,
      salt,
      kdfParams
    );

    return { kek, salt, kdfParams: { ...kdfParams, algorithm: kdfAlgorithm } };
  }

  /**
   * Wrap a DEK with a KEK (encrypt DEK with KEK)
   */
  async wrapDEK(
    dek: DataEncryptionKey,
    kek: Uint8Array,
    salt: Uint8Array,
    kekOptions: KEKDerivationOptions
  ): Promise<KeyEncryptionKey> {
    const aeadProvider = this.getAeadProvider(kek.length);

    const nonce = generateRandomBytes(aeadProvider.nonceLength);
    const encryptedDEK = await aeadProvider.encrypt(dek.key, kek, nonce);

    // Store nonce as part of encrypted data for unwrapping
    const encryptedDEKWithNonce = new Uint8Array(
      encryptedDEK.length + nonce.length
    );
    encryptedDEKWithNonce.set(nonce, 0);
    encryptedDEKWithNonce.set(encryptedDEK, nonce.length);

    return {
      id: this.generateItemId(),
      factorType: kekOptions.factorType,
      factorId: kekOptions.factorId,
      encryptedDEK: encryptedDEKWithNonce,
      kdfAlgorithm:
        kekOptions.kdfAlgorithm ||
        DEFAULT_KEK_KDF_PARAMS[kekOptions.factorType].algorithm,
      kdfParams:
        kekOptions.kdfParams || DEFAULT_KEK_KDF_PARAMS[kekOptions.factorType],
      salt, // Salt for KEK derivation (stored for verification)
      createdAt: Date.now(),
    };
  }

  /**
   * Unwrap a DEK with a KEK (decrypt DEK with KEK)
   */
  async unwrapDEK(
    kek: KeyEncryptionKey,
    factorSecret: string
  ): Promise<DataEncryptionKey> {
    // Re-derive the KEK
    const normalizedSecret = normalizePassword(factorSecret);
    const derivedKEK = await this.kdfManager.deriveKey(
      kek.kdfAlgorithm,
      normalizedSecret,
      kek.salt,
      kek.kdfParams
    );

    const aeadProvider = this.getAeadProvider(derivedKEK.length);

    // Extract nonce and ciphertext from stored encrypted DEK
    const nonceLength = aeadProvider.nonceLength;
    const nonce = kek.encryptedDEK.subarray(0, nonceLength);
    const ciphertext = kek.encryptedDEK.subarray(nonceLength);

    const dekKey = await aeadProvider.decrypt(ciphertext, derivedKEK, nonce);

    return {
      key: dekKey,
    };
  }

  /**
   * Create a DEK payload with multiple KEKs
   */
  async createDEKPayload(
    plaintext: string,
    kekFactors: Array<{
      factorSecret: string;
      factorType: KEKFactorType;
      factorId: string;
      options?: Partial<KEKDerivationOptions>;
    }>
  ): Promise<DEKPayload> {
    // Generate DEK
    const dek = this.generateDEK();

    // Encrypt data with DEK
    Logger.client.info("Encrypting data with DEK...");
    const { ciphertext, nonce } = await this.encryptWithDEK(dek, plaintext);

    // Create KEKs for each factor
    const keks: KeyEncryptionKey[] = [];
    for (const factor of kekFactors) {
      Logger.client.info(
        `Deriving KEK for factor type: ${factor.factorType}, id: ${factor.factorId}`
      );
      const { kek, salt, kdfParams } = await this.deriveKEK(
        factor.factorSecret,
        factor.factorType,
        factor.options
      );

      const kekOptions: KEKDerivationOptions = {
        factorType: factor.factorType,
        factorId: factor.factorId,
        kdfAlgorithm: kdfParams.algorithm,
        kdfParams,
      };

      const wrappedKEK = await this.wrapDEK(dek, kek, salt, kekOptions);
      keks.push(wrappedKEK);
    }

    return {
      version: 2, // KEK/DEK version
      encryptedData: ciphertext,
      nonce,
      keks,
      createdAt: Date.now(),
    };
  }

  /**
   * Serialize and encrypt a DEK payload for storage
   */
  async serializeDEKPayload(
    payload: DEKPayload,
    password: string
  ): Promise<`${string}1${string}`> {
    return this.serializer.serializeDEKPayload(payload, password);
  }

  /**
   * Deserialize and decrypt a DEK payload from storage
   */
  async deserializeDEKPayload(
    serializedPayload: `${string}1${string}`,
    password: string
  ): Promise<DEKPayload> {
    return this.serializer.deserializeDEKPayload(serializedPayload, password);
  }

  /**
   * Decrypt a DEK payload using any of the KEKs
   */
  async decryptDEKPayload(
    payload: DEKPayload,
    factorSecret: string,
    factorType?: KEKFactorType,
    factorId?: string
  ): Promise<string> {
    // Try each KEK until one works
    for (const kek of payload.keks) {
      // If specific factor is requested, skip others
      if (factorType && kek.factorType !== factorType) continue;
      if (factorId && kek.factorId !== factorId) continue;

      try {
        const dek = await this.unwrapDEK(kek, factorSecret);
        return await this.decryptWithDEK(
          dek,
          payload.encryptedData,
          payload.nonce
        );
      } catch (error) {
        // Continue to next KEK if this one fails
        continue;
      }
    }

    throw new CryptoError(
      "Unable to decrypt with any available KEK",
      CryptoErrorCode.DECRYPTION_FAILED
    );
  }
}
