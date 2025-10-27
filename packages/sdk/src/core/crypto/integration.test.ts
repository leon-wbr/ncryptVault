import { jest } from '@jest/globals';
import { CryptoEngine } from './engine';
import { AEADManager } from './aead';
import { KDFManager } from './kdf';
import { PayloadSerializer } from './serializer';
import { KEKFactorType } from './types';

// Mock the managers and serializer for integration tests
jest.mock('./aead');
jest.mock('./kdf');
jest.mock('./serializer');

describe('CryptoEngine Integration Tests', () => {
  let engine: CryptoEngine;
  let mockAeadManager: jest.Mocked<AEADManager>;
  let mockKdfManager: jest.Mocked<KDFManager>;
  let mockSerializer: jest.Mocked<PayloadSerializer>;

  beforeEach(() => {
    jest.clearAllMocks();

    mockAeadManager = new AEADManager() as jest.Mocked<AEADManager>;
    mockKdfManager = new KDFManager() as jest.Mocked<KDFManager>;
    mockSerializer = new PayloadSerializer() as jest.Mocked<PayloadSerializer>;

    // Setup default mock behaviors
    mockAeadManager.getSupportedAlgorithms.mockReturnValue(['xchacha20-poly1305']);
    mockKdfManager.getSupportedAlgorithms.mockReturnValue(['argon2id', 'scrypt', 'hkdf']);

    // Mock KDF derivation
    mockKdfManager.deriveKey
      .mockResolvedValueOnce(new Uint8Array(32).fill(1)) // KEK derivation
      .mockResolvedValueOnce(new Uint8Array(32).fill(2)); // Second KEK derivation

    // Mock AEAD operations
    const mockProvider = {
      algorithm: 'xchacha20-poly1305',
      keyLength: 32,
      nonceLength: 24,
      tagLength: 16,
      encrypt: jest.fn(),
      decrypt: jest.fn(),
    };
    mockProvider.encrypt.mockResolvedValue(new Uint8Array([3, 4, 5]));
    mockProvider.decrypt.mockResolvedValue(new Uint8Array([6, 7, 8]));
    mockAeadManager.createProvider.mockReturnValue(mockProvider);

    // Mock serializer
    mockSerializer.serializeDEKPayload.mockResolvedValue('serialized-payload' as any);
    mockSerializer.deserializeDEKPayload.mockResolvedValue({
      version: 2,
      encryptedData: new Uint8Array([9, 10, 11]),
      nonce: new Uint8Array(24).fill(12),
      keks: [],
      createdAt: Date.now(),
    });

    engine = new CryptoEngine(mockKdfManager, mockAeadManager, mockSerializer);
  });

  describe('End-to-End Encryption Pipeline', () => {
    it('should encrypt and decrypt data with single KEK', async () => {
      const plaintext = 'Hello, World!';
      const password = 'testpassword123';

      // Create DEK payload
      const payload = await engine.createDEKPayload(plaintext, [
        {
          factorSecret: password,
          factorType: KEKFactorType.PASSWORD,
          factorId: 'user123',
        }
      ]);

      // Decrypt the payload
      const decrypted = await engine.decryptDEKPayload(payload, password);

      expect(decrypted).toBe(plaintext);
    });

    it('should encrypt and decrypt data with multiple KEKs', async () => {
      const plaintext = 'Secret message';
      const password1 = 'password123';
      const recoveryCode = 'RECOVERY-ABC-123';

      // Create DEK payload with multiple factors
      const payload = await engine.createDEKPayload(plaintext, [
        {
          factorSecret: password1,
          factorType: KEKFactorType.PASSWORD,
          factorId: 'user123',
        },
        {
          factorSecret: recoveryCode,
          factorType: KEKFactorType.RECOVERY_CODE,
          factorId: 'recovery-456',
        }
      ]);

      expect(payload.keks).toHaveLength(2);

      // Should be able to decrypt with either factor
      const decrypted1 = await engine.decryptDEKPayload(payload, password1);
      expect(decrypted1).toBe(plaintext);

      const decrypted2 = await engine.decryptDEKPayload(payload, recoveryCode);
      expect(decrypted2).toBe(plaintext);
    });

    it('should fail decryption with wrong password', async () => {
      const plaintext = 'Secret data';
      const correctPassword = 'correct123';
      const wrongPassword = 'wrong123';

      const payload = await engine.createDEKPayload(plaintext, [
        {
          factorSecret: correctPassword,
          factorType: KEKFactorType.PASSWORD,
          factorId: 'user123',
        }
      ]);

      // Should fail with wrong password
      await expect(engine.decryptDEKPayload(payload, wrongPassword)).rejects.toThrow();
    });

    it('should handle different factor types', async () => {
      const plaintext = 'Multi-factor data';
      const password = 'password123';
      const recoveryCode = 'RECOVERY-XYZ-789';
      const passkeyData = 'passkey-signature';

      const payload = await engine.createDEKPayload(plaintext, [
        {
          factorSecret: password,
          factorType: KEKFactorType.PASSWORD,
          factorId: 'user123',
        },
        {
          factorSecret: recoveryCode,
          factorType: KEKFactorType.RECOVERY_CODE,
          factorId: 'recovery-456',
        },
        {
          factorSecret: passkeyData,
          factorType: KEKFactorType.PASSKEY,
          factorId: 'passkey-789',
        }
      ]);

      expect(payload.keks).toHaveLength(3);

      // Test decryption with each factor
      const decrypted1 = await engine.decryptDEKPayload(payload, password);
      expect(decrypted1).toBe(plaintext);

      const decrypted2 = await engine.decryptDEKPayload(payload, recoveryCode);
      expect(decrypted2).toBe(plaintext);

      const decrypted3 = await engine.decryptDEKPayload(payload, passkeyData);
      expect(decrypted3).toBe(plaintext);
    });
  });

  describe('Serialization Pipeline', () => {
    it('should serialize and deserialize DEK payload', async () => {
      const plaintext = 'Data to serialize';
      const password = 'serializepassword';

      // Create and serialize payload
      const payload = await engine.createDEKPayload(plaintext, [
        {
          factorSecret: password,
          factorType: KEKFactorType.PASSWORD,
          factorId: 'user123',
        }
      ]);

      const serialized = await engine.serializeDEKPayload(payload, password);
      expect(serialized).toBe('serialized-payload');

      // Deserialize and decrypt
      const deserialized = await engine.deserializeDEKPayload(serialized, password);
      const decrypted = await engine.decryptDEKPayload(deserialized, password);

      expect(decrypted).toBe(plaintext);
    });

    it('should handle serialization with multiple factors', async () => {
      const plaintext = 'Multi-factor serialized data';
      const password = 'mainpassword';
      const recovery = 'recoverycode';

      const payload = await engine.createDEKPayload(plaintext, [
        {
          factorSecret: password,
          factorType: KEKFactorType.PASSWORD,
          factorId: 'user123',
        },
        {
          factorSecret: recovery,
          factorType: KEKFactorType.RECOVERY_CODE,
          factorId: 'recovery-456',
        }
      ]);

      const serialized = await engine.serializeDEKPayload(payload, password);
      const deserialized = await engine.deserializeDEKPayload(serialized, password);

      // Should be able to decrypt with either factor
      const decrypted1 = await engine.decryptDEKPayload(deserialized, password);
      expect(decrypted1).toBe(plaintext);

      const decrypted2 = await engine.decryptDEKPayload(deserialized, recovery);
      expect(decrypted2).toBe(plaintext);
    });
  });

  describe('DEK Management Pipeline', () => {
    it('should generate and use DEK for encryption/decryption', async () => {
      const plaintext = 'DEK test data';
      const dek = engine.generateDEK();

      expect(dek.key).toBeInstanceOf(Uint8Array);
      expect(dek.key.length).toBe(32);

      // Encrypt with DEK
      const { ciphertext, nonce } = await engine.encryptWithDEK(dek, plaintext);

      // Decrypt with same DEK
      const decrypted = await engine.decryptWithDEK(dek, ciphertext, nonce);

      expect(decrypted).toBe(plaintext);
    });

    it('should wrap and unwrap DEK with KEK', async () => {
      const dek = engine.generateDEK();
      const password = 'wraptest123';
      const salt = new Uint8Array(32).fill(1);

      // Derive KEK
      const { kek } = await engine.deriveKEK(password, KEKFactorType.PASSWORD);

      // Wrap DEK
      const kekOptions = {
        factorType: KEKFactorType.PASSWORD,
        factorId: 'test-user',
        kdfAlgorithm: 'argon2id',
        kdfParams: { time: 3 },
      };
      const wrappedKEK = await engine.wrapDEK(dek, kek, salt, kekOptions);

      // Unwrap DEK
      const unwrappedDEK = await engine.unwrapDEK(wrappedKEK, password);

      expect(unwrappedDEK.key).toEqual(dek.key);
    });
  });

  describe('Error Handling in Pipelines', () => {
    it('should handle AEAD provider not found', async () => {
      mockAeadManager.createProvider.mockReturnValueOnce(undefined); // For DEK encryption

      const dek = engine.generateDEK();
      const plaintext = 'test';

      await expect(engine.encryptWithDEK(dek, plaintext)).rejects.toThrow('Unsupported AEAD algorithm');
    });

    it('should handle KDF algorithm not found', async () => {
      mockKdfManager.deriveKey.mockRejectedValueOnce(new Error('Unsupported KDF'));

      const password = 'test';
      const factorType = KEKFactorType.PASSWORD;

      await expect(engine.deriveKEK(password, factorType)).rejects.toThrow('Unsupported KDF');
    });

    it('should handle serialization errors', async () => {
      mockSerializer.serializeDEKPayload.mockRejectedValueOnce(new Error('Serialization failed'));

      const payload = {
        version: 2,
        encryptedData: new Uint8Array(0),
        nonce: new Uint8Array(24),
        keks: [],
        createdAt: Date.now(),
      };

      await expect(engine.serializeDEKPayload(payload, 'password')).rejects.toThrow('Serialization failed');
    });
  });

  describe('Performance and Scale', () => {
    it('should handle large data encryption', async () => {
      const largeData = 'x'.repeat(10000); // 10KB of data
      const password = 'large-data-test';

      const payload = await engine.createDEKPayload(largeData, [
        {
          factorSecret: password,
          factorType: KEKFactorType.PASSWORD,
          factorId: 'user123',
        }
      ]);

      const decrypted = await engine.decryptDEKPayload(payload, password);
      expect(decrypted).toBe(largeData);
    });

    it('should handle many KEKs', async () => {
      const plaintext = 'Many KEKs test';
      const kekFactors = Array.from({ length: 10 }, (_, i) => ({
        factorSecret: `password${i}`,
        factorType: KEKFactorType.PASSWORD,
        factorId: `user${i}`,
      }));

      // Mock multiple KDF derivations
      mockKdfManager.deriveKey.mockResolvedValue(new Uint8Array(32).fill(1));

      const payload = await engine.createDEKPayload(plaintext, kekFactors);
      expect(payload.keks).toHaveLength(10);

      // Should be able to decrypt with any of the passwords
      const decrypted = await engine.decryptDEKPayload(payload, 'password5');
      expect(decrypted).toBe(plaintext);
    });
  });

  describe('Cross-Component Integration', () => {
    it('should integrate all components in createDEKPayload flow', async () => {
      const plaintext = 'Integration test';
      const password = 'integration123';

      const payload = await engine.createDEKPayload(plaintext, [
        {
          factorSecret: password,
          factorType: KEKFactorType.PASSWORD,
          factorId: 'user123',
        }
      ]);

      // Verify all components were called
      expect(mockKdfManager.deriveKey).toHaveBeenCalled();
      expect(mockAeadManager.createProvider).toHaveBeenCalled();

      // Verify payload structure
      expect(payload.version).toBe(2);
      expect(payload.encryptedData).toBeInstanceOf(Uint8Array);
      expect(payload.nonce).toBeInstanceOf(Uint8Array);
      expect(payload.keks).toHaveLength(1);
      expect(payload.createdAt).toBeGreaterThan(0);
    });

    it('should handle factor-specific options', async () => {
      const plaintext = 'Custom options test';
      const password = 'custom123';

      const payload = await engine.createDEKPayload(plaintext, [
        {
          factorSecret: password,
          factorType: KEKFactorType.PASSWORD,
          factorId: 'user123',
          options: {
            kdfParams: { time: 5, memory: 131072 },
          },
        }
      ]);

      expect(payload.keks).toHaveLength(1);
      const decrypted = await engine.decryptDEKPayload(payload, password);
      expect(decrypted).toBe(plaintext);
    });
  });
});