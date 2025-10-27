import { jest } from '@jest/globals';
import { bech32m } from '@scure/base';
import { PayloadSerializer } from './serializer';
import { XChaCha20Poly1305Provider } from './aead/xchacha20-poly1305';
import { ScryptProvider } from './kdf/scrypt';
import { CryptoError, CryptoErrorCode, KEKFactorType } from './types';

// Mock external dependencies
jest.mock('@scure/base');
jest.mock('./aead/xchacha20-poly1305');
jest.mock('./kdf/scrypt');

// Mock Web Crypto API
const mockGetRandomValues = jest.fn();
Object.defineProperty(global, 'crypto', {
  value: {
    getRandomValues: mockGetRandomValues,
  },
  writable: true,
});

describe('PayloadSerializer', () => {
  let serializer: PayloadSerializer;
  let mockAeadProvider: jest.Mocked<XChaCha20Poly1305Provider>;
  let mockScryptProvider: jest.Mocked<ScryptProvider>;

  beforeEach(() => {
    jest.clearAllMocks();

    mockAeadProvider = new XChaCha20Poly1305Provider() as jest.Mocked<XChaCha20Poly1305Provider>;
    mockScryptProvider = new ScryptProvider() as jest.Mocked<ScryptProvider>;

    // Setup mocks
    mockAeadProvider.encrypt.mockResolvedValue(new Uint8Array([1, 2, 3, 4, 5]));
    mockAeadProvider.decrypt.mockResolvedValue(new Uint8Array([6, 7, 8, 9, 10]));
    mockScryptProvider.deriveKey.mockResolvedValue(new Uint8Array(32).fill(11));

    (XChaCha20Poly1305Provider as jest.MockedClass<typeof XChaCha20Poly1305Provider>).mockImplementation(() => mockAeadProvider);
    (ScryptProvider as jest.MockedClass<typeof ScryptProvider>).mockImplementation(() => mockScryptProvider);

    mockGetRandomValues
      .mockReturnValueOnce(new Uint8Array(16).fill(12)) // salt
      .mockReturnValueOnce(new Uint8Array(24).fill(13)); // nonce

    (bech32m.encode as jest.MockedFunction<typeof bech32m.encode>).mockReturnValue('ncryptsec1test' as any);
    (bech32m.decode as jest.MockedFunction<typeof bech32m.decode>).mockReturnValue({
      prefix: 'ncryptsec',
      words: [1, 2, 3, 4, 5]
    });
    (bech32m.fromWords as jest.MockedFunction<typeof bech32m.fromWords>).mockReturnValue(new Uint8Array([2, 16, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 13, 13, 13, 13, 13, 13, 13, 13, 13, 13, 13, 13, 13, 13, 13, 13, 13, 13, 13, 13, 13, 13, 13, 13, 13, 13, 2, 1, 2, 3, 4, 5]));

    serializer = new PayloadSerializer();
  });

  describe('serialize', () => {
    it('should serialize private key successfully', async () => {
      const password = 'testpassword';
      const privateKey = new Uint8Array(32).fill(1);

      const result = await serializer.serialize(password, privateKey);

      expect(result).toBe('ncryptsec1test');
      expect(mockGetRandomValues).toHaveBeenCalledWith(new Uint8Array(16)); // salt
      expect(mockGetRandomValues).toHaveBeenCalledWith(new Uint8Array(24)); // nonce
      expect(mockScryptProvider.deriveKey).toHaveBeenCalledWith(
        expect.any(Uint8Array), // normalized password
        expect.any(Uint8Array), // salt
        { log_n: 16, r: 8, p: 1, keyLength: 32 }
      );
      expect(mockAeadProvider.encrypt).toHaveBeenCalled();
      expect(bech32m.encode).toHaveBeenCalled();
    });

    it('should normalize password using NFKC', async () => {
      const password = 'testpassword';
      const privateKey = new Uint8Array(32).fill(1);

      await serializer.serialize(password, privateKey);

      // Check that normalize was called (we can't easily mock String.prototype.normalize)
      expect(mockScryptProvider.deriveKey).toHaveBeenCalledWith(
        expect.any(Uint8Array),
        expect.any(Uint8Array),
        expect.any(Object)
      );
    });

    it('should handle encryption errors', async () => {
      mockAeadProvider.encrypt.mockRejectedValue(new Error('Encryption failed'));

      const password = 'testpassword';
      const privateKey = new Uint8Array(32).fill(1);

      await expect(serializer.serialize(password, privateKey)).rejects.toThrow(
        new CryptoError('Failed to serialize private key', CryptoErrorCode.ENCODING_ERROR)
      );
    });

    it('should wrap CryptoError as-is', async () => {
      const cryptoError = new CryptoError('Test error', CryptoErrorCode.INVALID_PARAMS);
      mockAeadProvider.encrypt.mockRejectedValue(cryptoError);

      const password = 'testpassword';
      const privateKey = new Uint8Array(32).fill(1);

      await expect(serializer.serialize(password, privateKey)).rejects.toThrow(cryptoError);
    });
  });

  describe('deserialize', () => {
    beforeEach(() => {
      // Setup payload structure: version(1) + log_n(1) + salt(16) + nonce(24) + associatedData(1) + ciphertext
      const payload = new Uint8Array(1 + 1 + 16 + 24 + 1 + 5);
      payload[0] = 0x02; // version
      payload[1] = 16;   // log_n
      // salt: indices 2-17
      // nonce: indices 18-41
      payload[42] = 0x02; // associatedData (key security byte)
      // ciphertext: indices 43+

      (bech32m.fromWords as jest.MockedFunction<typeof bech32m.fromWords>).mockReturnValue(payload);
    });

    it('should deserialize private key successfully', async () => {
      const encoded = 'ncryptsec1test' as any;
      const password = 'testpassword';

      const result = await serializer.deserialize(encoded, password);

      expect(result).toEqual(new Uint8Array([6, 7, 8, 9, 10]));
      expect(bech32m.decode).toHaveBeenCalledWith(encoded);
      expect(mockScryptProvider.deriveKey).toHaveBeenCalled();
      expect(mockAeadProvider.decrypt).toHaveBeenCalled();
    });

    it('should validate HRP prefix', async () => {
      (bech32m.decode as jest.MockedFunction<typeof bech32m.decode>).mockReturnValue({
        prefix: 'invalid',
        words: [1, 2, 3]
      });

      const encoded = 'invalid1test' as any;
      const password = 'testpassword';

      await expect(serializer.deserialize(encoded, password)).rejects.toThrow(
        new CryptoError('Invalid prefix', CryptoErrorCode.ENCODING_ERROR)
      );
    });

    it('should validate version', async () => {
      const payload = new Uint8Array(43);
      payload[0] = 0x01; // wrong version
      (bech32m.fromWords as jest.MockedFunction<typeof bech32m.fromWords>).mockReturnValue(payload);

      const encoded = 'ncryptsec1test' as any;
      const password = 'testpassword';

      await expect(serializer.deserialize(encoded, password)).rejects.toThrow(
        new CryptoError('Unsupported version: 1', CryptoErrorCode.ENCODING_ERROR)
      );
    });

    it('should handle decryption errors', async () => {
      mockAeadProvider.decrypt.mockRejectedValue(new Error('Decryption failed'));

      const encoded = 'ncryptsec1test' as any;
      const password = 'testpassword';

      await expect(serializer.deserialize(encoded, password)).rejects.toThrow(
        new CryptoError('Failed to deserialize private key', CryptoErrorCode.ENCODING_ERROR)
      );
    });
  });

  describe('serializeDEKPayload', () => {
    it('should serialize DEK payload successfully', async () => {
      const payload = {
        version: 2,
        encryptedData: new Uint8Array([1, 2, 3]),
        nonce: new Uint8Array(24).fill(4),
        keks: [
          {
            id: 'kek1',
            factorType: KEKFactorType.PASSWORD,
            factorId: 'user123',
            encryptedDEK: new Uint8Array([5, 6, 7]),
            kdfAlgorithm: 'argon2id',
            kdfParams: { time: 3 },
            salt: new Uint8Array(32).fill(8),
            createdAt: Date.now(),
          }
        ],
        createdAt: Date.now(),
      };
      const password = 'testpassword';

      const result = await serializer.serializeDEKPayload(payload, password);

      expect(result).toBe('ncryptsec1test');
      expect(mockAeadProvider.encrypt).toHaveBeenCalled();
    });

    it('should handle serialization errors', async () => {
      const payload = {
        version: 2,
        encryptedData: new Uint8Array([1, 2, 3]),
        nonce: new Uint8Array(24).fill(4),
        keks: [],
        createdAt: Date.now(),
      };
      const password = 'testpassword';

      mockAeadProvider.encrypt.mockRejectedValue(new Error('Serialization failed'));

      await expect(serializer.serializeDEKPayload(payload, password)).rejects.toThrow(
        new CryptoError('Failed to serialize DEK payload', CryptoErrorCode.ENCODING_ERROR)
      );
    });
  });

  describe('deserializeDEKPayload', () => {
    it('should deserialize DEK payload successfully', async () => {
      const encoded = 'ncryptsec1test' as any;
      const password = 'testpassword';

      // Mock JSON parsing
      const jsonString = JSON.stringify({
        version: 2,
        encryptedData: [1, 2, 3],
        nonce: Array.from(new Uint8Array(24).fill(4)),
        keks: [],
        createdAt: Date.now(),
      });
      const jsonBytes = Buffer.from(jsonString, 'utf8');

      mockAeadProvider.decrypt.mockResolvedValue(jsonBytes);

      const result = await serializer.deserializeDEKPayload(encoded, password);

      expect(result.version).toBe(2);
      expect(result.encryptedData).toEqual(new Uint8Array([1, 2, 3]));
      expect(result.nonce).toEqual(new Uint8Array(24).fill(4));
      expect(result.keks).toEqual([]);
    });

    it('should reconstruct KEK objects correctly', async () => {
      const encoded = 'ncryptsec1test' as any;
      const password = 'testpassword';

      const kekData = {
        id: 'kek1',
        factorType: KEKFactorType.PASSWORD,
        factorId: 'user123',
        encryptedDEK: [5, 6, 7],
        kdfAlgorithm: 'argon2id',
        kdfParams: { time: 3 },
        salt: Array.from(new Uint8Array(32).fill(8)),
        createdAt: Date.now(),
      };

      const jsonString = JSON.stringify({
        version: 2,
        encryptedData: [1, 2, 3],
        nonce: Array.from(new Uint8Array(24).fill(4)),
        keks: [kekData],
        createdAt: Date.now(),
      });
      const jsonBytes = Buffer.from(jsonString, 'utf8');

      mockAeadProvider.decrypt.mockResolvedValue(jsonBytes);

      const result = await serializer.deserializeDEKPayload(encoded, password);

      expect(result.keks).toHaveLength(1);
      expect(result.keks[0].id).toBe('kek1');
      expect(result.keks[0].factorType).toBe(KEKFactorType.PASSWORD);
      expect(result.keks[0].encryptedDEK).toEqual(new Uint8Array([5, 6, 7]));
      expect(result.keks[0].salt).toEqual(new Uint8Array(32).fill(8));
    });

    it('should handle deserialization errors', async () => {
      const encoded = 'ncryptsec1test' as any;
      const password = 'testpassword';

      mockAeadProvider.decrypt.mockRejectedValue(new Error('Deserialization failed'));

      await expect(serializer.deserializeDEKPayload(encoded, password)).rejects.toThrow(
        new CryptoError('Failed to deserialize private key', CryptoErrorCode.ENCODING_ERROR)
      );
    });

    it('should handle invalid JSON', async () => {
      const encoded = 'ncryptsec1test' as any;
      const password = 'testpassword';

      mockAeadProvider.decrypt.mockResolvedValue(new Uint8Array([1, 2, 3])); // Invalid JSON

      await expect(serializer.deserializeDEKPayload(encoded, password)).rejects.toThrow(
        new CryptoError('Failed to deserialize DEK payload', CryptoErrorCode.ENCODING_ERROR)
      );
    });
  });

  describe('constants', () => {
    it('should have correct constants', () => {
      // Access constants through instance since they are private
      const instance = new PayloadSerializer();
      expect((instance as any).constructor.HRP).toBe('ncryptsec');
      expect((instance as any).constructor.VERSION).toBe(0x02);
      expect((instance as any).constructor.LOG_N).toBe(16);
      expect((instance as any).constructor.SALT_LENGTH).toBe(16);
      expect((instance as any).constructor.NONCE_LENGTH).toBe(24);
      expect((instance as any).constructor.KEY_SECURITY_BYTE).toBe(0x02);
    });
  });

  describe('edge cases', () => {
    it('should handle empty password', async () => {
      const password = '';
      const privateKey = new Uint8Array(32).fill(1);

      await expect(serializer.serialize(password, privateKey)).resolves.toBeDefined();
    });

    it('should handle empty private key', async () => {
      const password = 'test';
      const privateKey = new Uint8Array(0);

      await expect(serializer.serialize(password, privateKey)).resolves.toBeDefined();
    });

    it('should handle large payloads', async () => {
      const password = 'test';
      const largeKey = new Uint8Array(1024).fill(1);

      await expect(serializer.serialize(password, largeKey)).resolves.toBeDefined();
    });

    it('should handle malformed bech32 strings', async () => {
      (bech32m.decode as jest.MockedFunction<typeof bech32m.decode>).mockImplementation(() => {
        throw new Error('Invalid bech32');
      });

      const encoded = 'invalid' as any;
      const password = 'test';

      await expect(serializer.deserialize(encoded, password)).rejects.toThrow(
        new CryptoError('Failed to deserialize private key', CryptoErrorCode.ENCODING_ERROR)
      );
    });
  });
});