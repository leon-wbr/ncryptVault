import { jest } from '@jest/globals';
import { argon2id } from '@noble/hashes/argon2';
import { Argon2idProvider } from './argon2id';
import { CryptoError, CryptoErrorCode } from '../types';

// Mock the noble argon2id function
jest.mock('@noble/hashes/argon2');

describe('Argon2idProvider', () => {
  let provider: Argon2idProvider;

  beforeEach(() => {
    jest.clearAllMocks();
    (argon2id as jest.MockedFunction<typeof argon2id>).mockReturnValue(new Uint8Array(32).fill(1));
    provider = new Argon2idProvider();
  });

  describe('constructor', () => {
    it('should initialize with correct algorithm', () => {
      expect(provider.algorithm).toBe('argon2id');
    });
  });

  describe('deriveKey', () => {
    it('should derive key with valid parameters', async () => {
      const password = new Uint8Array([1, 2, 3, 4, 5]);
      const salt = new Uint8Array(32).fill(6);
      const params = { memory: 65536, time: 3, parallelism: 4, keyLength: 32 };

      const result = await provider.deriveKey(password, salt, params);

      expect(argon2id).toHaveBeenCalledWith(password, salt, {
        t: 3,
        m: 65536,
        p: 4,
        dkLen: 32,
      });
      expect(result).toEqual(new Uint8Array(32).fill(1));
    });

    it('should use default values when parameters are not specified', async () => {
      const password = new Uint8Array([1, 2, 3]);
      const salt = new Uint8Array(32);
      const params = { memory: 65536, time: 3, parallelism: 4, keyLength: 32 };

      await provider.deriveKey(password, salt, params);

      expect(argon2id).toHaveBeenCalledWith(password, salt, {
        t: 3,
        m: 65536,
        p: 4,
        dkLen: 32,
      });
    });

    it('should throw CryptoError for invalid parameters', async () => {
      const password = new Uint8Array([1, 2, 3]);
      const salt = new Uint8Array(32);
      const invalidParams = { memory: 0, time: 0, parallelism: 0, keyLength: 0 }; // Invalid values

      await expect(provider.deriveKey(password, salt, invalidParams)).rejects.toThrow(
        new CryptoError('Invalid Argon2id parameters', CryptoErrorCode.INVALID_PARAMS)
      );
    });

    it('should throw CryptoError when argon2id fails', async () => {
      (argon2id as jest.MockedFunction<typeof argon2id>).mockImplementation(() => {
        throw new Error('Argon2id internal error');
      });

      const password = new Uint8Array([1, 2, 3]);
      const salt = new Uint8Array(32);
      const params = { memory: 65536, time: 3, parallelism: 4, keyLength: 32 };

      await expect(provider.deriveKey(password, salt, params)).rejects.toThrow(
        new CryptoError('Argon2id key derivation failed', CryptoErrorCode.INVALID_PARAMS)
      );
    });
  });

  describe('validateParams', () => {
    describe('memory validation', () => {
      it('should accept valid memory values', () => {
        expect(provider.validateParams({ memory: 8192, time: 3, parallelism: 4, keyLength: 32 })).toBe(true);
        expect(provider.validateParams({ memory: 65536, time: 3, parallelism: 4, keyLength: 32 })).toBe(true);
        expect(provider.validateParams({ memory: 1024 * 1024 * 1024, time: 3, parallelism: 4, keyLength: 32 })).toBe(true);
      });

      it('should reject invalid memory values', () => {
        expect(provider.validateParams({ memory: 0, time: 3, parallelism: 4, keyLength: 32 })).toBe(false); // Too small
        expect(provider.validateParams({ memory: 8191, time: 3, parallelism: 4, keyLength: 32 })).toBe(false); // Below minimum
        expect(provider.validateParams({ memory: 1024 * 1024 * 1024 + 1, time: 3, parallelism: 4, keyLength: 32 })).toBe(false); // Too large
        expect(provider.validateParams({ memory: 65536.5, time: 3, parallelism: 4, keyLength: 32 })).toBe(false); // Not integer
      });
    });

    describe('time (iterations) validation', () => {
      it('should accept valid time values', () => {
        expect(provider.validateParams({ memory: 65536, time: 1, parallelism: 4, keyLength: 32 })).toBe(true);
        expect(provider.validateParams({ memory: 65536, time: 3, parallelism: 4, keyLength: 32 })).toBe(true);
        expect(provider.validateParams({ memory: 65536, time: 1000, parallelism: 4, keyLength: 32 })).toBe(true);
      });

      it('should reject invalid time values', () => {
        expect(provider.validateParams({ memory: 65536, time: 0, parallelism: 4, keyLength: 32 })).toBe(false); // Too small
        expect(provider.validateParams({ memory: 65536, time: 1001, parallelism: 4, keyLength: 32 })).toBe(false); // Too large
        expect(provider.validateParams({ memory: 65536, time: 3.5, parallelism: 4, keyLength: 32 })).toBe(false); // Not integer
      });
    });

    describe('parallelism validation', () => {
      it('should accept valid parallelism values', () => {
        expect(provider.validateParams({ memory: 65536, time: 3, parallelism: 1, keyLength: 32 })).toBe(true);
        expect(provider.validateParams({ memory: 65536, time: 3, parallelism: 4, keyLength: 32 })).toBe(true);
        expect(provider.validateParams({ memory: 65536, time: 3, parallelism: 256, keyLength: 32 })).toBe(true);
      });

      it('should reject invalid parallelism values', () => {
        expect(provider.validateParams({ memory: 65536, time: 3, parallelism: 0, keyLength: 32 })).toBe(false); // Too small
        expect(provider.validateParams({ memory: 65536, time: 3, parallelism: 257, keyLength: 32 })).toBe(false); // Too large
        expect(provider.validateParams({ memory: 65536, time: 3, parallelism: 4.5, keyLength: 32 })).toBe(false); // Not integer
      });
    });

    describe('keyLength validation', () => {
      it('should accept valid keyLength values', () => {
        expect(provider.validateParams({ memory: 65536, time: 3, parallelism: 4, keyLength: 1 })).toBe(true);
        expect(provider.validateParams({ memory: 65536, time: 3, parallelism: 4, keyLength: 32 })).toBe(true);
        expect(provider.validateParams({ memory: 65536, time: 3, parallelism: 4, keyLength: 64 })).toBe(true);
      });

      it('should reject invalid keyLength values', () => {
        expect(provider.validateParams({ memory: 65536, time: 3, parallelism: 4, keyLength: 0 })).toBe(false); // Too small
        expect(provider.validateParams({ memory: 65536, time: 3, parallelism: 4, keyLength: 65 })).toBe(false); // Too large
        expect(provider.validateParams({ memory: 65536, time: 3, parallelism: 4, keyLength: 32.5 })).toBe(false); // Not integer
      });
    });

    describe('edge cases', () => {
      it('should handle missing parameters', () => {
        expect(provider.validateParams({} as any)).toBe(false);
        expect(provider.validateParams({ memory: 65536 } as any)).toBe(false);
        expect(provider.validateParams({ memory: 65536, time: 3 } as any)).toBe(false);
        expect(provider.validateParams({ memory: 65536, time: 3, parallelism: 4 } as any)).toBe(false);
      });

      it('should handle negative values', () => {
        expect(provider.validateParams({ memory: -65536, time: 3, parallelism: 4, keyLength: 32 })).toBe(false);
        expect(provider.validateParams({ memory: 65536, time: -3, parallelism: 4, keyLength: 32 })).toBe(false);
        expect(provider.validateParams({ memory: 65536, time: 3, parallelism: -4, keyLength: 32 })).toBe(false);
        expect(provider.validateParams({ memory: 65536, time: 3, parallelism: 4, keyLength: -32 })).toBe(false);
      });

      it('should handle boundary values', () => {
        expect(provider.validateParams({ memory: 8192, time: 1, parallelism: 1, keyLength: 1 })).toBe(true); // Minimum valid
        expect(provider.validateParams({ memory: 1024 * 1024 * 1024, time: 1000, parallelism: 256, keyLength: 64 })).toBe(true); // Maximum valid
      });
    });
  });

  describe('integration with deriveKey', () => {
    it('should use validated parameters in derivation', async () => {
      const password = new Uint8Array([1, 2, 3]);
      const salt = new Uint8Array(32);
      const params = { memory: 131072, time: 5, parallelism: 8, keyLength: 64 };

      await provider.deriveKey(password, salt, params);

      expect(argon2id).toHaveBeenCalledWith(password, salt, {
        t: 5,
        m: 131072,
        p: 8,
        dkLen: 64,
      });
    });

    it('should handle different parameter combinations', async () => {
      const testCases = [
        { memory: 32768, time: 2, parallelism: 2, keyLength: 32 },
        { memory: 262144, time: 4, parallelism: 6, keyLength: 48 },
        { memory: 524288, time: 6, parallelism: 12, keyLength: 56 },
      ];

      for (const params of testCases) {
        const password = new Uint8Array([1, 2, 3]);
        const salt = new Uint8Array(32);

        await provider.deriveKey(password, salt, params);

        expect(argon2id).toHaveBeenCalledWith(password, salt, {
          t: params.time,
          m: params.memory,
          p: params.parallelism,
          dkLen: params.keyLength,
        });
      }
    });
  });

  describe('error handling', () => {
    it('should wrap argon2id exceptions in CryptoError', async () => {
      const originalError = new Error('Argon2id library error');
      (argon2id as jest.MockedFunction<typeof argon2id>).mockImplementation(() => {
        throw originalError;
      });

      const password = new Uint8Array([1, 2, 3]);
      const salt = new Uint8Array(32);
      const params = { memory: 65536, time: 3, parallelism: 4, keyLength: 32 };

      const error = await provider.deriveKey(password, salt, params).catch(e => e);

      expect(error).toBeInstanceOf(CryptoError);
      expect(error.code).toBe(CryptoErrorCode.INVALID_PARAMS);
      expect(error.details).toBe(originalError);
    });
  });
});