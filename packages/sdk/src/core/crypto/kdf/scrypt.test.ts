import { jest } from '@jest/globals';
import { scrypt, ScryptOpts } from '@noble/hashes/scrypt';
import { ScryptProvider, DEFAULT_SCRYPT_OPTS } from './scrypt';
import { CryptoError, CryptoErrorCode } from '../types';

// Mock the noble scrypt function
jest.mock('@noble/hashes/scrypt');

describe('ScryptProvider', () => {
  let provider: ScryptProvider;

  beforeEach(() => {
    jest.clearAllMocks();
    (scrypt as jest.MockedFunction<typeof scrypt>).mockReturnValue(new Uint8Array(32).fill(1));
    provider = new ScryptProvider();
  });

  describe('constructor', () => {
    it('should initialize with correct algorithm', () => {
      expect(provider.algorithm).toBe('scrypt');
    });
  });

  describe('deriveKey', () => {
    it('should derive key with valid parameters', async () => {
      const password = new Uint8Array([1, 2, 3, 4, 5]);
      const salt = new Uint8Array(32).fill(6);
      const params = { log_n: 14, r: 8, p: 1, keyLength: 32 };

      const result = await provider.deriveKey(password, salt, params);

      expect(scrypt).toHaveBeenCalledWith(password, salt, {
        N: 2 ** 14, // 16384
        r: 8,
        p: 1,
        dkLen: 32,
      });
      expect(result).toEqual(new Uint8Array(32).fill(1));
    });

    it('should convert log_n to N correctly', async () => {
      const password = new Uint8Array([1, 2, 3]);
      const salt = new Uint8Array(32);
      const params = { log_n: 17, r: 8, p: 1, keyLength: 32 };

      await provider.deriveKey(password, salt, params);

      expect(scrypt).toHaveBeenCalledWith(password, salt, {
        N: 2 ** 17, // 131072
        r: 8,
        p: 1,
        dkLen: 32,
      });
    });

    it('should use default parameters when not specified', async () => {
      const password = new Uint8Array([1, 2, 3]);
      const salt = new Uint8Array(32);
      const params = { log_n: 16, r: 8, p: 1, keyLength: 32 };

      await provider.deriveKey(password, salt, params);

      expect(scrypt).toHaveBeenCalledWith(password, salt, {
        N: 65536,
        r: 8,
        p: 1,
        dkLen: 32,
      });
    });

    it('should throw CryptoError for invalid parameters', async () => {
      const password = new Uint8Array([1, 2, 3]);
      const salt = new Uint8Array(32);
      const invalidParams = { log_n: 1, r: 0, p: 0, keyLength: 0 }; // Invalid values

      await expect(provider.deriveKey(password, salt, invalidParams)).rejects.toThrow(
        new CryptoError('Invalid Scrypt parameters', CryptoErrorCode.INVALID_PARAMS)
      );
    });

    it('should throw CryptoError when scrypt fails', async () => {
      (scrypt as jest.MockedFunction<typeof scrypt>).mockImplementation(() => {
        throw new Error('Scrypt internal error');
      });

      const password = new Uint8Array([1, 2, 3]);
      const salt = new Uint8Array(32);
      const params = { log_n: 14, r: 8, p: 1, keyLength: 32 };

      await expect(provider.deriveKey(password, salt, params)).rejects.toThrow(
        new CryptoError('Scrypt key derivation failed', CryptoErrorCode.INVALID_PARAMS)
      );
    });
  });

  describe('validateParams', () => {
    describe('N (CPU/memory cost) validation', () => {
      it('should accept valid N values', () => {
        expect(provider.validateParams({ N: 2, r: 8, p: 1, dkLen: 32 })).toBe(true);
        expect(provider.validateParams({ N: 1024, r: 8, p: 1, dkLen: 32 })).toBe(true);
        expect(provider.validateParams({ N: 16384, r: 8, p: 1, dkLen: 32 })).toBe(true);
      });

      it('should reject invalid N values', () => {
        expect(provider.validateParams({ N: 1, r: 8, p: 1, dkLen: 32 })).toBe(false); // Too small
        expect(provider.validateParams({ N: 2 ** 32 + 1, r: 8, p: 1, dkLen: 32 })).toBe(false); // Too large
        expect(provider.validateParams({ N: 3, r: 8, p: 1, dkLen: 32 })).toBe(false); // Not power of 2
        expect(provider.validateParams({ N: 6, r: 8, p: 1, dkLen: 32 })).toBe(false); // Not power of 2
      });
    });

    describe('r (block size) validation', () => {
      it('should accept valid r values', () => {
        expect(provider.validateParams({ N: 1024, r: 1, p: 1, dkLen: 32 })).toBe(true);
        expect(provider.validateParams({ N: 1024, r: 8, p: 1, dkLen: 32 })).toBe(true);
        expect(provider.validateParams({ N: 1024, r: 256, p: 1, dkLen: 32 })).toBe(true);
      });

      it('should reject invalid r values', () => {
        expect(provider.validateParams({ N: 1024, r: 0, p: 1, dkLen: 32 })).toBe(false); // Too small
        expect(provider.validateParams({ N: 1024, r: 257, p: 1, dkLen: 32 })).toBe(false); // Too large
        expect(provider.validateParams({ N: 1024, r: 1.5, p: 1, dkLen: 32 })).toBe(false); // Not integer
      });
    });

    describe('p (parallelization) validation', () => {
      it('should accept valid p values', () => {
        expect(provider.validateParams({ N: 1024, r: 8, p: 1, dkLen: 32 })).toBe(true);
        expect(provider.validateParams({ N: 1024, r: 8, p: 128, dkLen: 32 })).toBe(true);
        expect(provider.validateParams({ N: 1024, r: 8, p: 256, dkLen: 32 })).toBe(true);
      });

      it('should reject invalid p values', () => {
        expect(provider.validateParams({ N: 1024, r: 8, p: 0, dkLen: 32 })).toBe(false); // Too small
        expect(provider.validateParams({ N: 1024, r: 8, p: 257, dkLen: 32 })).toBe(false); // Too large
        expect(provider.validateParams({ N: 1024, r: 8, p: 2.5, dkLen: 32 })).toBe(false); // Not integer
      });
    });

    describe('dkLen (key length) validation', () => {
      it('should accept valid dkLen values', () => {
        expect(provider.validateParams({ N: 1024, r: 8, p: 1, dkLen: 1 })).toBe(true);
        expect(provider.validateParams({ N: 1024, r: 8, p: 1, dkLen: 32 })).toBe(true);
        expect(provider.validateParams({ N: 1024, r: 8, p: 1, dkLen: 1024 })).toBe(true);
      });

      it('should reject invalid dkLen values', () => {
        expect(provider.validateParams({ N: 1024, r: 8, p: 1, dkLen: 0 })).toBe(false); // Too small
        expect(provider.validateParams({ N: 1024, r: 8, p: 1, dkLen: 1025 })).toBe(false); // Too large
        expect(provider.validateParams({ N: 1024, r: 8, p: 1, dkLen: undefined })).toBe(false); // Undefined
        expect(provider.validateParams({ N: 1024, r: 8, p: 1, dkLen: 1.5 })).toBe(false); // Not integer
      });
    });

    describe('memory usage validation', () => {
      it('should accept reasonable memory usage', () => {
        expect(provider.validateParams({ N: 1024, r: 8, p: 1, dkLen: 32 })).toBe(true); // ~8KB
        expect(provider.validateParams({ N: 16384, r: 8, p: 1, dkLen: 32 })).toBe(true); // ~128KB
      });

      it('should reject excessive memory usage', () => {
        const excessiveMemory = { N: 2 ** 20, r: 8, p: 1, dkLen: 32 }; // ~8GB
        expect(provider.validateParams(excessiveMemory)).toBe(false);
      });
    });

    describe('edge cases', () => {
      it('should handle missing parameters', () => {
        expect(provider.validateParams({} as any)).toBe(false);
        expect(provider.validateParams({ N: 1024 } as any)).toBe(false);
        expect(provider.validateParams({ N: 1024, r: 8 } as any)).toBe(false);
        expect(provider.validateParams({ N: 1024, r: 8, p: 1 } as any)).toBe(false);
      });

      it('should handle non-integer values', () => {
        expect(provider.validateParams({ N: 1024.5, r: 8, p: 1, dkLen: 32 })).toBe(false);
        expect(provider.validateParams({ N: 1024, r: 8.5, p: 1, dkLen: 32 })).toBe(false);
        expect(provider.validateParams({ N: 1024, r: 8, p: 1.5, dkLen: 32 })).toBe(false);
        expect(provider.validateParams({ N: 1024, r: 8, p: 1, dkLen: 32.5 })).toBe(false);
      });

      it('should handle negative values', () => {
        expect(provider.validateParams({ N: -1024, r: 8, p: 1, dkLen: 32 })).toBe(false);
        expect(provider.validateParams({ N: 1024, r: -8, p: 1, dkLen: 32 })).toBe(false);
        expect(provider.validateParams({ N: 1024, r: 8, p: -1, dkLen: 32 })).toBe(false);
        expect(provider.validateParams({ N: 1024, r: 8, p: 1, dkLen: -32 })).toBe(false);
      });
    });
  });

  describe('DEFAULT_SCRYPT_OPTS', () => {
    it('should have correct default values', () => {
      expect(DEFAULT_SCRYPT_OPTS).toEqual({
        N: 2 ** 14, // 16384
        r: 8,
        p: 1,
        dkLen: 32,
      });
    });
  });

  describe('integration with deriveKey', () => {
    it('should use validated parameters in derivation', async () => {
      const password = new Uint8Array([1, 2, 3]);
      const salt = new Uint8Array(32);
      const params = { log_n: 10, r: 4, p: 2, keyLength: 64 };

      await provider.deriveKey(password, salt, params);

      expect(scrypt).toHaveBeenCalledWith(password, salt, {
        N: 2 ** 10, // 1024
        r: 4,
        p: 2,
        dkLen: 64,
      });
    });
  });
});