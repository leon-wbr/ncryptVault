import { jest } from '@jest/globals';
import { CryptoEngine } from './engine';
import { AEADManager } from './aead';
import { KDFManager } from './kdf';
import { PayloadSerializer } from './serializer';
import { CryptoError, CryptoErrorCode, KEKFactorType } from './types';

// Mock external dependencies
jest.mock('./aead');
jest.mock('./kdf');
jest.mock('./serializer');

// Mock Web Crypto API
const mockGetRandomValues = jest.fn();
const mockRandomBytes = jest.fn();
Object.defineProperty(global, 'crypto', {
  value: {
    getRandomValues: mockGetRandomValues,
  },
  writable: true,
});
jest.mock('crypto', () => ({
  randomBytes: mockRandomBytes,
}), { virtual: true });

describe('CryptoEngine Edge Cases and External Dependencies', () => {
  let engine: CryptoEngine;
  let mockAeadManager: jest.Mocked<AEADManager>;
  let mockKdfManager: jest.Mocked<KDFManager>;
  let mockSerializer: jest.Mocked<PayloadSerializer>;

  beforeEach(() => {
    jest.clearAllMocks();

    mockAeadManager = new AEADManager() as jest.Mocked<AEADManager>;
    mockKdfManager = new KDFManager() as jest.Mocked<KDFManager>;
    mockSerializer = new PayloadSerializer() as jest.Mocked<PayloadSerializer>;

    // Setup default mocks
    mockAeadManager.getSupportedAlgorithms.mockReturnValue(['xchacha20-poly1305']);
    mockKdfManager.getSupportedAlgorithms.mockReturnValue(['argon2id', 'scrypt', 'hkdf']);

    engine = new CryptoEngine(mockKdfManager, mockAeadManager, mockSerializer);
  });

  describe('External Dependency Mocks', () => {
    it('should handle crypto.getRandomValues failures', () => {
      mockGetRandomValues.mockImplementation(() => {
        throw new Error('Random generation failed');
      });

      expect(() => engine.generateRandomBytes(32)).toThrow('Random generation failed');
    });

    it('should handle crypto.randomBytes failures', async () => {
      mockRandomBytes.mockImplementation(() => {
        throw new Error('Random bytes failed');
      });

      await expect(mockSerializer.serialize('password', new Uint8Array(32))).rejects.toThrow();
    });

    it('should handle @noble/ciphers failures', async () => {
      const mockProvider = {
        algorithm: 'xchacha20-poly1305',
        keyLength: 32,
        nonceLength: 24,
        tagLength: 16,
        encrypt: jest.fn().mockImplementation(() => {
          throw new Error('Cipher operation failed');
        }),
        decrypt: jest.fn(),
      };
      mockAeadManager.createProvider.mockReturnValue(mockProvider);

      const dek = { key: new Uint8Array(32) };
      await expect(engine.encryptWithDEK(dek, 'test')).rejects.toThrow();
    });

    it('should handle @noble/hashes failures', async () => {
      mockKdfManager.deriveKey.mockRejectedValue(new Error('Hash function failed'));

      await expect(engine.deriveKEK('password', KEKFactorType.PASSWORD)).rejects.toThrow('Hash function failed');
    });
  });

  describe('Input Validation Edge Cases', () => {
    describe('Empty and null inputs', () => {
      it('should handle empty password in deriveKEK', async () => {
        mockKdfManager.deriveKey.mockResolvedValue(new Uint8Array(32));

        const result = await engine.deriveKEK('', KEKFactorType.PASSWORD);
        expect(result.kek).toBeInstanceOf(Uint8Array);
      });

      it('should handle empty plaintext in encryptWithDEK', async () => {
        const mockProvider = {
          algorithm: 'xchacha20-poly1305',
          keyLength: 32,
          nonceLength: 24,
          tagLength: 16,
          encrypt: jest.fn().mockResolvedValue(new Uint8Array(16)), // Just auth tag
          decrypt: jest.fn(),
        };
        mockAeadManager.createProvider.mockReturnValue(mockProvider);

        const dek = { key: new Uint8Array(32) };
        const result = await engine.encryptWithDEK(dek, '');

        expect(result.ciphertext.length).toBe(16); // Authentication tag only
      });

      it('should handle empty ciphertext in decryptWithDEK', async () => {
        const mockProvider = {
          algorithm: 'xchacha20-poly1305',
          keyLength: 32,
          nonceLength: 24,
          tagLength: 16,
          encrypt: jest.fn(),
          decrypt: jest.fn().mockResolvedValue(new Uint8Array(0)),
        };
        mockAeadManager.createProvider.mockReturnValue(mockProvider);

        const dek = { key: new Uint8Array(32) };
        const nonce = new Uint8Array(24);
        const result = await engine.decryptWithDEK(dek, new Uint8Array(16), nonce); // Just auth tag

        expect(result).toBe('');
      });
    });

    describe('Large inputs', () => {
      it('should handle very large plaintext', async () => {
        const largePlaintext = 'x'.repeat(1024 * 1024); // 1MB
        const mockProvider = {
          nonceLength: 24,
          encrypt: jest.fn().mockResolvedValue(new Uint8Array(largePlaintext.length + 16)),
          decrypt: jest.fn(),
        };
        mockAeadManager.createProvider.mockReturnValue(mockProvider);

        const dek = { key: new Uint8Array(32) };
        const result = await engine.encryptWithDEK(dek, largePlaintext);

        expect(result.ciphertext.length).toBe(largePlaintext.length + 16);
      });

      it('should handle maximum salt length', async () => {
        const maxSalt = new Uint8Array(1024).fill(1);
        mockKdfManager.deriveKey.mockResolvedValue(new Uint8Array(32));

        await expect(engine.deriveKEK('password', KEKFactorType.PASSWORD, {
          kdfParams: { salt: maxSalt }
        })).resolves.toBeDefined();
      });
    });

    describe('Invalid key lengths', () => {
      it('should reject DEK with invalid key length', async () => {
        const invalidDek = { key: new Uint8Array(16) }; // Too short
        const mockProvider = {
          algorithm: 'xchacha20-poly1305',
          keyLength: 32,
          nonceLength: 24,
          tagLength: 16,
          encrypt: jest.fn(),
          decrypt: jest.fn(),
        };
        mockAeadManager.createProvider.mockReturnValue(mockProvider);

        await expect(engine.encryptWithDEK(invalidDek, 'test')).rejects.toThrow(
          'Invalid key length: expected 32, got 16'
        );
      });

      it('should handle custom key lengths in providers', async () => {
        const customDek = { key: new Uint8Array(64) };
        const mockProvider = {
          algorithm: 'xchacha20-poly1305',
          keyLength: 64,
          nonceLength: 24,
          tagLength: 16,
          encrypt: jest.fn().mockResolvedValue(new Uint8Array([1, 2, 3])),
          decrypt: jest.fn(),
        };
        mockAeadManager.createProvider.mockReturnValue(mockProvider);

        const result = await engine.encryptWithDEK(customDek, 'test');
        expect(result).toBeDefined();
      });
    });

    describe('Invalid factor types', () => {
      it('should handle unknown KEK factor type', async () => {
        mockKdfManager.deriveKey.mockResolvedValue(new Uint8Array(32));

        // This should work as long as the factor type has default params
        const result = await engine.deriveKEK('password', 'unknown' as KEKFactorType);
        expect(result).toBeDefined();
      });

      it('should handle biometric factor type', async () => {
        mockKdfManager.deriveKey.mockResolvedValue(new Uint8Array(32));

        const result = await engine.deriveKEK('biometric-data', KEKFactorType.BIOMETRIC);
        expect(result).toBeDefined();
      });
    });
  });

  describe('Concurrency and Race Conditions', () => {
    it('should handle concurrent encryption operations', async () => {
      const mockProvider = {
        algorithm: 'xchacha20-poly1305',
        keyLength: 32,
        nonceLength: 24,
        tagLength: 16,
        encrypt: jest.fn().mockResolvedValue(new Uint8Array([1, 2, 3])),
        decrypt: jest.fn(),
      };
      mockAeadManager.createProvider.mockReturnValue(mockProvider);

      const dek = { key: new Uint8Array(32) };
      const operations = Array.from({ length: 10 }, () =>
        engine.encryptWithDEK(dek, 'test')
      );

      const results = await Promise.all(operations);
      expect(results).toHaveLength(10);
      results.forEach(result => {
        expect(result.ciphertext).toEqual(new Uint8Array([1, 2, 3]));
      });
    });

    it('should handle concurrent KEK derivations', async () => {
      mockKdfManager.deriveKey.mockResolvedValue(new Uint8Array(32));

      const operations = Array.from({ length: 5 }, () =>
        engine.deriveKEK('password', KEKFactorType.PASSWORD)
      );

      const results = await Promise.all(operations);
      expect(results).toHaveLength(5);
      results.forEach(result => {
        expect(result.kek).toBeInstanceOf(Uint8Array);
      });
    });
  });

  describe('Memory and Resource Management', () => {
    it('should handle memory-intensive operations', async () => {
      const largeData = new Uint8Array(1024 * 1024).fill(1); // 1MB
      const mockProvider = {
        algorithm: 'xchacha20-poly1305',
        keyLength: 32,
        nonceLength: 24,
        tagLength: 16,
        encrypt: jest.fn().mockResolvedValue(new Uint8Array(largeData.length + 16)),
        decrypt: jest.fn().mockResolvedValue(largeData),
      };
      mockAeadManager.createProvider.mockReturnValue(mockProvider);

      const dek = { key: new Uint8Array(32) };
      const nonce = new Uint8Array(24);

      const ciphertext = await engine.encryptWithDEK(dek, new TextDecoder().decode(largeData));
      const plaintext = await engine.decryptWithDEK(dek, ciphertext.ciphertext, ciphertext.nonce);

      expect(plaintext.length).toBe(largeData.length);
    });

    it('should handle many KEKs in payload', async () => {
      const plaintext = 'test';
      const kekFactors = Array.from({ length: 100 }, (_, i) => ({
        factorSecret: `password${i}`,
        factorType: KEKFactorType.PASSWORD,
        factorId: `user${i}`,
      }));

      mockKdfManager.deriveKey.mockResolvedValue(new Uint8Array(32));

      const payload = await engine.createDEKPayload(plaintext, kekFactors);
      expect(payload.keks).toHaveLength(100);
    });
  });

  describe('Error Recovery and Resilience', () => {
    it('should recover from partial failures in multi-KEK decryption', async () => {
      const payload = {
        version: 2,
        encryptedData: new Uint8Array([1, 2, 3]),
        nonce: new Uint8Array(24),
        keks: [
          { factorType: KEKFactorType.PASSWORD, factorId: 'user1' },
          { factorType: KEKFactorType.RECOVERY_CODE, factorId: 'recovery1' },
        ],
        createdAt: Date.now(),
      };

      // First KEK fails, second succeeds
      (engine as any).unwrapDEK
        .mockRejectedValueOnce(new Error('Wrong KEK'))
        .mockResolvedValueOnce({ key: new Uint8Array(32) });

      jest.spyOn(engine as any, 'decryptWithDEK').mockResolvedValue('success');

      const result = await engine.decryptDEKPayload(payload, 'recovery-password');
      expect(result).toBe('success');
    });

    it('should handle all KEKs failing', async () => {
      const payload = {
        version: 2,
        encryptedData: new Uint8Array([1, 2, 3]),
        nonce: new Uint8Array(24),
        keks: [
          { factorType: KEKFactorType.PASSWORD, factorId: 'user1' },
        ],
        createdAt: Date.now(),
      };

      (engine as any).unwrapDEK.mockRejectedValue(new Error('Wrong KEK'));

      await expect(engine.decryptDEKPayload(payload, 'wrong-password')).rejects.toThrow(
        'Unable to decrypt with any available KEK'
      );
    });
  });

  describe('Timing and Performance Edge Cases', () => {
    it('should handle very fast operations', async () => {
      const mockProvider = {
        algorithm: 'xchacha20-poly1305',
        keyLength: 32,
        nonceLength: 24,
        tagLength: 16,
        encrypt: jest.fn().mockResolvedValue(new Uint8Array([1])),
        decrypt: jest.fn().mockResolvedValue(new Uint8Array([2])),
      };
      mockAeadManager.createProvider.mockReturnValue(mockProvider);

      const start = Date.now();
      const dek = { key: new Uint8Array(32) };
      await engine.encryptWithDEK(dek, 'test');
      const end = Date.now();

      expect(end - start).toBeLessThan(100); // Should complete quickly
    });

    it('should handle timeout-like scenarios in mocks', async () => {
      const mockProvider = {
        algorithm: 'xchacha20-poly1305',
        keyLength: 32,
        nonceLength: 24,
        tagLength: 16,
        encrypt: jest.fn().mockImplementation(() => new Promise(resolve =>
          setTimeout(() => resolve(new Uint8Array([1])), 10)
        )),
        decrypt: jest.fn(),
      };
      mockAeadManager.createProvider.mockReturnValue(mockProvider);

      const dek = { key: new Uint8Array(32) };
      const result = await engine.encryptWithDEK(dek, 'test');

      expect(result).toBeDefined();
    });
  });

  describe('Cross-Version Compatibility', () => {
    it('should handle different payload versions', async () => {
      const oldVersionPayload = {
        version: 1,
        encryptedData: new Uint8Array([1, 2, 3]),
        nonce: new Uint8Array(24),
        keks: [],
        createdAt: Date.now(),
      };

      jest.spyOn(engine as any, 'decryptWithDEK').mockResolvedValue('decrypted');

      // This should work regardless of version (version checking is in serializer)
      const result = await engine.decryptDEKPayload(oldVersionPayload, 'password');
      expect(result).toBe('decrypted');
    });
  });

  describe('Boundary Conditions', () => {
    it('should handle minimum valid inputs', async () => {
      const mockProvider = {
        algorithm: 'xchacha20-poly1305',
        keyLength: 32,
        nonceLength: 24,
        tagLength: 16,
        encrypt: jest.fn().mockResolvedValue(new Uint8Array(16)),
        decrypt: jest.fn().mockResolvedValue(new Uint8Array(0)),
      };
      mockAeadManager.createProvider.mockReturnValue(mockProvider);

      const dek = { key: new Uint8Array(32) };
      const nonce = new Uint8Array(24);

      const result = await engine.decryptWithDEK(dek, new Uint8Array(16), nonce);
      expect(result).toBe('');
    });

    it('should handle maximum reasonable inputs', async () => {
      const maxReasonableData = 'x'.repeat(10 * 1024 * 1024); // 10MB
      const mockProvider = {
        algorithm: 'xchacha20-poly1305',
        keyLength: 32,
        nonceLength: 24,
        tagLength: 16,
        encrypt: jest.fn().mockResolvedValue(new Uint8Array(maxReasonableData.length + 16)),
        decrypt: jest.fn(),
      };
      mockAeadManager.createProvider.mockReturnValue(mockProvider);

      const dek = { key: new Uint8Array(32) };
      const result = await engine.encryptWithDEK(dek, maxReasonableData);

      expect(result.ciphertext.length).toBe(maxReasonableData.length + 16);
    });

    it('should handle Unicode edge cases', async () => {
      const unicodeText = '🚀🌟💫🎉🎊✨🎈🎆🎇🎨🎭🎪🎫🎬🎤🎧🎼🎹🥁🎷🎺🔔🎵🎶🎼🎷🎺🎸🪕🎹🥁🔔🎵🎶';
      const mockProvider = {
        algorithm: 'xchacha20-poly1305',
        keyLength: 32,
        nonceLength: 24,
        tagLength: 16,
        encrypt: jest.fn().mockResolvedValue(new Uint8Array([1, 2, 3])),
        decrypt: jest.fn().mockResolvedValue(new TextEncoder().encode(unicodeText)),
      };
      mockAeadManager.createProvider.mockReturnValue(mockProvider);

      const dek = { key: new Uint8Array(32) };
      const { ciphertext, nonce } = await engine.encryptWithDEK(dek, unicodeText);
      const result = await engine.decryptWithDEK(dek, ciphertext, nonce);

      expect(result).toBe(unicodeText);
    });
  });
});