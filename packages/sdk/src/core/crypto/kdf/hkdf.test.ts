import { jest } from '@jest/globals';
import { hkdf } from '@noble/hashes/hkdf';
import { sha256, sha384, sha512 } from '@noble/hashes/sha2';
import { HKDFProvider } from './hkdf';
import { CryptoError, CryptoErrorCode } from '../types';

// Mock the noble hkdf and hash functions
jest.mock('@noble/hashes/hkdf');
jest.mock('@noble/hashes/sha2');

describe('HKDFProvider', () => {
  let provider: HKDFProvider;

  beforeEach(() => {
    jest.clearAllMocks();
    (hkdf as jest.MockedFunction<typeof hkdf>).mockReturnValue(new Uint8Array(32).fill(1));
    provider = new HKDFProvider();
  });

  describe('constructor', () => {
    it('should initialize with correct algorithm', () => {
      expect(provider.algorithm).toBe('hkdf');
    });
  });

  describe('deriveKey', () => {
    it('should derive key with SHA-256 by default', async () => {
      const password = new Uint8Array([1, 2, 3, 4, 5]);
      const salt = new Uint8Array(32).fill(6);
      const params = { hash: 'SHA-256', keyLength: 32 };

      const result = await provider.deriveKey(password, salt, params);

      expect(hkdf).toHaveBeenCalledWith(sha256, password, salt, new Uint8Array(0), 32);
      expect(result).toEqual(new Uint8Array(32).fill(1));
    });

    it('should derive key with specified hash algorithm', async () => {
      const password = new Uint8Array([1, 2, 3]);
      const salt = new Uint8Array(32);
      const params = { hash: 'SHA-384', keyLength: 48 };

      await provider.deriveKey(password, salt, params);

      expect(hkdf).toHaveBeenCalledWith(sha384, password, salt, new Uint8Array(0), 48);
    });

    it('should handle info parameter', async () => {
      const password = new Uint8Array([1, 2, 3]);
      const salt = new Uint8Array(32);
      const info = new Uint8Array([7, 8, 9]);
      const params = { hash: 'SHA-256', keyLength: 32, info };

      await provider.deriveKey(password, salt, params);

      expect(hkdf).toHaveBeenCalledWith(sha256, password, salt, info, 32);
    });

    it('should throw CryptoError for invalid parameters', async () => {
      const password = new Uint8Array([1, 2, 3]);
      const salt = new Uint8Array(32);
      const invalidParams = { hash: 'INVALID', keyLength: 0 }; // Invalid values

      await expect(provider.deriveKey(password, salt, invalidParams)).rejects.toThrow(
        new CryptoError('Invalid HKDF parameters', CryptoErrorCode.INVALID_PARAMS)
      );
    });

    it('should throw CryptoError when hkdf fails', async () => {
      (hkdf as jest.MockedFunction<typeof hkdf>).mockImplementation(() => {
        throw new Error('HKDF internal error');
      });

      const password = new Uint8Array([1, 2, 3]);
      const salt = new Uint8Array(32);
      const params = { hash: 'SHA-256', keyLength: 32 };

      await expect(provider.deriveKey(password, salt, params)).rejects.toThrow(
        new CryptoError('HKDF key derivation failed', CryptoErrorCode.INVALID_PARAMS)
      );
    });
  });

  describe('getHashFunction', () => {
    it('should return correct hash function for supported algorithms', () => {
      const testCases = [
        { input: 'sha256', expected: sha256 },
        { input: 'SHA256', expected: sha256 },
        { input: 'sha-256', expected: sha256 },
        { input: 'SHA-256', expected: sha256 },
        { input: 'sha384', expected: sha384 },
        { input: 'SHA384', expected: sha384 },
        { input: 'sha-384', expected: sha384 },
        { input: 'SHA-384', expected: sha384 },
        { input: 'sha512', expected: sha512 },
        { input: 'SHA512', expected: sha512 },
        { input: 'sha-512', expected: sha512 },
        { input: 'SHA-512', expected: sha512 },
      ];

      for (const { input, expected } of testCases) {
        expect((provider as any).getHashFunction(input)).toBe(expected);
      }
    });

    it('should throw error for unsupported hash algorithm', () => {
      expect(() => (provider as any).getHashFunction('md5')).toThrow(
        new CryptoError('Unsupported hash algorithm: md5', CryptoErrorCode.UNSUPPORTED_ALGORITHM)
      );

      expect(() => (provider as any).getHashFunction('')).toThrow(
        new CryptoError('Unsupported hash algorithm: ', CryptoErrorCode.UNSUPPORTED_ALGORITHM)
      );
    });
  });

  describe('validateParams', () => {
    describe('hash validation', () => {
      const validHashes = [
        'sha256', 'sha384', 'sha512',
        'SHA256', 'SHA384', 'SHA512',
        'sha-256', 'sha-384', 'sha-512',
        'SHA-256', 'SHA-384', 'SHA-512'
      ];

      it('should accept all supported hash algorithms', () => {
        for (const hash of validHashes) {
          expect(provider.validateParams({ hash, keyLength: 32 })).toBe(true);
        }
      });

      it('should reject unsupported hash algorithms', () => {
        const invalidHashes = ['md5', 'sha1', 'sha224', 'blake2b', 'invalid'];
        for (const hash of invalidHashes) {
          expect(provider.validateParams({ hash, keyLength: 32 })).toBe(false);
        }
      });
    });

    describe('keyLength validation', () => {
      it('should accept valid keyLength values', () => {
        expect(provider.validateParams({ hash: 'SHA-256', keyLength: 1 })).toBe(true);
        expect(provider.validateParams({ hash: 'SHA-256', keyLength: 32 })).toBe(true);
        expect(provider.validateParams({ hash: 'SHA-256', keyLength: 64 })).toBe(true);
      });

      it('should reject invalid keyLength values', () => {
        expect(provider.validateParams({ hash: 'SHA-256', keyLength: 0 })).toBe(false); // Too small
        expect(provider.validateParams({ hash: 'SHA-256', keyLength: 65 })).toBe(false); // Too large
        expect(provider.validateParams({ hash: 'SHA-256', keyLength: 32.5 })).toBe(false); // Not integer
        expect(provider.validateParams({ hash: 'SHA-256' } as any)).toBe(false); // Missing keyLength
      });
    });

    describe('info validation', () => {
      it('should accept valid info values', () => {
        expect(provider.validateParams({ hash: 'SHA-256', keyLength: 32, info: new Uint8Array(0) })).toBe(true);
        expect(provider.validateParams({ hash: 'SHA-256', keyLength: 32, info: new Uint8Array([1, 2, 3]) })).toBe(true);
      });

      it('should reject invalid info values', () => {
        expect(provider.validateParams({ hash: 'SHA-256', keyLength: 32, info: new Uint8Array([1, 2, 3]) })).toBe(true);
        expect(provider.validateParams({ hash: 'SHA-256', keyLength: 32, info: 'string' } as any)).toBe(false);
        expect(provider.validateParams({ hash: 'SHA-256', keyLength: 32, info: 123 } as any)).toBe(false);
        expect(provider.validateParams({ hash: 'SHA-256', keyLength: 32, info: null } as any)).toBe(false);
        expect(provider.validateParams({ hash: 'SHA-256', keyLength: 32, info: undefined })).toBe(true);
      });

      it('should accept undefined info', () => {
        expect(provider.validateParams({ hash: 'SHA-256', keyLength: 32, info: undefined })).toBe(true);
        expect(provider.validateParams({ hash: 'SHA-256', keyLength: 32 })).toBe(true);
      });
    });

    describe('edge cases', () => {
      it('should handle missing parameters', () => {
        expect(provider.validateParams({} as any)).toBe(false);
        expect(provider.validateParams({ hash: 'SHA-256' } as any)).toBe(false);
      });

      it('should handle empty hash string', () => {
        expect(provider.validateParams({ hash: '', keyLength: 32 })).toBe(false);
      });

      it('should handle case sensitivity correctly', () => {
        expect(provider.validateParams({ hash: 'sha256', keyLength: 32 })).toBe(true);
        expect(provider.validateParams({ hash: 'SHA256', keyLength: 32 })).toBe(true);
      });
    });
  });

  describe('integration tests', () => {
    it('should derive key with all parameters', async () => {
      const password = new Uint8Array([1, 2, 3, 4]);
      const salt = new Uint8Array(32).fill(5);
      const info = new Uint8Array([6, 7, 8]);
      const params = { hash: 'SHA-384', keyLength: 48, info };

      await provider.deriveKey(password, salt, params);

      expect(hkdf).toHaveBeenCalledWith(sha384, password, salt, info, 48);
    });

    it('should handle different hash algorithms in derivation', async () => {
      const password = new Uint8Array([1, 2, 3]);
      const salt = new Uint8Array(32);
      const params = { hash: 'SHA-256', keyLength: 32 };

      const hashTests = [
        { hash: 'SHA-256', expectedFn: sha256 },
        { hash: 'SHA-384', expectedFn: sha384 },
        { hash: 'SHA-512', expectedFn: sha512 },
      ];

      for (const { hash, expectedFn } of hashTests) {
        (params as any).hash = hash;
        await provider.deriveKey(password, salt, params);
        expect(hkdf).toHaveBeenCalledWith(expectedFn, password, salt, new Uint8Array(0), 32);
      }
    });

    it('should handle empty info as default', async () => {
      const password = new Uint8Array([1, 2, 3]);
      const salt = new Uint8Array(32);
      const params = { hash: 'SHA-256', keyLength: 32 };

      await provider.deriveKey(password, salt, params);

      expect(hkdf).toHaveBeenCalledWith(sha256, password, salt, new Uint8Array(0), 32);
    });
  });

  describe('error handling', () => {
    it('should wrap hkdf exceptions in CryptoError', async () => {
      const originalError = new Error('HKDF library error');
      (hkdf as jest.MockedFunction<typeof hkdf>).mockImplementation(() => {
        throw originalError;
      });

      const password = new Uint8Array([1, 2, 3]);
      const salt = new Uint8Array(32);
      const params = { hash: 'SHA-256', keyLength: 32 };

      const error = await provider.deriveKey(password, salt, params).catch(e => e);

      expect(error).toBeInstanceOf(CryptoError);
      expect(error.code).toBe(CryptoErrorCode.INVALID_PARAMS);
      expect(error.details).toBe(originalError);
    });

    it('should handle hash function errors', async () => {
      const password = new Uint8Array([1, 2, 3]);
      const salt = new Uint8Array(32);
      const params = { hash: 'unsupported', keyLength: 32 };

      await expect(provider.deriveKey(password, salt, params)).rejects.toThrow(
        new CryptoError('Unsupported hash algorithm: unsupported', CryptoErrorCode.UNSUPPORTED_ALGORITHM)
      );
    });
  });
});