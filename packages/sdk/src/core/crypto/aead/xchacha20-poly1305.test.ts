import { jest } from '@jest/globals';
import { xchacha20poly1305 } from '@noble/ciphers/chacha';
import { XChaCha20Poly1305Provider } from './xchacha20-poly1305';
import { CryptoError, CryptoErrorCode } from '../types';

// Mock the noble cipher
jest.mock('@noble/ciphers/chacha');

describe('XChaCha20Poly1305Provider', () => {
  let provider: XChaCha20Poly1305Provider;
  let mockCipher: any;

  beforeEach(() => {
    jest.clearAllMocks();

    // Create mock cipher
    mockCipher = {
      encrypt: jest.fn(),
      decrypt: jest.fn(),
    };

    // Mock the xchacha20poly1305 function
    (xchacha20poly1305 as jest.MockedFunction<typeof xchacha20poly1305>).mockReturnValue(mockCipher);

    provider = new XChaCha20Poly1305Provider();
  });

  describe('constructor', () => {
    it('should initialize with default key length of 32', () => {
      const provider = new XChaCha20Poly1305Provider();
      expect(provider.keyLength).toBe(32);
      expect(provider.algorithm).toBe('xchacha20-poly1305');
      expect(provider.nonceLength).toBe(24);
      expect(provider.tagLength).toBe(16);
    });

    it('should accept custom key length', () => {
      const customKeyLength = 64;
      const provider = new XChaCha20Poly1305Provider(customKeyLength);
      expect(provider.keyLength).toBe(customKeyLength);
    });
  });

  describe('encrypt', () => {
    beforeEach(() => {
      mockCipher.encrypt.mockReturnValue(new Uint8Array([1, 2, 3, 4, 5]));
    });

    it('should encrypt plaintext successfully', async () => {
      const plaintext = new Uint8Array([72, 101, 108, 108, 111]); // "Hello"
      const key = new Uint8Array(32).fill(1);
      const nonce = new Uint8Array(24).fill(2);
      const associatedData = new Uint8Array([3, 4]);

      const result = await provider.encrypt(plaintext, key, nonce, associatedData);

      expect(xchacha20poly1305).toHaveBeenCalledWith(key, nonce, associatedData);
      expect(mockCipher.encrypt).toHaveBeenCalledWith(plaintext);
      expect(result).toEqual(new Uint8Array([1, 2, 3, 4, 5]));
    });

    it('should encrypt without associated data', async () => {
      const plaintext = new Uint8Array([1, 2, 3]);
      const key = new Uint8Array(32).fill(1);
      const nonce = new Uint8Array(24).fill(2);

      await provider.encrypt(plaintext, key, nonce);

      expect(xchacha20poly1305).toHaveBeenCalledWith(key, nonce, undefined);
    });

    it('should throw CryptoError on encryption failure', async () => {
      mockCipher.encrypt.mockImplementation(() => {
        throw new Error('Encryption failed');
      });

      const plaintext = new Uint8Array([1, 2, 3]);
      const key = new Uint8Array(32).fill(1);
      const nonce = new Uint8Array(24).fill(2);

      await expect(provider.encrypt(plaintext, key, nonce)).rejects.toThrow(
        new CryptoError('Encryption failed', CryptoErrorCode.DECRYPTION_FAILED)
      );
    });

    describe('input validation', () => {
      it('should throw error for invalid key length', async () => {
        const plaintext = new Uint8Array([1, 2, 3]);
        const invalidKey = new Uint8Array(16); // Too short
        const nonce = new Uint8Array(24).fill(1);

        await expect(provider.encrypt(plaintext, invalidKey, nonce)).rejects.toThrow(
          new CryptoError('Invalid key length: expected 32, got 16', CryptoErrorCode.INVALID_PARAMS)
        );
      });

      it('should throw error for invalid nonce length', async () => {
        const plaintext = new Uint8Array([1, 2, 3]);
        const key = new Uint8Array(32).fill(1);
        const invalidNonce = new Uint8Array(16); // Too short

        await expect(provider.encrypt(plaintext, key, invalidNonce)).rejects.toThrow(
          new CryptoError('Invalid nonce length: expected 24, got 16', CryptoErrorCode.INVALID_PARAMS)
        );
      });

      it('should accept custom key length', async () => {
        const customProvider = new XChaCha20Poly1305Provider(64);
        const plaintext = new Uint8Array([1, 2, 3]);
        const key = new Uint8Array(64).fill(1);
        const nonce = new Uint8Array(24).fill(2);

        mockCipher.encrypt.mockReturnValue(new Uint8Array([5, 6, 7]));

        const result = await customProvider.encrypt(plaintext, key, nonce);

        expect(result).toEqual(new Uint8Array([5, 6, 7]));
      });
    });
  });

  describe('decrypt', () => {
    beforeEach(() => {
      mockCipher.decrypt.mockReturnValue(new Uint8Array([72, 101, 108, 108, 111])); // "Hello"
    });

    it('should decrypt ciphertext successfully', async () => {
      const ciphertext = new Uint8Array([1, 2, 3, 4, 5, 6, 7]); // ciphertext + tag
      const key = new Uint8Array(32).fill(1);
      const nonce = new Uint8Array(24).fill(2);
      const associatedData = new Uint8Array([3, 4]);

      const result = await provider.decrypt(ciphertext, key, nonce, associatedData);

      expect(xchacha20poly1305).toHaveBeenCalledWith(key, nonce, associatedData);
      expect(mockCipher.decrypt).toHaveBeenCalledWith(ciphertext);
      expect(result).toEqual(new Uint8Array([72, 101, 108, 108, 111]));
    });

    it('should decrypt without associated data', async () => {
      const ciphertext = new Uint8Array([1, 2, 3, 4, 5]);
      const key = new Uint8Array(32).fill(1);
      const nonce = new Uint8Array(24).fill(2);

      await provider.decrypt(ciphertext, key, nonce);

      expect(xchacha20poly1305).toHaveBeenCalledWith(key, nonce, undefined);
    });

    it('should throw error for ciphertext too short', async () => {
      const shortCiphertext = new Uint8Array(15); // Shorter than tag length
      const key = new Uint8Array(32).fill(1);
      const nonce = new Uint8Array(24).fill(2);

      await expect(provider.decrypt(shortCiphertext, key, nonce)).rejects.toThrow(
        new CryptoError('Ciphertext too short', CryptoErrorCode.DECRYPTION_FAILED)
      );
    });

    it('should throw CryptoError on decryption failure', async () => {
      mockCipher.decrypt.mockImplementation(() => {
        throw new Error('Decryption failed');
      });

      const ciphertext = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);
      const key = new Uint8Array(32).fill(1);
      const nonce = new Uint8Array(24).fill(2);

      await expect(provider.decrypt(ciphertext, key, nonce)).rejects.toThrow(
        new CryptoError('Decryption failed', CryptoErrorCode.DECRYPTION_FAILED)
      );
    });

    describe('input validation', () => {
      it('should throw error for invalid key length', async () => {
        const ciphertext = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);
        const invalidKey = new Uint8Array(16); // Too short
        const nonce = new Uint8Array(24).fill(1);

        await expect(provider.decrypt(ciphertext, invalidKey, nonce)).rejects.toThrow(
          new CryptoError('Invalid key length: expected 32, got 16', CryptoErrorCode.INVALID_PARAMS)
        );
      });

      it('should throw error for invalid nonce length', async () => {
        const ciphertext = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);
        const key = new Uint8Array(32).fill(1);
        const invalidNonce = new Uint8Array(16); // Too short

        await expect(provider.decrypt(ciphertext, key, invalidNonce)).rejects.toThrow(
          new CryptoError('Invalid nonce length: expected 24, got 16', CryptoErrorCode.INVALID_PARAMS)
        );
      });
    });
  });

  describe('edge cases', () => {
    it('should handle empty plaintext', async () => {
      mockCipher.encrypt.mockReturnValue(new Uint8Array(16)); // Just authentication tag

      const result = await provider.encrypt(new Uint8Array(0), new Uint8Array(32).fill(1), new Uint8Array(24).fill(2));

      expect(result.length).toBe(16); // Should be just the authentication tag
    });

    it('should handle empty ciphertext decryption', async () => {
      const emptyCiphertext = new Uint8Array(16); // Just authentication tag

      mockCipher.decrypt.mockReturnValue(new Uint8Array(0));

      const result = await provider.decrypt(emptyCiphertext, new Uint8Array(32).fill(1), new Uint8Array(24).fill(2));

      expect(result.length).toBe(0);
    });

    it('should handle large plaintext', async () => {
      const largePlaintext = new Uint8Array(1024 * 1024).fill(1); // 1MB
      const key = new Uint8Array(32).fill(2);
      const nonce = new Uint8Array(24).fill(3);

      mockCipher.encrypt.mockReturnValue(new Uint8Array(largePlaintext.length + 16));

      const result = await provider.encrypt(largePlaintext, key, nonce);

      expect(result.length).toBe(largePlaintext.length + 16); // plaintext + tag
    });

    it('should handle associated data of various sizes', async () => {
      const plaintext = new Uint8Array([1, 2, 3]);
      const key = new Uint8Array(32).fill(1);
      const nonce = new Uint8Array(24).fill(2);
      const associatedData = new Uint8Array(100).fill(5);

      mockCipher.encrypt.mockReturnValue(new Uint8Array([6, 7, 8]));

      await provider.encrypt(plaintext, key, nonce, associatedData);

      expect(xchacha20poly1305).toHaveBeenCalledWith(key, nonce, associatedData);
    });
  });

  describe('constants', () => {
    it('should have correct algorithm constants', () => {
      expect(provider.algorithm).toBe('xchacha20-poly1305');
      expect(provider.nonceLength).toBe(24);
      expect(provider.tagLength).toBe(16);
    });
  });
});