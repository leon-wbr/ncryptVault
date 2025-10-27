import { jest } from '@jest/globals';
import { CryptoEngine } from './engine';
import { AEADManager } from './aead';
import { KDFManager } from './kdf';
import { PayloadSerializer } from './serializer';
import { CryptoError, CryptoErrorCode, KEKFactorType } from './types';

// Mock the managers and serializer
jest.mock('./aead');
jest.mock('./kdf');
jest.mock('./serializer');

describe('CryptoEngine', () => {
  let mockAeadManager: jest.Mocked<AEADManager>;
  let mockKdfManager: jest.Mocked<KDFManager>;
  let mockSerializer: jest.Mocked<PayloadSerializer>;
  let engine: CryptoEngine;

  beforeEach(() => {
    // Clear all mocks
    jest.clearAllMocks();

    // Create mocks
    mockAeadManager = new AEADManager() as jest.Mocked<AEADManager>;
    mockKdfManager = new KDFManager() as jest.Mocked<KDFManager>;
    mockSerializer = new PayloadSerializer() as jest.Mocked<PayloadSerializer>;

    // Setup default mock implementations
    mockAeadManager.getSupportedAlgorithms.mockReturnValue(['xchacha20-poly1305']);
    mockKdfManager.getSupportedAlgorithms.mockReturnValue(['argon2id', 'scrypt', 'hkdf']);

    // Create engine with mocked dependencies
    engine = new CryptoEngine(mockKdfManager, mockAeadManager, mockSerializer);
  });

  describe('generateItemId', () => {
    it('should generate a valid UUID', () => {
      const id = engine.generateItemId();
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
    });
  });

  describe('generateRandomBytes', () => {
    it('should generate random bytes of specified length', () => {
      const length = 32;
      const bytes = engine.generateRandomBytes(length);
      expect(bytes).toBeInstanceOf(Uint8Array);
      expect(bytes.length).toBe(length);
    });

    it('should generate different values on subsequent calls', () => {
      const bytes1 = engine.generateRandomBytes(16);
      const bytes2 = engine.generateRandomBytes(16);
      expect(bytes1).not.toEqual(bytes2);
    });
  });

  describe('getSupportedKDFAlgorithms', () => {
    it('should return supported KDF algorithms from manager', () => {
      const algorithms = engine.getSupportedKDFAlgorithms();
      expect(algorithms).toEqual(['argon2id', 'scrypt', 'hkdf']);
      expect(mockKdfManager.getSupportedAlgorithms).toHaveBeenCalled();
    });
  });

  describe('getSupportedAEADAlgorithms', () => {
    it('should return supported AEAD algorithms from manager', () => {
      const algorithms = engine.getSupportedAEADAlgorithms();
      expect(algorithms).toEqual(['xchacha20-poly1305']);
      expect(mockAeadManager.getSupportedAlgorithms).toHaveBeenCalled();
    });
  });

  describe('generateDEK', () => {
    it('should generate a DEK with 32-byte key', () => {
      const dek = engine.generateDEK();
      expect(dek).toHaveProperty('key');
      expect(dek.key).toBeInstanceOf(Uint8Array);
      expect(dek.key.length).toBe(32);
    });
  });

  describe('encryptWithDEK', () => {
    let mockProvider: any;

    beforeEach(() => {
      mockProvider = {
        nonceLength: 24,
        encrypt: jest.fn(),
      };
      mockAeadManager.createProvider.mockReturnValue(mockProvider);
    });

    it('should encrypt plaintext with DEK successfully', async () => {
      const plaintext = 'test message';
      const dek = { key: new Uint8Array(32).fill(1) };
      const nonce = new Uint8Array(24).fill(2);
      const ciphertext = new Uint8Array([3, 4, 5]);

      // Mock random bytes generation
      jest.spyOn(engine as any, 'generateRandomBytes')
        .mockReturnValueOnce(nonce); // nonce

      mockProvider.encrypt.mockResolvedValue(ciphertext);

      const result = await engine.encryptWithDEK(dek, plaintext);

      expect(result.ciphertext).toBe(ciphertext);
      expect(result.nonce).toBe(nonce);
      expect(mockProvider.encrypt).toHaveBeenCalledWith(
        expect.any(Uint8Array), // encoded plaintext
        dek.key,
        nonce
      );
    });

    it('should throw error for unsupported AEAD algorithm', async () => {
      mockAeadManager.createProvider.mockReturnValue(undefined);

      const dek = { key: new Uint8Array(32) };
      await expect(engine.encryptWithDEK(dek, 'test')).rejects.toThrow(
        new CryptoError('Unsupported AEAD algorithm: xchacha20-poly1305', CryptoErrorCode.UNSUPPORTED_ALGORITHM)
      );
    });
  });

  describe('decryptWithDEK', () => {
    let mockProvider: any;

    beforeEach(() => {
      mockProvider = {
        nonceLength: 24,
        decrypt: jest.fn(),
      };
      mockAeadManager.createProvider.mockReturnValue(mockProvider);
    });

    it('should decrypt ciphertext with DEK successfully', async () => {
      const ciphertext = new Uint8Array([1, 2, 3]);
      const nonce = new Uint8Array(24).fill(4);
      const dek = { key: new Uint8Array(32).fill(5) };
      const plaintextBytes = new Uint8Array([72, 101, 108, 108, 111]); // "Hello"

      mockProvider.decrypt.mockResolvedValue(plaintextBytes);

      const result = await engine.decryptWithDEK(dek, ciphertext, nonce);

      expect(result).toBe('Hello');
      expect(mockProvider.decrypt).toHaveBeenCalledWith(ciphertext, dek.key, nonce);
    });

    it('should throw error for unsupported AEAD algorithm', async () => {
      mockAeadManager.createProvider.mockReturnValue(undefined);

      const dek = { key: new Uint8Array(32) };
      await expect(engine.decryptWithDEK(dek, new Uint8Array(0), new Uint8Array(24))).rejects.toThrow(
        new CryptoError('Unsupported AEAD algorithm: xchacha20-poly1305', CryptoErrorCode.UNSUPPORTED_ALGORITHM)
      );
    });
  });

  describe('deriveKEK', () => {
    beforeEach(() => {
      mockKdfManager.deriveKey.mockResolvedValue(new Uint8Array(32).fill(1));
    });

    it('should derive KEK for password factor', async () => {
      const factorSecret = 'testpassword';
      const factorType = KEKFactorType.PASSWORD;
      const salt = new Uint8Array(32).fill(2);

      jest.spyOn(engine as any, 'generateRandomBytes').mockReturnValue(salt);

      const result = await engine.deriveKEK(factorSecret, factorType);

      expect(result.kek).toBeInstanceOf(Uint8Array);
      expect(result.kek.length).toBe(32);
      expect(result.salt).toBe(salt);
      expect(result.kdfParams).toHaveProperty('algorithm', 'argon2id');
      expect(mockKdfManager.deriveKey).toHaveBeenCalledWith(
        'argon2id',
        expect.any(Uint8Array), // normalized password
        salt,
        expect.any(Object)
      );
    });

    it('should use custom KDF options when provided', async () => {
      const factorSecret = 'testpassword';
      const factorType = KEKFactorType.PASSWORD;
      const customOptions = { kdfParams: { time: 5 } };
      const salt = new Uint8Array(32).fill(3);

      jest.spyOn(engine as any, 'generateRandomBytes').mockReturnValue(salt);

      await engine.deriveKEK(factorSecret, factorType, customOptions);

      expect(mockKdfManager.deriveKey).toHaveBeenCalledWith(
        'argon2id',
        expect.any(Uint8Array),
        salt,
        expect.objectContaining({ time: 5 })
      );
    });
  });

  describe('wrapDEK', () => {
    let mockProvider: any;

    beforeEach(() => {
      mockProvider = {
        nonceLength: 24,
        encrypt: jest.fn(),
      };
      mockAeadManager.createProvider.mockReturnValue(mockProvider);

      jest.spyOn(engine as any, 'generateRandomBytes')
        .mockReturnValueOnce(new Uint8Array(24).fill(1)); // nonce
      jest.spyOn(engine as any, 'generateItemId').mockReturnValue('test-id');
    });

    it('should wrap DEK with KEK successfully', async () => {
      const dek = { key: new Uint8Array(32).fill(1) };
      const kek = new Uint8Array(32).fill(2);
      const salt = new Uint8Array(32).fill(3);
      const kekOptions = {
        factorType: KEKFactorType.PASSWORD,
        factorId: 'user123',
        kdfAlgorithm: 'argon2id',
        kdfParams: { time: 3 },
      };

      const encryptedDEK = new Uint8Array([4, 5, 6]);
      mockProvider.encrypt.mockResolvedValue(encryptedDEK);

      const result = await engine.wrapDEK(dek, kek, salt, kekOptions);

      expect(result.id).toBe('test-id');
      expect(result.factorType).toBe(KEKFactorType.PASSWORD);
      expect(result.factorId).toBe('user123');
      expect(result.encryptedDEK.length).toBe(24 + 3); // nonce + ciphertext
      expect(result.kdfAlgorithm).toBe('argon2id');
      expect(result.kdfParams).toEqual({ time: 3 });
      expect(result.salt).toBe(salt);
      expect(result.createdAt).toBeGreaterThan(0);
    });
  });

  describe('unwrapDEK', () => {
    let mockProvider: any;

    beforeEach(() => {
      mockProvider = {
        nonceLength: 24,
        decrypt: jest.fn(),
      };
      mockAeadManager.createProvider.mockReturnValue(mockProvider);
      mockKdfManager.deriveKey.mockResolvedValue(new Uint8Array(32).fill(1));
    });

    it('should unwrap DEK with correct password', async () => {
      const kek: any = {
        kdfAlgorithm: 'argon2id',
        kdfParams: { time: 3 },
        salt: new Uint8Array(32).fill(1),
        encryptedDEK: new Uint8Array(24 + 32).fill(2), // nonce + ciphertext
      };
      const factorSecret = 'correctpassword';
      const decryptedKey = new Uint8Array(32).fill(3);

      mockProvider.decrypt.mockResolvedValue(decryptedKey);

      const result = await engine.unwrapDEK(kek, factorSecret);

      expect(result.key).toBe(decryptedKey);
      expect(mockKdfManager.deriveKey).toHaveBeenCalledWith(
        'argon2id',
        expect.any(Uint8Array), // normalized password
        kek.salt,
        kek.kdfParams
      );
    });

    it('should throw error for incorrect password', async () => {
      const kek: any = {
        kdfAlgorithm: 'argon2id',
        kdfParams: { time: 3 },
        salt: new Uint8Array(32).fill(1),
        encryptedDEK: new Uint8Array(24 + 32).fill(2),
      };

      mockProvider.decrypt.mockRejectedValue(new Error('Decryption failed'));

      await expect(engine.unwrapDEK(kek, 'wrongpassword')).rejects.toThrow();
    });
  });

  describe('createDEKPayload', () => {
    beforeEach(() => {
      jest.spyOn(engine as any, 'generateDEK').mockReturnValue({ key: new Uint8Array(32).fill(1) });
      jest.spyOn(engine as any, 'encryptWithDEK').mockResolvedValue({
        ciphertext: new Uint8Array([2, 3, 4]),
        nonce: new Uint8Array(24).fill(5),
      });
      jest.spyOn(engine as any, 'deriveKEK').mockResolvedValue({
        kek: new Uint8Array(32).fill(6),
        salt: new Uint8Array(32).fill(7),
        kdfParams: { algorithm: 'argon2id', time: 3 },
      });
      jest.spyOn(engine as any, 'wrapDEK').mockResolvedValue({
        id: 'kek-id',
        factorType: KEKFactorType.PASSWORD,
        factorId: 'user123',
        encryptedDEK: new Uint8Array(56).fill(8),
        kdfAlgorithm: 'argon2id',
        kdfParams: { time: 3 },
        salt: new Uint8Array(32).fill(7),
        createdAt: Date.now(),
      });
    });

    it('should create DEK payload with multiple KEKs', async () => {
      const plaintext = 'secret data';
      const kekFactors = [
        {
          factorSecret: 'password1',
          factorType: KEKFactorType.PASSWORD,
          factorId: 'user123',
        },
        {
          factorSecret: 'recovery123',
          factorType: KEKFactorType.RECOVERY_CODE,
          factorId: 'recovery-456',
        },
      ];

      const result = await engine.createDEKPayload(plaintext, kekFactors);

      expect(result.version).toBe(2);
      expect(result.encryptedData).toBeInstanceOf(Uint8Array);
      expect(result.nonce).toBeInstanceOf(Uint8Array);
      expect(result.keks).toHaveLength(2);
      expect(result.createdAt).toBeGreaterThan(0);
    });
  });

  describe('decryptDEKPayload', () => {
    let mockPayload: any;

    beforeEach(() => {
      mockPayload = {
        version: 2,
        encryptedData: new Uint8Array([1, 2, 3]),
        nonce: new Uint8Array(24).fill(4),
        keks: [
          {
            factorType: KEKFactorType.PASSWORD,
            factorId: 'user123',
            kdfAlgorithm: 'argon2id',
            kdfParams: { time: 3 },
            salt: new Uint8Array(32).fill(5),
            encryptedDEK: new Uint8Array(56).fill(6),
          },
        ],
        createdAt: Date.now(),
      };

      jest.spyOn(engine as any, 'unwrapDEK').mockResolvedValue({ key: new Uint8Array(32).fill(7) });
      jest.spyOn(engine as any, 'decryptWithDEK').mockResolvedValue('decrypted data');
    });

    it('should decrypt payload with correct factor', async () => {
      const result = await engine.decryptDEKPayload(mockPayload, 'correctpassword');

      expect(result).toBe('decrypted data');
    });

    it('should try multiple KEKs until one works', async () => {
      const mockKek2 = { ...mockPayload.keks[0], factorType: KEKFactorType.RECOVERY_CODE };
      mockPayload.keks.push(mockKek2);

      (engine as any).unwrapDEK
        .mockRejectedValueOnce(new Error('Wrong KEK'))
        .mockResolvedValueOnce({ key: new Uint8Array(32).fill(7) });

      const result = await engine.decryptDEKPayload(mockPayload, 'recoverysecret');

      expect(result).toBe('decrypted data');
      expect((engine as any).unwrapDEK).toHaveBeenCalledTimes(2);
    });

    it('should throw error when no KEK works', async () => {
      jest.spyOn(engine as any, 'unwrapDEK').mockRejectedValue(new Error('Wrong KEK'));

      await expect(engine.decryptDEKPayload(mockPayload, 'wrongpassword')).rejects.toThrow(
        new CryptoError('Unable to decrypt with any available KEK', CryptoErrorCode.DECRYPTION_FAILED)
      );
    });

    it('should filter KEKs by factor type and id when specified', async () => {
      const result = await engine.decryptDEKPayload(
        mockPayload,
        'password',
        KEKFactorType.PASSWORD,
        'user123'
      );

      expect(result).toBe('decrypted data');
    });
  });

  describe('serializeDEKPayload and deserializeDEKPayload', () => {
    it('should serialize and deserialize DEK payload', async () => {
      const payload = {
        version: 2,
        encryptedData: new Uint8Array([1, 2, 3]),
        nonce: new Uint8Array(24).fill(4),
        keks: [],
        createdAt: Date.now(),
      };
      const password = 'testpassword';
      const serialized = 'ncryptsec1serializeddata';

      mockSerializer.serializeDEKPayload.mockResolvedValue(serialized as any);
      mockSerializer.deserializeDEKPayload.mockResolvedValue(payload);

      const result1 = await engine.serializeDEKPayload(payload, password);
      expect(result1).toBe(serialized);

      const result2 = await engine.deserializeDEKPayload(serialized as any, password);
      expect(result2).toEqual(payload);
    });
  });

  describe('getAeadProvider', () => {
    it('should return AEAD provider for valid algorithm', () => {
      const mockProvider = {
        algorithm: 'xchacha20-poly1305',
        encrypt: jest.fn<(plaintext: Uint8Array, key: Uint8Array, nonce: Uint8Array, associatedData?: Uint8Array) => Promise<Uint8Array>>(),
        decrypt: jest.fn<(ciphertext: Uint8Array, key: Uint8Array, nonce: Uint8Array, associatedData?: Uint8Array) => Promise<Uint8Array>>(),
        keyLength: 32,
        nonceLength: 24,
        tagLength: 16
      };
      mockAeadManager.createProvider.mockReturnValue(mockProvider as any);

      const result = (engine as any).getAeadProvider(32);
      expect(result).toBe(mockProvider);
    });

    it('should throw error for unsupported algorithm', () => {
      mockAeadManager.createProvider.mockReturnValue(undefined);

      expect(() => (engine as any).getAeadProvider(32)).toThrow(
        new CryptoError('Unsupported AEAD algorithm: xchacha20-poly1305', CryptoErrorCode.UNSUPPORTED_ALGORITHM)
      );
    });
  });
});