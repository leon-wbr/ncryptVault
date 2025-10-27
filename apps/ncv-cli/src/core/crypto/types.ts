import { ScryptOpts } from "@noble/hashes/scrypt";

// Error types
export class CryptoError extends Error {
  constructor(
    message: string,
    public readonly code: CryptoErrorCode,
    public readonly details?: any
  ) {
    super(message);
    this.name = "CryptoError";
  }
}

export enum CryptoErrorCode {
  INVALID_PASSWORD = "INVALID_PASSWORD",
  INVALID_PARAMS = "INVALID_PARAMS",
  INVALID_INPUT = "INVALID_INPUT",
  UNSUPPORTED_ALGORITHM = "UNSUPPORTED_ALGORITHM",
  DECRYPTION_FAILED = "DECRYPTION_FAILED",
  ENCODING_ERROR = "ENCODING_ERROR",
  VALIDATION_ERROR = "VALIDATION_ERROR",
}

// Core interfaces
export interface KDFProvider {
  readonly algorithm: string;

  deriveKey(
    password: Uint8Array,
    salt: Uint8Array,
    params: KDFParameters
  ): Promise<Uint8Array>;

  validateParams(params: KDFParameters): boolean;
}

export type KDFParameters = any;

export interface AEADProvider {
  readonly algorithm: string;

  encrypt(
    plaintext: Uint8Array,
    key: Uint8Array,
    nonce: Uint8Array,
    associatedData?: Uint8Array
  ): Promise<Uint8Array>;

  decrypt(
    ciphertext: Uint8Array,
    key: Uint8Array,
    nonce: Uint8Array,
    associatedData?: Uint8Array
  ): Promise<Uint8Array>;

  readonly keyLength: number;
  readonly nonceLength: number;
  readonly tagLength: number;
}

// KDF parameter interfaces
export interface ScryptParams extends KDFParameters {
  log_n: number; // CPU/memory cost (default: 17)
  r: number; // block size (default: 8)
  p: number; // parallelization (default: 1)
  keyLength: number; // output key length (default: 32)
}

export interface Argon2idParams extends KDFParameters {
  memory: number; // memory cost in KiB (default: 65536)
  time: number; // time cost (default: 3)
  parallelism: number; // parallelism (default: 4)
  keyLength: number; // output key length (default: 32)
}

export interface HKDFParams extends KDFParameters {
  hash: string; // hash algorithm (default: 'SHA-256')
  keyLength: number; // output key length (default: 32)
  info?: Uint8Array; // optional context info
}

// Payload interfaces
export interface CryptoPayload {
  version: number;
  kdfAlgorithm: string;
  kdfParams: KDFParameters;
  aeadAlgorithm: string;
  salt: Uint8Array;
  nonce: Uint8Array;
  ciphertext: Uint8Array;
}

// KEK/DEK interfaces
export interface DataEncryptionKey {
  key: Uint8Array; // 32-byte AES key for data encryption
}

export interface KeyEncryptionKey {
  id: string; // Unique identifier for the KEK
  factorType: KEKFactorType; // Type of factor (password, recovery, passkey)
  factorId: string; // Identifier for the factor (username, recovery code ID, etc.)
  encryptedDEK: Uint8Array; // DEK encrypted with this KEK
  kdfAlgorithm: string; // KDF used to derive this KEK
  kdfParams: KDFParameters; // Parameters for KDF
  salt: Uint8Array; // Salt used for KEK derivation
  createdAt: number;
}

export enum KEKFactorType {
  PASSWORD = 'password',
  RECOVERY_CODE = 'recovery_code',
  PASSKEY = 'passkey',
  BIOMETRIC = 'biometric'
}

export interface KEKDerivationOptions {
  factorType: KEKFactorType;
  factorId: string;
  kdfAlgorithm?: string;
  kdfParams?: KDFParameters;
}

export interface DEKPayload {
  version: number;
  encryptedData: Uint8Array; // Data encrypted with DEK
  nonce: Uint8Array; // Nonce used for data encryption
  keks: KeyEncryptionKey[]; // Multiple KEKs that can unwrap the DEK
  createdAt: number;
}

// Crypto options
export interface CryptoOptions {
  kdf?: KDFParameters & { algorithm: string };
  aead?: string;
}

export const DEFAULT_ARGON2ID_PARAMS: Argon2idParams = {
  memory: 65536,
  time: 3,
  parallelism: 4,
  keyLength: 32,
};

export const DEFAULT_HKDF_PARAMS: HKDFParams = {
  hash: "SHA-256",
  keyLength: 32,
};

// Default parameters for KEK derivation
export const DEFAULT_KEK_KDF_PARAMS: Record<KEKFactorType, KDFParameters> = {
  [KEKFactorType.PASSWORD]: {
    algorithm: 'argon2id',
    memory: 65536,
    time: 3,
    parallelism: 4,
    keyLength: 32,
  },
  [KEKFactorType.RECOVERY_CODE]: {
    algorithm: 'scrypt',
    log_n: 17,
    r: 8,
    p: 1,
    keyLength: 32,
  },
  [KEKFactorType.PASSKEY]: {
    algorithm: 'hkdf',
    hash: 'SHA-256',
    keyLength: 32,
  },
  [KEKFactorType.BIOMETRIC]: {
    algorithm: 'hkdf',
    hash: 'SHA-256',
    keyLength: 32,
  },
};
