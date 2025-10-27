import { jest } from '@jest/globals';
import { VaultServer } from './vault-server';
import { OpaqueServer } from './core/opaque';
import { SessionManager } from './core/sessions';
import { StorageService } from './core/storage';

// Mock dependencies
jest.mock('./core/opaque');
jest.mock('./core/sessions');
jest.mock('./core/storage');

// Mock crypto for session IDs
Object.defineProperty(global, 'crypto', {
  value: {
    randomUUID: jest.fn(() => 'mock-session-id')
  }
});

describe('VaultServer', () => {
  let server: VaultServer;
  let mockOpaqueServer: jest.Mocked<typeof OpaqueServer>;
  let mockSessionManager: jest.Mocked<SessionManager>;
  let mockStorageService: jest.Mocked<typeof StorageService>;

  beforeEach(() => {
    jest.clearAllMocks();

    mockOpaqueServer = OpaqueServer as jest.Mocked<typeof OpaqueServer>;
    mockSessionManager = new SessionManager({ sessionTimeout: 24 * 60 * 60 * 1000 }) as jest.Mocked<SessionManager>;
    mockStorageService = StorageService as jest.Mocked<typeof StorageService>;

    (SessionManager as jest.Mock).mockImplementation(() => mockSessionManager);

    // Mock storage service methods
    mockStorageService.getVaultData.mockResolvedValue({
      version: '1.0',
      items: {},
      users: {},
      sessions: {},
      server_state: { record: 'mock-server-setup' },
      createdAt: new Date().toISOString()
    });

    server = new VaultServer({
      mode: 'server',
      serverSetup: 'mock-server-setup'
    });
  });

  describe('constructor', () => {
    it('should initialize with server setup', () => {
      expect((server as any).serverSetup).toBe('mock-server-setup');
      expect(SessionManager).toHaveBeenCalledWith({
        sessionTimeout: 24 * 60 * 60 * 1000,
        ...{}
      });
      expect(mockStorageService.getVaultData).toHaveBeenCalled();
    });

    it('should merge auth config', () => {
      const customAuth = { sessionTimeout: 3600000 };
      new VaultServer({
        mode: 'server',
        serverSetup: 'setup',
        authConfig: customAuth
      });

      expect(SessionManager).toHaveBeenCalledWith({
        sessionTimeout: 3600000
      });
    });
  });

  describe('startRegistration', () => {
    const mockRegistrationRequest = 'mock-reg-request';
    const mockRegistrationResponse = 'mock-reg-response';

    beforeEach(() => {
      mockOpaqueServer.createRegistrationResponse.mockResolvedValue({
        registrationResponse: mockRegistrationResponse
      });
    });

    it('should start registration successfully', async () => {
      const result = await server.startRegistration({
        userIdentifier: 'testuser',
        registrationRequest: mockRegistrationRequest
      });

      expect(result.registrationResponse).toBe(mockRegistrationResponse);
      expect(mockOpaqueServer.createRegistrationResponse).toHaveBeenCalledWith(
        'mock-server-setup',
        mockRegistrationRequest,
        'testuser'
      );
    });

    it('should throw error if user already exists', async () => {
      mockStorageService.getVaultData.mockResolvedValue({
        version: '1.0',
        items: {},
        users: { testuser: { username: 'testuser', opaque_record: 'existing', createdAt: Date.now() } },
        sessions: {},
        server_state: { record: 'setup' },
        createdAt: new Date().toISOString()
      });

      await expect(server.startRegistration({
        userIdentifier: 'testuser',
        registrationRequest: mockRegistrationRequest
      })).rejects.toThrow('User already exists');
    });

    it('should use server setup from vault data if not provided', async () => {
      const serverWithoutSetup = new VaultServer({ mode: 'server' });

      mockStorageService.getVaultData.mockResolvedValue({
        version: '1.0',
        items: {},
        users: {},
        sessions: {},
        server_state: { record: 'vault-server-setup' },
        createdAt: new Date().toISOString()
      });

      await serverWithoutSetup.startRegistration({
        userIdentifier: 'testuser',
        registrationRequest: mockRegistrationRequest
      });

      expect(mockOpaqueServer.createRegistrationResponse).toHaveBeenCalledWith(
        'vault-server-setup',
        mockRegistrationRequest,
        'testuser'
      );
    });
  });

  describe('finishRegistration', () => {
    const mockRegistrationRecord = 'mock-reg-record';

    beforeEach(() => {
      mockStorageService.getVaultData.mockResolvedValue({
        version: '1.0',
        items: {},
        users: {},
        sessions: {},
        server_state: { record: 'setup' },
        createdAt: new Date().toISOString()
      });
      mockStorageService.saveVaultData.mockResolvedValue();
    });

    it('should finish registration successfully', async () => {
      const result = await server.finishRegistration({
        userIdentifier: 'testuser',
        registrationRecord: mockRegistrationRecord
      });

      expect(result.userIdentifier).toBe('testuser');
      expect(mockStorageService.saveVaultData).toHaveBeenCalledWith({
        version: '1.0',
        items: {},
        users: {
          testuser: {
            username: 'testuser',
            opaque_record: mockRegistrationRecord,
            createdAt: expect.any(Number)
          }
        },
        sessions: {},
        server_state: { record: 'setup' },
        createdAt: expect.any(String)
      });
    });

    it('should throw error if user already exists', async () => {
      mockStorageService.getVaultData.mockResolvedValue({
        version: '1.0',
        items: {},
        users: { testuser: { username: 'testuser', opaque_record: 'existing', createdAt: Date.now() } },
        sessions: {},
        server_state: { record: 'setup' },
        createdAt: new Date().toISOString()
      });

      await expect(server.finishRegistration({
        userIdentifier: 'testuser',
        registrationRecord: mockRegistrationRecord
      })).rejects.toThrow('User already exists');
    });

    it('should initialize users object if not exists', async () => {
      mockStorageService.getVaultData.mockResolvedValue({
        version: '1.0',
        items: {},
        users: {},
        sessions: {},
        server_state: { record: 'setup' },
        createdAt: new Date().toISOString()
      });

      await server.finishRegistration({
        userIdentifier: 'testuser',
        registrationRecord: mockRegistrationRecord
      });

      expect(mockStorageService.saveVaultData).toHaveBeenCalledWith(
        expect.objectContaining({
          users: {
            testuser: expect.objectContaining({
              username: 'testuser',
              opaque_record: mockRegistrationRecord
            })
          }
        })
      );
    });
  });

  describe('startLogin', () => {
    const mockStartLoginRequest = 'mock-start-login';
    const mockLoginResponse = 'mock-login-response';
    const mockServerLoginState = 'mock-server-login-state';

    beforeEach(() => {
      mockOpaqueServer.startLogin.mockResolvedValue({
        serverLoginState: mockServerLoginState,
        loginResponse: mockLoginResponse
      });
    });

    it('should start login successfully', async () => {
      mockStorageService.getVaultData.mockResolvedValue({
        version: '1.0',
        items: {},
        users: {
          testuser: { username: 'testuser', opaque_record: 'user-record', createdAt: Date.now() }
        },
        sessions: {},
        server_state: { record: 'setup' },
        createdAt: new Date().toISOString()
      });

      const result = await server.startLogin({
        userIdentifier: 'testuser',
        startLoginRequest: mockStartLoginRequest
      });

      expect(result.loginResponse).toBe(mockLoginResponse);
      expect(result.sessionId).toBe('mock-session-id');
      expect((server as any).sessions.get('mock-session-id')).toBe(mockServerLoginState);
    });

    it('should throw error for non-existent user', async () => {
      mockStorageService.getVaultData.mockResolvedValue({
        version: '1.0',
        items: {},
        users: {},
        sessions: {},
        server_state: { record: 'setup' },
        createdAt: new Date().toISOString()
      });

      await expect(server.startLogin({
        userIdentifier: 'nonexistent',
        startLoginRequest: mockStartLoginRequest
      })).rejects.toThrow('Invalid username');
    });
  });

  describe('finishLogin', () => {
    const mockFinishLoginRequest = 'mock-finish-login';
    const mockSessionKey = 'mock-session-key';
    const mockSessionToken = 'mock-session-token';
    const mockUser = { username: 'testuser', opaque_record: 'record', createdAt: Date.now() };

    beforeEach(() => {
      mockOpaqueServer.finishLogin.mockResolvedValue({
        sessionKey: mockSessionKey
      });

      mockSessionManager.createSession.mockReturnValue(mockSessionToken);

      (server as any).sessions.set('session-123', {
        state: 'login-state',
        registrationRecord: 'user-record'
      });
    });

    it('should finish login successfully', async () => {
      mockStorageService.getVaultData.mockResolvedValue({
        version: '1.0',
        items: {},
        users: { testuser: mockUser },
        sessions: {},
        server_state: { record: 'setup' },
        createdAt: new Date().toISOString()
      });

      const result = await server.finishLogin({
        sessionId: 'session-123',
        finishLoginRequest: mockFinishLoginRequest
      });

      expect(result.sessionToken).toBe(mockSessionToken);
      expect(result.user).toBe(mockUser);
      expect(mockSessionManager.createSession).toHaveBeenCalledWith({
        sessionKey: expect.any(Uint8Array),
        user: mockUser
      });
      expect((server as any).sessions.has('session-123')).toBe(false);
    });

    it('should throw error for invalid session', async () => {
      await expect(server.finishLogin({
        sessionId: 'invalid-session',
        finishLoginRequest: mockFinishLoginRequest
      })).rejects.toThrow('Invalid session');
    });
  });

  describe('storeData', () => {
    const mockUser = { username: 'testuser' };

    beforeEach(() => {
      mockStorageService.storeItem.mockResolvedValue();
    });

    it('should store data successfully', async () => {
      await server.storeData({
        key: 'test-key',
        serializedPayload: 'ncryptsec1validpayload'
      }, { username: 'testuser', opaque_record: 'record', createdAt: Date.now() });

      expect(mockStorageService.storeItem).toHaveBeenCalledWith(
        {
          id: 'mock-session-id',
          content: 'ncryptsec1validpayload',
          createdAt: expect.any(Number),
          type: 'encrypted',
          metadata: {
            encryptionVersion: 2,
            user: 'testuser'
          }
        },
        'test-key'
      );
    });

    it('should throw error for invalid payload', async () => {
      await expect(server.storeData({
        key: 'test-key',
        serializedPayload: 'invalid-payload'
      }, mockUser)).rejects.toThrow('Invalid serialized payload: must be a valid ncryptsec Bech32-encoded string');
    });

    it('should throw error for empty payload', async () => {
      await expect(server.storeData({
        key: 'test-key',
        serializedPayload: ''
      }, mockUser)).rejects.toThrow('Invalid serialized payload: must be a non-empty string');
    });

    it('should store data without user', async () => {
      await server.storeData({
        key: 'test-key',
        serializedPayload: 'ncryptsec1validpayload'
      });

      expect(mockStorageService.storeItem).toHaveBeenCalledWith(
        expect.objectContaining({
          metadata: {
            encryptionVersion: 2,
            user: undefined
          }
        }),
        'test-key'
      );
    });
  });

  describe('getData', () => {
    const mockItem = {
      id: 'item-1',
      content: 'encrypted-content',
      createdAt: Date.now(),
      type: 'encrypted' as const,
      metadata: { user: 'testuser' }
    };
    const mockUser = { username: 'testuser' };

    it('should retrieve data successfully', async () => {
      mockStorageService.getItem.mockResolvedValue(mockItem);

      const result = await server.getData({ key: 'test-key' }, { username: 'testuser', opaque_record: 'record', createdAt: Date.now() });

      expect(result.data).toBe('encrypted-content');
    });

    it('should return null when item not found', async () => {
      mockStorageService.getItem.mockResolvedValue(null);

      const result = await server.getData({ key: 'nonexistent' }, mockUser);

      expect(result.data).toBeNull();
    });

    it('should return null when user tries to access another user\'s item', async () => {
      const itemWithDifferentUser = { ...mockItem, metadata: { user: 'otheruser' } };
      mockStorageService.getItem.mockResolvedValue(itemWithDifferentUser);

      const result = await server.getData({ key: 'test-key' }, { username: 'testuser', opaque_record: 'record', createdAt: Date.now() });

      expect(result.data).toBeNull();
    });

    it('should allow access when no user restriction', async () => {
      const itemWithoutUser = { ...mockItem, metadata: {} };
      mockStorageService.getItem.mockResolvedValue(itemWithoutUser);

      const result = await server.getData({ key: 'test-key' }, { username: 'testuser', opaque_record: 'record', createdAt: Date.now() });

      expect(result.data).toBe('encrypted-content');
    });
  });

  describe('listData', () => {
    const mockItems = [
      { id: '1', content: 'content1', createdAt: Date.now(), type: 'encrypted' as const, metadata: { user: 'testuser' } },
      { id: '2', content: 'content2', createdAt: Date.now(), type: 'encrypted' as const, metadata: { user: 'otheruser' } },
      { id: '3', content: 'content3', createdAt: Date.now(), type: 'encrypted' as const, metadata: {} }
    ];
    const mockUser = { username: 'testuser' };

    beforeEach(() => {
      mockStorageService.listItems.mockResolvedValue(mockItems);
    });

    it('should list all items for authenticated user', async () => {
      const result = await server.listData({ username: 'testuser', opaque_record: 'record', createdAt: Date.now() });

      expect(result.items).toEqual([
        mockItems[0], // testuser's item
        mockItems[2]  // item without user restriction
      ]);
    });

    it('should list all items when no user provided', async () => {
      const result = await server.listData();

      expect(result.items).toEqual(mockItems);
    });
  });

  describe('deleteData', () => {
    const mockItem = {
      id: 'item-1',
      content: 'content',
      createdAt: Date.now(),
      type: 'encrypted' as const,
      metadata: { user: 'testuser' }
    };
    const mockUser = { username: 'testuser', opaque_record: 'record', createdAt: Date.now() };

    it('should delete item successfully', async () => {
      mockStorageService.getItem.mockResolvedValue(mockItem);
      mockStorageService.deleteItem.mockResolvedValue();

      await server.deleteData('test-key', { username: 'testuser', opaque_record: 'record', createdAt: Date.now() });

      expect(mockStorageService.deleteItem).toHaveBeenCalledWith('test-key');
    });

    it('should throw error when item not found', async () => {
      mockStorageService.getItem.mockResolvedValue(null);

      await expect(server.deleteData('nonexistent', mockUser)).rejects.toThrow('Item not found');
    });

    it('should throw error when user tries to delete another user\'s item', async () => {
      const itemWithDifferentUser = { ...mockItem, metadata: { user: 'otheruser' } };
      mockStorageService.getItem.mockResolvedValue(itemWithDifferentUser);

      await expect(server.deleteData('test-key', mockUser)).rejects.toThrow('Access denied: item belongs to another user');
    });

    it('should allow deletion when no user restriction', async () => {
      const itemWithoutUser = { ...mockItem, metadata: {} };
      mockStorageService.getItem.mockResolvedValue(itemWithoutUser);

      await server.deleteData('test-key', { username: 'testuser', opaque_record: 'record', createdAt: Date.now() });

      expect(mockStorageService.deleteItem).toHaveBeenCalledWith('test-key');
    });
  });

  describe('handlers', () => {
    let mockReq: any;
    let mockRes: any;

    beforeEach(() => {
      mockReq = {
        body: {},
        headers: {}
      };
      mockRes = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      };
    });

    describe('startRegistration handler', () => {
      it('should handle successful registration start', async () => {
        mockReq.body = { userIdentifier: 'testuser', registrationRequest: 'request' };
        mockOpaqueServer.createRegistrationResponse.mockResolvedValue({
          registrationResponse: 'response'
        });

        const handlers = server.handlers();
        await handlers.startRegistration(mockReq, mockRes);

        expect(mockRes.json).toHaveBeenCalledWith({ registrationResponse: 'response' });
      });

      it('should handle registration errors', async () => {
        mockReq.body = { userIdentifier: 'existing', registrationRequest: 'request' };
        mockStorageService.getVaultData.mockResolvedValue({
          version: '1.0',
          items: {},
          users: { existing: { username: 'existing', opaque_record: 'record', createdAt: Date.now() } },
          sessions: {},
          server_state: { record: 'setup' },
          createdAt: new Date().toISOString()
        });

        const handlers = server.handlers();
        await handlers.startRegistration(mockReq, mockRes);

        expect(mockRes.status).toHaveBeenCalledWith(400);
        expect(mockRes.json).toHaveBeenCalledWith({ error: 'User already exists' });
      });
    });

    describe('finishRegistration handler', () => {
      it('should handle successful registration finish', async () => {
        mockReq.body = { userIdentifier: 'testuser', registrationRecord: 'record' };

        const handlers = server.handlers();
        await handlers.finishRegistration(mockReq, mockRes);

        expect(mockRes.json).toHaveBeenCalledWith({ success: true });
      });
    });

    describe('startLogin handler', () => {
      it('should handle successful login start', async () => {
        mockReq.body = { userIdentifier: 'testuser', startLoginRequest: 'request' };
        mockOpaqueServer.startLogin.mockResolvedValue({
          serverLoginState: 'mock-server-login-state',
          loginResponse: 'response'
        });

        const handlers = server.handlers();
        await handlers.startLogin(mockReq, mockRes);

        expect(mockRes.json).toHaveBeenCalledWith({
          loginResponse: 'response',
          sessionId: 'mock-session-id'
        });
      });

      it('should handle login errors', async () => {
        mockReq.body = { userIdentifier: 'nonexistent', startLoginRequest: 'request' };

        const handlers = server.handlers();
        await handlers.startLogin(mockReq, mockRes);

        expect(mockRes.status).toHaveBeenCalledWith(401);
        expect(mockRes.json).toHaveBeenCalledWith({ error: 'Invalid username' });
      });
    });

    describe('finishLogin handler', () => {
      it('should handle successful login finish', async () => {
        mockReq.body = { sessionId: 'session-123', finishLoginRequest: 'request' };
        (server as any).sessions.set('session-123', { registrationRecord: 'record' });
        mockOpaqueServer.finishLogin.mockResolvedValue({ sessionKey: 'key' });
        mockSessionManager.createSession.mockReturnValue('token');

        const handlers = server.handlers();
        await handlers.finishLogin(mockReq, mockRes);

        expect(mockRes.json).toHaveBeenCalledWith({
          sessionToken: 'token',
          user: { username: 'testuser', opaque_record: 'record', createdAt: expect.any(Number) }
        });
      });
    });

    describe('store handler', () => {
      it('should handle successful store with authentication', async () => {
        mockReq.body = { key: 'test-key', serializedPayload: 'ncryptsec1payload' };
        mockReq.headers.authorization = 'Bearer valid-token';
        mockSessionManager.validateSession.mockReturnValue({
          isValid: true,
          user: { username: 'testuser', opaque_record: 'record', createdAt: Date.now() }
        });

        const handlers = server.handlers();
        await handlers.store(mockReq, mockRes);

        expect(mockRes.json).toHaveBeenCalledWith({ success: true });
      });

      it('should handle missing authentication', async () => {
        const handlers = server.handlers();
        await handlers.store(mockReq, mockRes);

        expect(mockRes.status).toHaveBeenCalledWith(401);
        expect(mockRes.json).toHaveBeenCalledWith({ error: 'Missing or invalid authorization header' });
      });

      it('should handle invalid session', async () => {
        mockReq.headers.authorization = 'Bearer invalid-token';
        mockSessionManager.validateSession.mockReturnValue({ isValid: false });

        const handlers = server.handlers();
        await handlers.store(mockReq, mockRes);

        expect(mockRes.status).toHaveBeenCalledWith(401);
        expect(mockRes.json).toHaveBeenCalledWith({ error: 'Invalid or expired session' });
      });
    });

    describe('get handler', () => {
      it('should handle successful get with authentication', async () => {
        mockReq.body = { key: 'test-key' };
        mockReq.headers.authorization = 'Bearer valid-token';
        mockSessionManager.validateSession.mockReturnValue({
          isValid: true,
          user: { username: 'testuser', opaque_record: 'record', createdAt: Date.now() }
        });
        mockStorageService.getItem.mockResolvedValue({
          id: '1',
          content: 'content',
          createdAt: Date.now(),
          type: 'encrypted' as const,
          metadata: { user: 'testuser' }
        });

        const handlers = server.handlers();
        await handlers.get(mockReq, mockRes);

        expect(mockRes.json).toHaveBeenCalledWith({ data: 'content' });
      });
    });

    describe('list handler', () => {
      it('should handle successful list with authentication', async () => {
        mockReq.headers.authorization = 'Bearer valid-token';
        mockSessionManager.validateSession.mockReturnValue({
          isValid: true,
          user: { username: 'testuser', opaque_record: 'record', createdAt: Date.now() }
        });
        mockStorageService.listItems.mockResolvedValue([]);

        const handlers = server.handlers();
        await handlers.list(mockReq, mockRes);

        expect(mockRes.json).toHaveBeenCalledWith({ items: [] });
      });
    });

    describe('delete handler', () => {
      it('should handle successful delete with authentication', async () => {
        mockReq.body = { key: 'test-key' };
        mockReq.headers.authorization = 'Bearer valid-token';
        mockSessionManager.validateSession.mockReturnValue({
          isValid: true,
          user: { username: 'testuser', opaque_record: 'record', createdAt: Date.now() }
        });
        mockStorageService.getItem.mockResolvedValue({
          id: '1',
          content: 'content',
          createdAt: Date.now(),
          type: 'encrypted' as const,
          metadata: { user: 'testuser' }
        });

        const handlers = server.handlers();
        await handlers.delete(mockReq, mockRes);

        expect(mockRes.json).toHaveBeenCalledWith({ success: true });
      });
    });
  });

  describe('integration tests', () => {
    describe('complete registration flow', () => {
      it('should handle full registration process', async () => {
        // Setup vault data
        mockStorageService.getVaultData.mockResolvedValue({
          version: '1.0',
          items: {},
          users: {},
          sessions: {},
          server_state: { record: 'server-setup' },
          createdAt: new Date().toISOString()
        });
        mockStorageService.saveVaultData.mockResolvedValue();

        // Start registration
        mockOpaqueServer.createRegistrationResponse.mockResolvedValue({
          registrationResponse: 'reg-response'
        });

        const startResult = await server.startRegistration({
          userIdentifier: 'testuser',
          registrationRequest: 'reg-request'
        });
        expect(startResult.registrationResponse).toBe('reg-response');

        // Finish registration
        const finishResult = await server.finishRegistration({
          userIdentifier: 'testuser',
          registrationRecord: 'reg-record'
        });
        expect(finishResult.userIdentifier).toBe('testuser');
      });
    });

    describe('complete login flow', () => {
      it('should handle full login process', async () => {
        const mockUser = { username: 'testuser', opaque_record: 'user-record', createdAt: Date.now() };

        // Setup vault data with user
        mockStorageService.getVaultData.mockResolvedValue({
          version: '1.0',
          items: {},
          users: { testuser: mockUser },
          sessions: {},
          server_state: { record: 'server-setup' },
          createdAt: new Date().toISOString()
        });

        // Start login
        mockOpaqueServer.startLogin.mockResolvedValue({
          serverLoginState: 'mock-server-login-state',
          loginResponse: 'login-response'
        });

        const startResult = await server.startLogin({
          userIdentifier: 'testuser',
          startLoginRequest: 'start-login-req'
        });
        expect(startResult.sessionId).toBe('mock-session-id');

        // Finish login
        mockOpaqueServer.finishLogin.mockResolvedValue({
          sessionKey: 'session-key-bytes'
        });
        mockSessionManager.createSession.mockReturnValue('session-token');

        const finishResult = await server.finishLogin({
          sessionId: 'mock-session-id',
          finishLoginRequest: 'finish-login-req'
        });
        expect(finishResult.sessionToken).toBe('session-token');
        expect(finishResult.user).toBe(mockUser);
      });
    });

    describe('authenticated data operations', () => {
      const mockUser = { username: 'testuser' };
      const mockItem = {
        id: 'item-1',
        content: 'ncryptsec1encryptedcontent',
        createdAt: Date.now(),
        metadata: { user: 'testuser', encryptionVersion: 2 }
      };

      beforeEach(() => {
        mockStorageService.getVaultData.mockResolvedValue({
          version: '1.0',
          items: {},
          users: { testuser: mockUser },
          sessions: {},
          server_state: { record: 'setup' },
          createdAt: new Date().toISOString()
        });
      });

      it('should handle store, get, list, and delete operations', async () => {
        // Store
        await server.storeData({
          key: 'test-key',
          serializedPayload: 'ncryptsec1payload'
        }, { username: 'testuser', opaque_record: 'record', createdAt: Date.now() });

        // Get
        mockStorageService.getItem.mockResolvedValue(mockItem);
        const getResult = await server.getData({ key: 'test-key' }, { username: 'testuser', opaque_record: 'record', createdAt: Date.now() });
        expect(getResult.data).toBe('ncryptsec1encryptedcontent');

        // List
        mockStorageService.listItems.mockResolvedValue([mockItem]);
        const listResult = await server.listData({ username: 'testuser', opaque_record: 'record', createdAt: Date.now() });
        expect(listResult.items).toHaveLength(1);

        // Delete
        await server.deleteData('test-key', { username: 'testuser', opaque_record: 'record', createdAt: Date.now() });
        expect(mockStorageService.deleteItem).toHaveBeenCalledWith('test-key');
      });
    });
  });

  describe('edge cases', () => {
    it('should handle concurrent registration attempts', async () => {
      mockStorageService.getVaultData.mockResolvedValue({
        version: '1.0',
        items: {},
        users: {},
        sessions: {},
        server_state: { record: 'setup' },
        createdAt: new Date().toISOString()
      });

      mockOpaqueServer.createRegistrationResponse.mockResolvedValue({
        registrationResponse: 'response'
      });

      // Run multiple registration starts concurrently
      const promises = [
        server.startRegistration({ userIdentifier: 'user1', registrationRequest: 'req1' }),
        server.startRegistration({ userIdentifier: 'user2', registrationRequest: 'req2' }),
        server.startRegistration({ userIdentifier: 'user3', registrationRequest: 'req3' })
      ];

      const results = await Promise.all(promises);
      expect(results).toHaveLength(3);
      results.forEach(result => {
        expect(result.registrationResponse).toBe('response');
      });
    });

    it('should handle storage service failures', async () => {
      mockStorageService.getVaultData.mockRejectedValue(new Error('Storage failure'));

      await expect(server.startRegistration({
        userIdentifier: 'test',
        registrationRequest: 'request'
      })).rejects.toThrow('Storage failure');
    });

    it('should handle malformed session data', async () => {
      (server as any).sessions.set('bad-session', null);

      await expect(server.finishLogin({
        sessionId: 'bad-session',
        finishLoginRequest: 'request'
      })).rejects.toThrow('Invalid session');
    });

    it('should handle empty request bodies', async () => {
      const handlers = server.handlers();

      await expect(handlers.startRegistration({ body: {} }, {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      })).rejects.toThrow();
    });

    it('should handle authentication middleware errors', async () => {
      mockSessionManager.validateSession.mockImplementation(() => {
        throw new Error('Auth middleware error');
      });

      const handlers = server.handlers();
      const mockReq = { headers: { authorization: 'Bearer token' } };
      const mockRes = { status: jest.fn().mockReturnThis(), json: jest.fn() };

      await handlers.store(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(500);
      expect(mockRes.json).toHaveBeenCalledWith({ error: 'Authentication error' });
    });

    it('should handle large payloads', async () => {
      const largePayload = 'ncryptsec1' + 'a'.repeat(10000);

      await server.storeData({
        key: 'large-key',
        serializedPayload: largePayload
      });

      expect(mockStorageService.storeItem).toHaveBeenCalledWith(
        expect.objectContaining({
          content: largePayload
        }),
        'large-key'
      );
    });

    it('should handle special characters in keys and data', async () => {
      const specialKey = 'key-with-émöji🎉-and-spëcial-chärs';
      const specialPayload = 'ncryptsec1payload-wíth-spécial-chárs';

      await server.storeData({
        key: specialKey,
        serializedPayload: specialPayload
      });

      expect(mockStorageService.storeItem).toHaveBeenCalledWith(
        expect.any(Object),
        specialKey
      );
    });
  });
});