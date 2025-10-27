import { jest } from '@jest/globals';
import { KDFManager } from './manager';
import { Argon2idProvider } from './argon2id';
import { HKDFProvider } from './hkdf';
import { ScryptProvider } from './scrypt';
import { CryptoError, CryptoErrorCode } from '../types';

// Mock the providers
jest.mock('./argon2id');
jest.mock('./hkdf');
jest.mock('./scrypt');

describe('KDFManager', () => {
  let manager: KDFManager;
  let mockArgon2idProvider: jest.Mocked<Argon2idProvider>;
  let mockHKDFProvider: jest.Mocked<HKDFProvider>;
  let mockScryptProvider: jest.Mocked<ScryptProvider>;

  beforeEach(() => {
    jest.clearAllMocks();

    // Create mock provider instances without calling constructors
    mockArgon2idProvider = {
      algorithm: 'argon2id',
      deriveKey: jest.fn(),
      validateParams: jest.fn()
    } as unknown as jest.Mocked<Argon2idProvider>;

    mockHKDFProvider = {
      algorithm: 'hkdf',
      deriveKey: jest.fn(),
      validateParams: jest.fn(),
      getHashFunction: jest.fn()
    } as unknown as jest.Mocked<HKDFProvider>;

    mockScryptProvider = {
      algorithm: 'scrypt',
      deriveKey: jest.fn(),
      validateParams: jest.fn()
    } as unknown as jest.Mocked<ScryptProvider>;

    // Mock constructors
    (Argon2idProvider as jest.MockedClass<typeof Argon2idProvider>).mockImplementation(() => mockArgon2idProvider);
    (HKDFProvider as jest.MockedClass<typeof HKDFProvider>).mockImplementation(() => mockHKDFProvider);
    (ScryptProvider as jest.MockedClass<typeof ScryptProvider>).mockImplementation(() => mockScryptProvider);

    manager = new KDFManager();
  });

  describe('constructor', () => {
    it('should register all default providers', () => {
      expect(Argon2idProvider).toHaveBeenCalledTimes(1);
      expect(HKDFProvider).toHaveBeenCalledTimes(1);
      expect(ScryptProvider).toHaveBeenCalledTimes(1);

      const algorithms = manager.getSupportedAlgorithms();
      expect(algorithms).toContain('argon2id');
      expect(algorithms).toContain('hkdf');
      expect(algorithms).toContain('scrypt');
    });
  });

  describe('registerProvider', () => {
    it('should register a new provider', () => {
      const customProvider = { algorithm: 'custom-kdf' };
      manager.registerProvider(customProvider as any);

      expect(manager.getProvider('custom-kdf')).toBe(customProvider);
      expect(manager.getSupportedAlgorithms()).toContain('custom-kdf');
    });

    it('should overwrite existing provider with same algorithm', () => {
      const provider1 = { algorithm: 'test-kdf' };
      const provider2 = { algorithm: 'test-kdf' };

      manager.registerProvider(provider1 as any);
      manager.registerProvider(provider2 as any);

      expect(manager.getProvider('test-kdf')).toBe(provider2);
    });
  });

  describe('deriveKey', () => {
    beforeEach(() => {
      mockArgon2idProvider.deriveKey = jest.fn<(password: Uint8Array, salt: Uint8Array, params: any) => Promise<Uint8Array>>().mockResolvedValue(new Uint8Array(32).fill(1));
      mockHKDFProvider.deriveKey = jest.fn<(password: Uint8Array, salt: Uint8Array, params: any) => Promise<Uint8Array>>().mockResolvedValue(new Uint8Array(32).fill(2));
      mockScryptProvider.deriveKey = jest.fn<(password: Uint8Array, salt: Uint8Array, params: any) => Promise<Uint8Array>>().mockResolvedValue(new Uint8Array(32).fill(3));
    });

    it('should derive key using argon2id provider', async () => {
      const password = new Uint8Array([1, 2, 3]);
      const salt = new Uint8Array(32).fill(4);
      const params = { time: 3, memory: 65536, parallelism: 4, keyLength: 32 };

      const result = await manager.deriveKey('argon2id', password, salt, params);

      expect(mockArgon2idProvider.deriveKey).toHaveBeenCalledWith(password, salt, params);
      expect(result).toEqual(new Uint8Array(32).fill(1));
    });

    it('should derive key using hkdf provider', async () => {
      const password = new Uint8Array([5, 6, 7]);
      const salt = new Uint8Array(32).fill(8);
      const params = { hash: 'SHA-256', keyLength: 32 };

      const result = await manager.deriveKey('hkdf', password, salt, params);

      expect(mockHKDFProvider.deriveKey).toHaveBeenCalledWith(password, salt, params);
      expect(result).toEqual(new Uint8Array(32).fill(2));
    });

    it('should derive key using scrypt provider', async () => {
      const password = new Uint8Array([9, 10, 11]);
      const salt = new Uint8Array(32).fill(12);
      const params = { log_n: 17, r: 8, p: 1, keyLength: 32 };

      const result = await manager.deriveKey('scrypt', password, salt, params);

      expect(mockScryptProvider.deriveKey).toHaveBeenCalledWith(password, salt, params);
      expect(result).toEqual(new Uint8Array(32).fill(3));
    });

    it('should throw error for unsupported algorithm', async () => {
      const password = new Uint8Array([1, 2, 3]);
      const salt = new Uint8Array(32);

      await expect(manager.deriveKey('unsupported', password, salt, {})).rejects.toThrow(
        new CryptoError('Unsupported KDF algorithm: unsupported', CryptoErrorCode.UNSUPPORTED_ALGORITHM)
      );
    });
  });

  describe('validateParams', () => {
    beforeEach(() => {
      mockArgon2idProvider.validateParams = jest.fn<(params: any) => boolean>().mockReturnValue(true);
      mockHKDFProvider.validateParams = jest.fn<(params: any) => boolean>().mockReturnValue(false);
    });

    it('should validate parameters using correct provider', () => {
      const params = { time: 3, memory: 65536 };

      const result1 = manager.validateParams('argon2id', params);
      expect(mockArgon2idProvider.validateParams).toHaveBeenCalledWith(params);
      expect(result1).toBe(true);

      const result2 = manager.validateParams('hkdf', params);
      expect(mockHKDFProvider.validateParams).toHaveBeenCalledWith(params);
      expect(result2).toBe(false);
    });

    it('should return false for unsupported algorithm', () => {
      const result = manager.validateParams('unsupported', {});
      expect(result).toBe(false);
    });
  });

  describe('getSupportedAlgorithms', () => {
    it('should return all registered algorithm names', () => {
      const algorithms = manager.getSupportedAlgorithms();
      expect(algorithms).toContain('argon2id');
      expect(algorithms).toContain('hkdf');
      expect(algorithms).toContain('scrypt');
      expect(Array.isArray(algorithms)).toBe(true);
    });

    it('should include newly registered algorithms', () => {
      const customProvider = { algorithm: 'custom-kdf' };
      manager.registerProvider(customProvider as any);

      const algorithms = manager.getSupportedAlgorithms();
      expect(algorithms).toContain('custom-kdf');
    });
  });

  describe('getProvider', () => {
    it('should return provider for supported algorithm', () => {
      expect(manager.getProvider('argon2id')).toBe(mockArgon2idProvider);
      expect(manager.getProvider('hkdf')).toBe(mockHKDFProvider);
      expect(manager.getProvider('scrypt')).toBe(mockScryptProvider);
    });

    it('should return undefined for unsupported algorithm', () => {
      expect(manager.getProvider('unsupported')).toBeUndefined();
    });
  });

  describe('edge cases', () => {
    it('should handle empty parameters object', async () => {
      mockArgon2idProvider.deriveKey.mockResolvedValue(new Uint8Array(32));

      const password = new Uint8Array([1, 2, 3]);
      const salt = new Uint8Array(32);

      await expect(manager.deriveKey('argon2id', password, salt, {})).resolves.toBeInstanceOf(Uint8Array);
      expect(mockArgon2idProvider.deriveKey).toHaveBeenCalledWith(password, salt, {});
    });

    it('should handle empty password', async () => {
      mockArgon2idProvider.deriveKey.mockResolvedValue(new Uint8Array(32));

      const password = new Uint8Array(0);
      const salt = new Uint8Array(32);

      await expect(manager.deriveKey('argon2id', password, salt, {})).resolves.toBeInstanceOf(Uint8Array);
      expect(mockArgon2idProvider.deriveKey).toHaveBeenCalledWith(password, salt, {});
    });

    it('should handle empty salt', async () => {
      mockArgon2idProvider.deriveKey.mockResolvedValue(new Uint8Array(32));

      const password = new Uint8Array([1, 2, 3]);
      const salt = new Uint8Array(0);

      await expect(manager.deriveKey('argon2id', password, salt, {})).resolves.toBeInstanceOf(Uint8Array);
      expect(mockArgon2idProvider.deriveKey).toHaveBeenCalledWith(password, salt, {});
    });

    it('should handle algorithm names with different cases', () => {
      // Current implementation is case-sensitive, so this tests the expected behavior
      expect(manager.getProvider('Argon2id')).toBeUndefined();
      expect(manager.getProvider('argon2id')).toBe(mockArgon2idProvider);
    });
  });

  describe('provider interactions', () => {
    it('should call provider methods with correct parameters', async () => {
      const password = new Uint8Array([1, 2, 3, 4, 5]);
      const salt = new Uint8Array(32).fill(6);
      const params = { customParam: 'value', keyLength: 64 };

      mockArgon2idProvider.deriveKey.mockResolvedValue(new Uint8Array(64).fill(7));

      await manager.deriveKey('argon2id', password, salt, params);

      expect(mockArgon2idProvider.deriveKey).toHaveBeenCalledTimes(1);
      expect(mockArgon2idProvider.deriveKey).toHaveBeenCalledWith(password, salt, params);
    });

    it('should propagate errors from providers', async () => {
      mockArgon2idProvider.deriveKey.mockRejectedValue(new Error('Provider error'));

      const password = new Uint8Array([1, 2, 3]);
      const salt = new Uint8Array(32);

      await expect(manager.deriveKey('argon2id', password, salt, {})).rejects.toThrow('Provider error');
    });
  });
});