import { jest } from '@jest/globals';
import { VaultClient } from './vault-client';
import { CryptoEngine, KEKFactorType } from './core/crypto';
import { OpaqueClient } from './core/opaque';

// Mock dependencies
jest.mock('./core/crypto');
jest.mock('./core/opaque');

// Mock fetch globally
const mockFetch = jest.fn() as jest.MockedFunction<typeof fetch>;
global.fetch = mockFetch;

describe('VaultClient', () => {
  let client: VaultClient;
  let mockCryptoEngine: jest.Mocked<CryptoEngine>;
  let mockOpaqueClient: jest.Mocked<typeof OpaqueClient>;

  beforeEach(() => {
    jest.clearAllMocks();

    // Setup mocks
    mockCryptoEngine = new CryptoEngine() as jest.Mocked<CryptoEngine>;
    mockOpaqueClient = OpaqueClient as jest.Mocked<typeof OpaqueClient>;

    (CryptoEngine as jest.Mock).mockImplementation(() => mockCryptoEngine);

    client = new VaultClient({
      mode: 'client',
      serverUrl: 'http://localhost:3000'
    });
  });

  describe('constructor', () => {
    it('should initialize with serverUrl', () => {
      const testClient = new VaultClient({
        mode: 'client',
        serverUrl: 'http://test.com'
      });
      expect((testClient as any).serverUrl).toBe('http://test.com');
    });

    it('should initialize without serverUrl', () => {
      const testClient = new VaultClient({
        mode: 'client'
      });
      expect((testClient as any).serverUrl).toBeUndefined();
    });
  });

  describe('register', () => {
    const mockRegistrationRequest = 'mock-registration-request';
    const mockRegistrationResponse = 'mock-registration-response';
    const mockRegistrationRecord = 'mock-registration-record';

    beforeEach(() => {
      mockOpaqueClient.startRegistration.mockResolvedValue({
        clientRegistrationState: 'mock-state',
        registrationRequest: mockRegistrationRequest
      });

      mockOpaqueClient.finishRegistration.mockResolvedValue({
        registrationRecord: mockRegistrationRecord,
        exportKey: 'mock-export-key',
        serverStaticPublicKey: 'mock-server-public-key'
      });

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          registrationResponse: mockRegistrationResponse
        })
      } as Response);

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ username: 'testuser' })
      } as Response);
    });

    it('should complete registration successfully', async () => {
      const result = await client.register({
        username: 'testuser',
        password: 'testpass'
      });

      expect(result.username).toBe('testuser');
      expect(mockOpaqueClient.startRegistration).toHaveBeenCalledWith('testpass');
      expect(mockOpaqueClient.finishRegistration).toHaveBeenCalledWith(
        'testpass',
        mockRegistrationResponse,
        'mock-state'
      );
      expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    it('should throw error when serverUrl not configured', async () => {
      const clientWithoutUrl = new VaultClient({ mode: 'client' });

      await expect(clientWithoutUrl.register({
        username: 'test',
        password: 'pass'
      })).rejects.toThrow('Server URL not configured');
    });

    it('should handle server errors during startRegistration', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        text: () => Promise.resolve('Server error')
      } as Response);

      await expect(client.register({
        username: 'test',
        password: 'pass'
      })).rejects.toThrow();
    });
  });

  describe('login', () => {
    const mockStartLoginRequest = 'mock-start-login';
    const mockLoginResponse = 'mock-login-response';
    const mockFinishLoginRequest = 'mock-finish-login';
    const mockSessionToken = 'mock-session-token';

    beforeEach(() => {
      mockOpaqueClient.startLogin.mockResolvedValue({
        clientLoginState: 'mock-login-state',
        startLoginRequest: mockStartLoginRequest
      });

      mockOpaqueClient.finishLogin.mockResolvedValue({
        finishLoginRequest: mockFinishLoginRequest,
        sessionKey: 'mock-session-key',
        exportKey: 'mock-export-key',
        serverStaticPublicKey: 'mock-server-public-key'
      });

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          loginResponse: mockLoginResponse,
          sessionId: 'session-123'
        })
      } as Response);

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          sessionToken: mockSessionToken,
          user: { username: 'testuser' }
        })
      } as Response);
    });

    it('should complete login successfully', async () => {
      const result = await client.login({
        username: 'testuser',
        password: 'testpass'
      });

      expect(result.sessionToken).toBe(mockSessionToken);
      expect(result.user.username).toBe('testuser');
      expect(mockOpaqueClient.startLogin).toHaveBeenCalledWith('testpass');
      expect(mockOpaqueClient.finishLogin).toHaveBeenCalledWith(
        'mock-login-state',
        mockLoginResponse,
        'testpass'
      );
    });

    it('should throw error for invalid username/password', async () => {
      mockOpaqueClient.finishLogin.mockResolvedValue({
        finishLoginRequest: null as any,
        sessionKey: 'mock-session-key',
        exportKey: 'mock-export-key',
        serverStaticPublicKey: 'mock-server-public-key'
      });

      mockFetch.mockResolvedValueOnce({
        ok: false,
        text: () => Promise.resolve('Invalid username or password')
      } as Response);

      await expect(client.login({
        username: 'test',
        password: 'wrong'
      })).rejects.toThrow('Invalid username or password');
    });

    it('should handle server errors during startLogin', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        text: () => Promise.resolve('Invalid credentials')
      } as Response);

      await expect(client.login({
        username: 'test',
        password: 'pass'
      })).rejects.toThrow();
    });
  });

  describe('store', () => {
    const mockPayload = 'mock-serialized-payload';

    beforeEach(() => {
      mockCryptoEngine.createDEKPayload.mockResolvedValue({
        version: 2,
        encryptedData: new Uint8Array([1, 2, 3]),
        nonce: new Uint8Array(24),
        keks: [],
        createdAt: Date.now()
      });

      mockCryptoEngine.serializeDEKPayload.mockResolvedValue(mockPayload as any);

      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ success: true })
      } as Response);
    });

    it('should store data successfully', async () => {
      await client.store('test-key', 'test-data', 'password');

      expect(mockCryptoEngine.createDEKPayload).toHaveBeenCalledWith('test-data', [
        {
          factorSecret: 'password',
          factorType: KEKFactorType.PASSWORD,
          factorId: 'user-password',
          options: {
            kdfAlgorithm: 'scrypt',
            kdfParams: { log_n: 16, r: 8, p: 1 }
          }
        }
      ]);
      expect(mockCryptoEngine.serializeDEKPayload).toHaveBeenCalled();
      expect(mockFetch).toHaveBeenCalledWith('http://localhost:3000/store', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          key: 'test-key',
          serializedPayload: mockPayload
        })
      });
    });

    it('should handle server errors', async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        text: () => Promise.resolve('Storage failed')
      } as Response);

      await expect(client.store('key', 'data', 'pass')).rejects.toThrow();
    });
  });

  describe('get', () => {
    const mockSerializedPayload = 'ncryptsec1mockdata' as any;
    const mockPayload = {
      version: 2,
      encryptedData: new Uint8Array([1, 2, 3]),
      nonce: new Uint8Array(24),
      keks: [],
      createdAt: Date.now()
    };

    beforeEach(() => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ data: mockSerializedPayload })
      } as Response);

      mockCryptoEngine.deserializeDEKPayload.mockResolvedValue(mockPayload);
      mockCryptoEngine.decryptDEKPayload.mockResolvedValue('decrypted-data');
    });

    it('should retrieve and decrypt data successfully', async () => {
      const result = await client.get('test-key', 'password');

      expect(result).toBe('decrypted-data');
      expect(mockCryptoEngine.deserializeDEKPayload).toHaveBeenCalledWith(
        mockSerializedPayload,
        'password'
      );
      expect(mockCryptoEngine.decryptDEKPayload).toHaveBeenCalledWith(
        mockPayload,
        'password'
      );
    });

    it('should return null when data not found', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ data: null })
      } as Response);

      const result = await client.get('nonexistent-key', 'password');

      expect(result).toBeNull();
      expect(mockCryptoEngine.deserializeDEKPayload).not.toHaveBeenCalled();
    });

    it('should handle server errors', async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        text: () => Promise.resolve('Retrieval failed')
      } as Response);

      await expect(client.get('key', 'pass')).rejects.toThrow();
    });
  });

  describe('list', () => {
    const mockItems = [
      { id: '1', content: 'item1', createdAt: Date.now() },
      { id: '2', content: 'item2', createdAt: Date.now() }
    ];

    beforeEach(() => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ items: mockItems })
      } as Response);
    });

    it('should list items successfully', async () => {
      const result = await client.list();

      expect(result.items).toEqual(mockItems);
      expect(mockFetch).toHaveBeenCalledWith('http://localhost:3000/list', {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json'
        }
      });
    });

    it('should handle server errors', async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        text: () => Promise.resolve('List failed')
      } as Response);

      await expect(client.list()).rejects.toThrow();
    });
  });

  describe('delete', () => {
    beforeEach(() => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ success: true })
      } as Response);
    });

    it('should delete item successfully', async () => {
      await client.delete('test-key');

      expect(mockFetch).toHaveBeenCalledWith('http://localhost:3000/delete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ key: 'test-key' })
      });
    });

    it('should handle server errors', async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        text: () => Promise.resolve('Delete failed')
      } as Response);

      await expect(client.delete('key')).rejects.toThrow();
    });
  });

  describe('private fetch method', () => {
    it('should set correct headers', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({})
      } as Response);

      await (client as any).fetch('/test');

      expect(mockFetch).toHaveBeenCalledWith('http://localhost:3000/test', {
        headers: {
          'Content-Type': 'application/json'
        }
      });
    });

    it('should merge custom headers', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({})
      } as Response);

      await (client as any).fetch('/test', {
        headers: { 'Authorization': 'Bearer token' }
      });

      expect(mockFetch).toHaveBeenCalledWith('http://localhost:3000/test', {
        headers: {
          'Authorization': 'Bearer token'
        }
      });
    });
  });

  describe('integration tests', () => {
    describe('complete registration and login flow', () => {
      it('should allow registration then login', async () => {
        // Setup registration mocks
        mockOpaqueClient.startRegistration.mockResolvedValue({
          clientRegistrationState: 'reg-state',
          registrationRequest: 'reg-req'
        });
        mockOpaqueClient.finishRegistration.mockResolvedValue({
          registrationRecord: 'reg-record',
          exportKey: 'mock-export-key',
          serverStaticPublicKey: 'mock-server-public-key'
        });

        mockFetch
          .mockResolvedValueOnce({
            ok: true,
            json: () => Promise.resolve({ registrationResponse: 'reg-resp' })
          } as Response)
          .mockResolvedValueOnce({
            ok: true,
            json: () => Promise.resolve({ username: 'testuser' })
          } as Response);

        // Register
        const regResult = await client.register({
          username: 'testuser',
          password: 'testpass'
        });
        expect(regResult.username).toBe('testuser');

        // Setup login mocks
        mockOpaqueClient.startLogin.mockResolvedValue({
          clientLoginState: 'login-state',
          startLoginRequest: 'login-req'
        });
        mockOpaqueClient.finishLogin.mockResolvedValue({
          finishLoginRequest: 'finish-login-req',
          sessionKey: 'mock-session-key',
          exportKey: 'mock-export-key',
          serverStaticPublicKey: 'mock-server-public-key'
        });

        mockFetch
          .mockResolvedValueOnce({
            ok: true,
            json: () => Promise.resolve({
              loginResponse: 'login-resp',
              sessionId: 'session-123'
            })
          } as Response)
          .mockResolvedValueOnce({
            ok: true,
            json: () => Promise.resolve({
              sessionToken: 'session-token',
              user: { username: 'testuser' }
            })
          } as Response);

        // Login
        const loginResult = await client.login({
          username: 'testuser',
          password: 'testpass'
        });
        expect(loginResult.sessionToken).toBe('session-token');
      });
    });

    describe('store and retrieve flow', () => {
      it('should store data and retrieve it back', async () => {
        const testData = 'secret message';
        const testPassword = 'userpassword';
        const mockSerialized = 'ncryptsec1serialized' as any;

        // Setup store mocks
        mockCryptoEngine.createDEKPayload.mockResolvedValue({
          version: 2,
          encryptedData: new Uint8Array([1, 2, 3]),
          nonce: new Uint8Array(24),
          keks: [],
          createdAt: Date.now()
        });
        mockCryptoEngine.serializeDEKPayload.mockResolvedValue(mockSerialized);

        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ success: true })
        } as Response);

        // Store data
        await client.store('test-key', testData, testPassword);

        // Setup retrieve mocks
        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ data: mockSerialized })
        } as Response);

        mockCryptoEngine.deserializeDEKPayload.mockResolvedValue({
          version: 2,
          encryptedData: new Uint8Array([1, 2, 3]),
          nonce: new Uint8Array(24),
          keks: [],
          createdAt: Date.now()
        });
        mockCryptoEngine.decryptDEKPayload.mockResolvedValue(testData);

        // Retrieve data
        const retrieved = await client.get('test-key', testPassword);
        expect(retrieved).toBe(testData);
      });
    });
  });

  describe('edge cases', () => {
    it('should handle network timeouts', async () => {
      mockFetch.mockRejectedValue(new Error('Network timeout'));

      await expect(client.register({
        username: 'test',
        password: 'pass'
      })).rejects.toThrow('Network timeout');
    });

    it('should handle malformed JSON responses', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.reject(new Error('Invalid JSON'))
      } as Response);

      await expect(client.register({
        username: 'test',
        password: 'pass'
      })).rejects.toThrow();
    });

    it('should handle empty password', async () => {
      mockOpaqueClient.startRegistration.mockResolvedValue({
        clientRegistrationState: 'state',
        registrationRequest: 'request'
      });

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ registrationResponse: 'resp' })
      } as Response);

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ username: 'test' })
      } as Response);

      await expect(client.register({
        username: 'test',
        password: ''
      })).resolves.toBeDefined(); // Should not throw on empty password
    });

    it('should handle special characters in data', async () => {
      const specialData = 'data with émojis 🎉 and spëcial chars';

      mockCryptoEngine.createDEKPayload.mockResolvedValue({
        version: 2,
        encryptedData: new Uint8Array([1, 2, 3]),
        nonce: new Uint8Array(24),
        keks: [],
        createdAt: Date.now()
      });
      mockCryptoEngine.serializeDEKPayload.mockResolvedValue('serialized' as any);

      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ success: true })
      } as Response);

      await expect(client.store('key', specialData, 'pass')).resolves.toBeUndefined();
    });

    it('should handle concurrent operations', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ items: [] })
      } as Response);

      // Run multiple operations concurrently
      const promises = [
        client.list(),
        client.list(),
        client.list()
      ];

      const results = await Promise.all(promises);
      expect(results).toHaveLength(3);
      results.forEach(result => {
        expect(result.items).toEqual([]);
      });
    });
  });
});