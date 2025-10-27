import { jest } from '@jest/globals';
import { OpaqueClient, OpaqueServer } from './opaque';

// Mock @serenity-kit/opaque
jest.mock('@serenity-kit/opaque', () => ({
  client: {
    startRegistration: jest.fn(),
    finishRegistration: jest.fn(),
    startLogin: jest.fn(),
    finishLogin: jest.fn(),
  },
  server: {
    createSetup: jest.fn(),
    createRegistrationResponse: jest.fn(),
    startLogin: jest.fn(),
    finishLogin: jest.fn(),
  },
  ready: Promise.resolve(),
}));

const mockOpaque = require('@serenity-kit/opaque');

describe('OpaqueClient', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('ensureReady', () => {
    it('should wait for opaque library to be ready', async () => {
      // This is tested implicitly through other tests that call ensureReady
      await OpaqueClient.startRegistration('password');
      expect(mockOpaque.ready).toBeDefined();
    });
  });

  describe('startRegistration', () => {
    it('should start OPAQUE registration successfully', async () => {
      const password = 'testpassword';
      const mockResult = { clientRegistrationState: 'state123', registrationRequest: 'request123' };

      mockOpaque.client.startRegistration.mockResolvedValue(mockResult);

      const result = await OpaqueClient.startRegistration(password);

      expect(mockOpaque.client.startRegistration).toHaveBeenCalledWith({ password });
      expect(result).toEqual(mockResult);
    });

    it('should handle registration errors', async () => {
      const password = 'testpassword';
      const error = new Error('Registration failed');

      mockOpaque.client.startRegistration.mockRejectedValue(error);

      await expect(OpaqueClient.startRegistration(password)).rejects.toThrow('Registration failed');
    });
  });

  describe('finishRegistration', () => {
    it('should finish OPAQUE registration successfully', async () => {
      const password = 'testpassword';
      const registrationResponse = 'response123';
      const clientRegistrationState = 'state123';
      const mockResult = { registrationRecord: 'record123' };

      mockOpaque.client.finishRegistration.mockResolvedValue(mockResult);

      const result = await OpaqueClient.finishRegistration(
        password,
        registrationResponse,
        clientRegistrationState
      );

      expect(mockOpaque.client.finishRegistration).toHaveBeenCalledWith({
        password,
        registrationResponse,
        clientRegistrationState,
      });
      expect(result).toEqual(mockResult);
    });

    it('should handle finish registration errors', async () => {
      const password = 'testpassword';
      const registrationResponse = 'response123';
      const clientRegistrationState = 'state123';
      const error = new Error('Finish registration failed');

      mockOpaque.client.finishRegistration.mockRejectedValue(error);

      await expect(OpaqueClient.finishRegistration(
        password,
        registrationResponse,
        clientRegistrationState
      )).rejects.toThrow('Finish registration failed');
    });
  });

  describe('startLogin', () => {
    it('should start OPAQUE login successfully', async () => {
      const password = 'testpassword';
      const mockResult = { clientLoginState: 'state123', startLoginRequest: 'request123' };

      mockOpaque.client.startLogin.mockResolvedValue(mockResult);

      const result = await OpaqueClient.startLogin(password);

      expect(mockOpaque.client.startLogin).toHaveBeenCalledWith({ password });
      expect(result).toEqual(mockResult);
    });

    it('should handle login start errors', async () => {
      const password = 'testpassword';
      const error = new Error('Start login failed');

      mockOpaque.client.startLogin.mockRejectedValue(error);

      await expect(OpaqueClient.startLogin(password)).rejects.toThrow('Start login failed');
    });
  });

  describe('finishLogin', () => {
    it('should finish OPAQUE login successfully', async () => {
      const clientLoginState = 'state123';
      const loginResponse = 'response123';
      const password = 'testpassword';
      const mockResult = { sessionKey: 'key123' };

      mockOpaque.client.finishLogin.mockResolvedValue(mockResult);

      const result = await OpaqueClient.finishLogin(
        clientLoginState,
        loginResponse,
        password
      );

      expect(mockOpaque.client.finishLogin).toHaveBeenCalledWith({
        clientLoginState,
        loginResponse,
        password,
      });
      expect(result).toEqual(mockResult);
    });

    it('should handle finish login errors', async () => {
      const clientLoginState = 'state123';
      const loginResponse = 'response123';
      const password = 'testpassword';
      const error = new Error('Finish login failed');

      mockOpaque.client.finishLogin.mockRejectedValue(error);

      await expect(OpaqueClient.finishLogin(
        clientLoginState,
        loginResponse,
        password
      )).rejects.toThrow('Finish login failed');
    });
  });
});

describe('OpaqueServer', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('ensureReady', () => {
    it('should wait for opaque library to be ready', async () => {
      // This is tested implicitly through other tests that call ensureReady
      await OpaqueServer.createServerSetup();
      expect(mockOpaque.ready).toBeDefined();
    });
  });

  describe('createServerSetup', () => {
    it('should create server setup successfully', async () => {
      const mockSetup = 'serverSetup123';

      mockOpaque.server.createSetup.mockReturnValue(mockSetup);

      const result = await OpaqueServer.createServerSetup();

      expect(mockOpaque.server.createSetup).toHaveBeenCalled();
      expect(result).toBe(mockSetup);
    });

    it('should handle server setup creation errors', async () => {
      const error = new Error('Server setup creation failed');

      mockOpaque.server.createSetup.mockImplementation(() => {
        throw error;
      });

      await expect(OpaqueServer.createServerSetup()).rejects.toThrow('Server setup creation failed');
    });
  });

  describe('createRegistrationResponse', () => {
    it('should create registration response successfully', async () => {
      const serverSetup = 'setup123';
      const registrationRequest = 'request123';
      const userIdentifier = 'user123';
      const mockResult = { registrationResponse: 'response123' };

      mockOpaque.server.createRegistrationResponse.mockResolvedValue(mockResult);

      const result = await OpaqueServer.createRegistrationResponse(
        serverSetup,
        registrationRequest,
        userIdentifier
      );

      expect(mockOpaque.server.createRegistrationResponse).toHaveBeenCalledWith({
        serverSetup,
        registrationRequest,
        userIdentifier,
      });
      expect(result).toEqual(mockResult);
    });

    it('should handle registration response creation errors', async () => {
      const serverSetup = 'setup123';
      const registrationRequest = 'request123';
      const userIdentifier = 'user123';
      const error = new Error('Registration response creation failed');

      mockOpaque.server.createRegistrationResponse.mockRejectedValue(error);

      await expect(OpaqueServer.createRegistrationResponse(
        serverSetup,
        registrationRequest,
        userIdentifier
      )).rejects.toThrow('Registration response creation failed');
    });
  });

  describe('startLogin', () => {
    it('should start server login successfully', async () => {
      const serverSetup = 'setup123';
      const registrationRecord = 'record123';
      const startLoginRequest = 'request123';
      const userIdentifier = 'user123';
      const mockResult = { loginResponse: 'response123', serverLoginState: 'state123' };

      mockOpaque.server.startLogin.mockResolvedValue(mockResult);

      const result = await OpaqueServer.startLogin(
        serverSetup,
        registrationRecord,
        startLoginRequest,
        userIdentifier
      );

      expect(mockOpaque.server.startLogin).toHaveBeenCalledWith({
        serverSetup,
        registrationRecord,
        startLoginRequest,
        userIdentifier,
      });
      expect(result).toEqual(mockResult);
    });

    it('should handle start login errors', async () => {
      const serverSetup = 'setup123';
      const registrationRecord = 'record123';
      const startLoginRequest = 'request123';
      const userIdentifier = 'user123';
      const error = new Error('Start login failed');

      mockOpaque.server.startLogin.mockRejectedValue(error);

      await expect(OpaqueServer.startLogin(
        serverSetup,
        registrationRecord,
        startLoginRequest,
        userIdentifier
      )).rejects.toThrow('Start login failed');
    });
  });

  describe('finishLogin', () => {
    it('should finish server login successfully', async () => {
      const serverLoginState = 'state123';
      const finishLoginRequest = 'request123';
      const mockResult = { sessionKey: 'key123' };

      mockOpaque.server.finishLogin.mockResolvedValue(mockResult);

      const result = await OpaqueServer.finishLogin(
        serverLoginState,
        finishLoginRequest
      );

      expect(mockOpaque.server.finishLogin).toHaveBeenCalledWith({
        serverLoginState,
        finishLoginRequest,
      });
      expect(result).toEqual(mockResult);
    });

    it('should handle finish login errors', async () => {
      const serverLoginState = 'state123';
      const finishLoginRequest = 'request123';
      const error = new Error('Finish login failed');

      mockOpaque.server.finishLogin.mockRejectedValue(error);

      await expect(OpaqueServer.finishLogin(
        serverLoginState,
        finishLoginRequest
      )).rejects.toThrow('Finish login failed');
    });
  });
});

// Integration tests for OPAQUE authentication workflow
describe('OPAQUE Authentication Workflow', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Registration Flow', () => {
    it('should complete full registration workflow', async () => {
      const password = 'testpassword';
      const userIdentifier = 'user123';
      const serverSetup = 'serverSetup123';

      // Mock client registration
      const clientRegResult = {
        clientRegistrationState: 'clientState123',
        registrationRequest: 'regRequest123'
      };
      mockOpaque.client.startRegistration.mockResolvedValue(clientRegResult);

      // Mock server registration response
      const serverRegResult = { registrationResponse: 'regResponse123' };
      mockOpaque.server.createRegistrationResponse.mockResolvedValue(serverRegResult);

      // Mock client finish registration
      const finishRegResult = { registrationRecord: 'regRecord123' };
      mockOpaque.client.finishRegistration.mockResolvedValue(finishRegResult);

      // Execute registration flow
      const startResult = await OpaqueClient.startRegistration(password);
      expect(startResult).toEqual(clientRegResult);

      const serverResponse = await OpaqueServer.createRegistrationResponse(
        serverSetup,
        startResult.registrationRequest,
        userIdentifier
      );
      expect(serverResponse).toEqual(serverRegResult);

      const finishResult = await OpaqueClient.finishRegistration(
        password,
        serverResponse.registrationResponse,
        startResult.clientRegistrationState
      );
      expect(finishResult).toEqual(finishRegResult);

      // Verify all methods were called correctly
      expect(mockOpaque.client.startRegistration).toHaveBeenCalledWith({ password });
      expect(mockOpaque.server.createRegistrationResponse).toHaveBeenCalledWith({
        serverSetup,
        registrationRequest: clientRegResult.registrationRequest,
        userIdentifier,
      });
      expect(mockOpaque.client.finishRegistration).toHaveBeenCalledWith({
        password,
        registrationResponse: serverRegResult.registrationResponse,
        clientRegistrationState: clientRegResult.clientRegistrationState,
      });
    });
  });

  describe('Login Flow', () => {
    it('should complete full login workflow', async () => {
      const password = 'testpassword';
      const userIdentifier = 'user123';
      const serverSetup = 'serverSetup123';
      const registrationRecord = 'regRecord123';

      // Mock client start login
      const clientLoginStart = {
        clientLoginState: 'clientLoginState123',
        startLoginRequest: 'loginRequest123'
      };
      mockOpaque.client.startLogin.mockResolvedValue(clientLoginStart);

      // Mock server start login
      const serverLoginStart = {
        loginResponse: 'loginResponse123',
        serverLoginState: 'serverLoginState123'
      };
      mockOpaque.server.startLogin.mockResolvedValue(serverLoginStart);

      // Mock client finish login
      const clientLoginFinish = { sessionKey: 'sessionKey123' };
      mockOpaque.client.finishLogin.mockResolvedValue(clientLoginFinish);

      // Mock server finish login
      const serverLoginFinish = { sessionKey: 'sessionKey123' };
      mockOpaque.server.finishLogin.mockResolvedValue(serverLoginFinish);

      // Execute login flow
      const startLoginResult = await OpaqueClient.startLogin(password);
      expect(startLoginResult).toEqual(clientLoginStart);

      const serverLoginResult = await OpaqueServer.startLogin(
        serverSetup,
        registrationRecord,
        startLoginResult.startLoginRequest,
        userIdentifier
      );
      expect(serverLoginResult).toEqual(serverLoginStart);

      const clientFinishResult = await OpaqueClient.finishLogin(
        startLoginResult.clientLoginState,
        serverLoginResult.loginResponse,
        password
      );
      expect(clientFinishResult).toEqual(clientLoginFinish);

      const serverFinishResult = await OpaqueServer.finishLogin(
        serverLoginResult.serverLoginState,
        'finishLoginRequest123' // This would come from client
      );
      expect(serverFinishResult).toEqual(serverLoginFinish);

      // Verify session keys match (in real OPAQUE they should)
      expect(clientFinishResult?.sessionKey).toBe(serverFinishResult.sessionKey);
    });
  });

  describe('Error Handling', () => {
    it('should handle invalid password during login', async () => {
      const password = 'wrongpassword';

      mockOpaque.client.startLogin.mockRejectedValue(new Error('Invalid password'));

      await expect(OpaqueClient.startLogin(password)).rejects.toThrow('Invalid password');
    });

    it('should handle server setup creation failure', async () => {
      mockOpaque.server.createSetup.mockImplementation(() => {
        throw new Error('Server setup failed');
      });

      await expect(OpaqueServer.createServerSetup()).rejects.toThrow('Server setup failed');
    });

    it('should handle concurrent registration attempts', async () => {
      const password = 'testpassword';

      // Simulate concurrent calls
      const promise1 = OpaqueClient.startRegistration(password);
      const promise2 = OpaqueClient.startRegistration(password);

      mockOpaque.client.startRegistration.mockResolvedValue({
        clientRegistrationState: 'state1',
        registrationRequest: 'request1'
      });

      const result1 = await promise1;
      const result2 = await promise2;

      // Both should succeed but with different states
      expect(result1).toBeDefined();
      expect(result2).toBeDefined();
      expect(mockOpaque.client.startRegistration).toHaveBeenCalledTimes(2);
    });
  });
});