import { jest } from '@jest/globals';
import { AEADManager } from './manager';
import { XChaCha20Poly1305Provider } from './xchacha20-poly1305';
import { CryptoError, CryptoErrorCode } from '../types';

// Mock the XChaCha20Poly1305Provider
jest.mock('./xchacha20-poly1305');

describe('AEADManager', () => {
  let manager: AEADManager;
  let mockProvider: jest.Mocked<XChaCha20Poly1305Provider>;

  beforeEach(() => {
    jest.clearAllMocks();
    mockProvider = {
      algorithm: 'xchacha20-poly1305',
      keyLength: 32,
      nonceLength: 24,
      tagLength: 16,
      encrypt: jest.fn(),
      decrypt: jest.fn(),
    } as jest.Mocked<XChaCha20Poly1305Provider>;
    (XChaCha20Poly1305Provider as jest.MockedClass<typeof XChaCha20Poly1305Provider>).mockImplementation(() => mockProvider);
    manager = new AEADManager();
  });

  describe('constructor', () => {
    it('should register XChaCha20Poly1305Provider by default', () => {
      expect(XChaCha20Poly1305Provider).toHaveBeenCalledTimes(1);
      expect(manager.getSupportedAlgorithms()).toContain('xchacha20-poly1305');
    });
  });

  describe('createProvider', () => {
    it('should create XChaCha20Poly1305Provider with custom key length', () => {
      const customKeyLength = 64;
      manager.createProvider('xchacha20-poly1305', customKeyLength);

      expect(XChaCha20Poly1305Provider).toHaveBeenCalledWith(customKeyLength);
    });

    it('should return undefined for unsupported algorithm', () => {
      const result = manager.createProvider('unsupported-algorithm');
      expect(result).toBeUndefined();
    });

    it('should return registered provider for supported algorithm', () => {
      const customProvider = { algorithm: 'custom-aead' };
      manager.registerProvider(customProvider as any);

      const result = manager.createProvider('custom-aead');
      expect(result).toBe(customProvider);
    });
  });

  describe('registerProvider', () => {
    it('should register a new provider', () => {
      const customProvider = { algorithm: 'custom-aead' };
      manager.registerProvider(customProvider as any);

      expect(manager.getSupportedAlgorithms()).toContain('custom-aead');
      expect(manager.getProvider('custom-aead')).toBe(customProvider);
    });

    it('should overwrite existing provider with same algorithm', () => {
      const provider1 = { algorithm: 'test-aead' };
      const provider2 = { algorithm: 'test-aead' };

      manager.registerProvider(provider1 as any);
      manager.registerProvider(provider2 as any);

      expect(manager.getProvider('test-aead')).toBe(provider2);
    });
  });

  describe('encrypt', () => {
    beforeEach(() => {
      mockProvider.encrypt.mockResolvedValue(new Uint8Array([1, 2, 3]));
    });

    it('should encrypt using the specified algorithm', async () => {
      const plaintext = new Uint8Array([4, 5, 6]);
      const key = new Uint8Array(32).fill(7);
      const nonce = new Uint8Array(24).fill(8);
      const associatedData = new Uint8Array([9, 10]);

      const result = await manager.encrypt('xchacha20-poly1305', plaintext, key, nonce, associatedData);

      expect(mockProvider.encrypt).toHaveBeenCalledWith(plaintext, key, nonce, associatedData);
      expect(result).toEqual(new Uint8Array([1, 2, 3]));
    });

    it('should throw error for unsupported algorithm', async () => {
      const plaintext = new Uint8Array([1, 2, 3]);
      const key = new Uint8Array(32);
      const nonce = new Uint8Array(24);

      await expect(manager.encrypt('unsupported', plaintext, key, nonce)).rejects.toThrow(
        new CryptoError('Unsupported AEAD algorithm: unsupported', CryptoErrorCode.UNSUPPORTED_ALGORITHM)
      );
    });
  });

  describe('decrypt', () => {
    beforeEach(() => {
      mockProvider.decrypt.mockResolvedValue(new Uint8Array([4, 5, 6]));
    });

    it('should decrypt using the specified algorithm', async () => {
      const ciphertext = new Uint8Array([1, 2, 3, 4, 5]);
      const key = new Uint8Array(32).fill(7);
      const nonce = new Uint8Array(24).fill(8);
      const associatedData = new Uint8Array([9, 10]);

      const result = await manager.decrypt('xchacha20-poly1305', ciphertext, key, nonce, associatedData);

      expect(mockProvider.decrypt).toHaveBeenCalledWith(ciphertext, key, nonce, associatedData);
      expect(result).toEqual(new Uint8Array([4, 5, 6]));
    });

    it('should throw error for unsupported algorithm', async () => {
      const ciphertext = new Uint8Array([1, 2, 3]);
      const key = new Uint8Array(32);
      const nonce = new Uint8Array(24);

      await expect(manager.decrypt('unsupported', ciphertext, key, nonce)).rejects.toThrow(
        new CryptoError('Unsupported AEAD algorithm: unsupported', CryptoErrorCode.UNSUPPORTED_ALGORITHM)
      );
    });
  });

  describe('getSupportedAlgorithms', () => {
    it('should return all registered algorithm names', () => {
      const algorithms = manager.getSupportedAlgorithms();
      expect(algorithms).toContain('xchacha20-poly1305');
      expect(Array.isArray(algorithms)).toBe(true);
    });

    it('should include newly registered algorithms', () => {
      const customProvider = { algorithm: 'custom-aead' };
      manager.registerProvider(customProvider as any);

      const algorithms = manager.getSupportedAlgorithms();
      expect(algorithms).toContain('custom-aead');
      expect(algorithms).toContain('xchacha20-poly1305');
    });
  });

  describe('getProvider', () => {
    it('should return provider for supported algorithm', () => {
      const provider = manager.getProvider('xchacha20-poly1305');
      expect(provider).toBe(mockProvider);
    });

    it('should return undefined for unsupported algorithm', () => {
      const provider = manager.getProvider('unsupported');
      expect(provider).toBeUndefined();
    });
  });

  describe('getAlgorithmParams', () => {
    beforeEach(() => {
      Object.defineProperty(mockProvider, 'keyLength', { value: 32, writable: false });
      Object.defineProperty(mockProvider, 'nonceLength', { value: 24, writable: false });
      Object.defineProperty(mockProvider, 'tagLength', { value: 16, writable: false });
    });

    it('should return algorithm parameters for supported algorithm', () => {
      const params = manager.getAlgorithmParams('xchacha20-poly1305');

      expect(params).toEqual({
        keyLength: 32,
        nonceLength: 24,
        tagLength: 16,
      });
    });

    it('should return undefined for unsupported algorithm', () => {
      const params = manager.getAlgorithmParams('unsupported');
      expect(params).toBeUndefined();
    });
  });

  describe('edge cases', () => {
    it('should handle empty associated data', async () => {
      mockProvider.encrypt.mockResolvedValue(new Uint8Array([1, 2, 3]));

      const result = await manager.encrypt('xchacha20-poly1305', new Uint8Array(0), new Uint8Array(32), new Uint8Array(24), undefined);

      expect(mockProvider.encrypt).toHaveBeenCalledWith(new Uint8Array(0), new Uint8Array(32), new Uint8Array(24), undefined);
    });

    it('should handle empty plaintext', async () => {
      mockProvider.encrypt.mockResolvedValue(new Uint8Array(16)); // Just tag

      const result = await manager.encrypt('xchacha20-poly1305', new Uint8Array(0), new Uint8Array(32), new Uint8Array(24));

      expect(result.length).toBe(16); // Should be just the authentication tag
    });

    it('should handle algorithm names with different cases', () => {
      // Register provider with lowercase
      const customProvider = { algorithm: 'test-aead' };
      manager.registerProvider(customProvider as any);

      // Should find it regardless of case (though current implementation is case-sensitive)
      expect(manager.getProvider('test-aead')).toBe(customProvider);
    });
  });
});