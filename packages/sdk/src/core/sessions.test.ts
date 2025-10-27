import { jest } from '@jest/globals';
import { SessionManager } from './sessions';
import { AuthConfig, User, ActiveSession } from '../types';

// Mock crypto.randomUUID
const mockRandomUUID = jest.fn();
Object.defineProperty(global, 'crypto', {
  value: {
    randomUUID: mockRandomUUID,
  },
});

// Mock Date.now
const mockDateNow = jest.fn();
// @ts-ignore
global.Date.now = mockDateNow;

describe('SessionManager', () => {
  let sessionManager: SessionManager;
  let mockConfig: AuthConfig;
  let mockUser: User;

  beforeEach(() => {
    jest.clearAllMocks();

    mockConfig = {
      sessionTimeout: 24 * 60 * 60 * 1000, // 24 hours
    };

    mockUser = {
      username: 'testuser',
      opaque_record: 'record123',
      createdAt: Date.now(),
    };

    sessionManager = new SessionManager(mockConfig);

    // Set up default mock returns
    mockRandomUUID.mockReturnValue('session-token-123');
    mockDateNow.mockReturnValue(1000000000); // Fixed timestamp for testing
  });

  describe('constructor', () => {
    it('should initialize with empty sessions map and config', () => {
      expect(sessionManager['activeSessions']).toEqual(new Map());
      expect(sessionManager['config']).toBe(mockConfig);
    });
  });

  describe('createSession', () => {
    it('should create a new session with default timeout', () => {
      const sessionKey = new Uint8Array([1, 2, 3, 4]);

      const sessionToken = sessionManager.createSession({
        sessionKey,
        user: mockUser,
      });

      expect(sessionToken).toBe('session-token-123');
      expect(sessionManager['activeSessions'].size).toBe(1);

      const session = sessionManager['activeSessions'].get(sessionToken);
      expect(session).toEqual({
        sessionKey: Buffer.from(sessionKey).toString('base64'),
        user: mockUser,
        createdAt: 1000000000,
        expiresAt: 1000000000 + mockConfig.sessionTimeout,
        lastActivity: 1000000000,
      });
    });

    it('should create a session with custom timeout', () => {
      const sessionKey = new Uint8Array([1, 2, 3, 4]);
      const customTimeout = 60 * 60 * 1000; // 1 hour

      const sessionToken = sessionManager.createSession({
        sessionKey,
        user: mockUser,
        timeout: customTimeout,
      });

      const session = sessionManager['activeSessions'].get(sessionToken);
      expect(session?.expiresAt).toBe(1000000000 + customTimeout);
    });

    it('should generate unique session tokens', () => {
      const sessionKey1 = new Uint8Array([1, 2, 3]);
      const sessionKey2 = new Uint8Array([4, 5, 6]);

      mockRandomUUID
        .mockReturnValueOnce('token1')
        .mockReturnValueOnce('token2');

      const token1 = sessionManager.createSession({
        sessionKey: sessionKey1,
        user: mockUser,
      });

      const token2 = sessionManager.createSession({
        sessionKey: sessionKey2,
        user: mockUser,
      });

      expect(token1).toBe('token1');
      expect(token2).toBe('token2');
      expect(sessionManager['activeSessions'].size).toBe(2);
    });

    it('should handle empty session key', () => {
      const sessionKey = new Uint8Array(0);

      const sessionToken = sessionManager.createSession({
        sessionKey,
        user: mockUser,
      });

      const session = sessionManager['activeSessions'].get(sessionToken);
      expect(session?.sessionKey).toBe(Buffer.from(sessionKey).toString('base64'));
    });
  });

  describe('validateSession', () => {
    let sessionToken: string;
    let session: ActiveSession;

    beforeEach(() => {
      const sessionKey = new Uint8Array([1, 2, 3, 4]);
      sessionToken = sessionManager.createSession({
        sessionKey,
        user: mockUser,
      });
      session = sessionManager['activeSessions'].get(sessionToken)!;
    });

    it('should validate an active session', () => {
      mockDateNow.mockReturnValue(1000000000 + 60 * 1000); // 1 minute later

      const result = sessionManager.validateSession(sessionToken);

      expect(result.isValid).toBe(true);
      expect(result.user).toEqual(mockUser);
      expect(session.lastActivity).toBe(1000000000 + 60 * 1000);
    });

    it('should return invalid for non-existent session', () => {
      const result = sessionManager.validateSession('non-existent-token');

      expect(result.isValid).toBe(false);
      expect(result.user).toBeUndefined();
    });

    it('should invalidate expired session', () => {
      // Set time to after expiration
      mockDateNow.mockReturnValue(session.expiresAt + 1000);

      const result = sessionManager.validateSession(sessionToken);

      expect(result.isValid).toBe(false);
      expect(result.user).toBeUndefined();
      expect(sessionManager['activeSessions'].has(sessionToken)).toBe(false);
    });

    it('should handle session that expires exactly at current time', () => {
      mockDateNow.mockReturnValue(session.expiresAt);

      const result = sessionManager.validateSession(sessionToken);

      expect(result.isValid).toBe(true); // Sessions are valid until strictly after expiration
      expect(sessionManager['activeSessions'].has(sessionToken)).toBe(true);
    });

    it('should update last activity on validation', () => {
      const initialActivity = session.lastActivity;
      mockDateNow.mockReturnValue(initialActivity + 30 * 1000); // 30 seconds later

      sessionManager.validateSession(sessionToken);

      expect(session.lastActivity).toBe(initialActivity + 30 * 1000);
    });
  });

  describe('invalidateSession', () => {
    it('should remove session from active sessions', () => {
      const sessionKey = new Uint8Array([1, 2, 3, 4]);
      const sessionToken = sessionManager.createSession({
        sessionKey,
        user: mockUser,
      });

      expect(sessionManager['activeSessions'].has(sessionToken)).toBe(true);

      sessionManager.invalidateSession(sessionToken);

      expect(sessionManager['activeSessions'].has(sessionToken)).toBe(false);
    });

    it('should handle invalidating non-existent session', () => {
      const initialSize = sessionManager['activeSessions'].size;

      sessionManager.invalidateSession('non-existent-token');

      expect(sessionManager['activeSessions'].size).toBe(initialSize);
    });
  });

  describe('cleanupExpired', () => {
    it('should remove expired sessions', () => {
      // Create sessions with different expiration times
      const sessionKey1 = new Uint8Array([1, 2, 3]);
      const sessionKey2 = new Uint8Array([4, 5, 6]);

      mockRandomUUID
        .mockReturnValueOnce('token1')
        .mockReturnValueOnce('token2');

      const token1 = sessionManager.createSession({
        sessionKey: sessionKey1,
        user: mockUser,
        timeout: 60 * 1000, // 1 minute
      });

      const token2 = sessionManager.createSession({
        sessionKey: sessionKey2,
        user: mockUser,
        timeout: 120 * 1000, // 2 minutes
      });

      expect(sessionManager['activeSessions'].size).toBe(2);

      // Set time to expire first session but not second
      const session1 = sessionManager['activeSessions'].get(token1)!;
      mockDateNow.mockReturnValue(session1.expiresAt + 1000);

      sessionManager.cleanupExpired();

      expect(sessionManager['activeSessions'].size).toBe(1);
      expect(sessionManager['activeSessions'].has(token1)).toBe(false);
      expect(sessionManager['activeSessions'].has(token2)).toBe(true);
    });

    it('should not remove active sessions', () => {
      const sessionKey = new Uint8Array([1, 2, 3, 4]);
      const sessionToken = sessionManager.createSession({
        sessionKey,
        user: mockUser,
      });

      const session = sessionManager['activeSessions'].get(sessionToken)!;
      mockDateNow.mockReturnValue(session.expiresAt - 60 * 1000); // 1 minute before expiration

      sessionManager.cleanupExpired();

      expect(sessionManager['activeSessions'].has(sessionToken)).toBe(true);
    });

    it('should handle empty sessions map', () => {
      sessionManager.cleanupExpired();
      expect(sessionManager['activeSessions'].size).toBe(0);
    });
  });

  describe('Integration Tests', () => {
    describe('Session Lifecycle', () => {
      it('should handle complete session lifecycle', () => {
        const sessionKey = new Uint8Array([1, 2, 3, 4]);

        // Create session
        const sessionToken = sessionManager.createSession({
          sessionKey,
          user: mockUser,
        });

        expect(sessionManager['activeSessions'].size).toBe(1);

        // Validate session
        const validationResult = sessionManager.validateSession(sessionToken);
        expect(validationResult.isValid).toBe(true);
        expect(validationResult.user).toEqual(mockUser);

        // Invalidate session
        sessionManager.invalidateSession(sessionToken);
        expect(sessionManager['activeSessions'].size).toBe(0);

        // Validate again should fail
        const finalValidation = sessionManager.validateSession(sessionToken);
        expect(finalValidation.isValid).toBe(false);
      });

      it('should handle multiple concurrent sessions', () => {
        const users = [
          { ...mockUser, username: 'user1' },
          { ...mockUser, username: 'user2' },
          { ...mockUser, username: 'user3' },
        ];

        const tokens: string[] = [];

        // Create multiple sessions
        users.forEach((user, index) => {
          mockRandomUUID.mockReturnValueOnce(`token${index}`);
          const token = sessionManager.createSession({
            sessionKey: new Uint8Array([index]),
            user,
          });
          tokens.push(token);
        });

        expect(sessionManager['activeSessions'].size).toBe(3);

        // Validate all sessions
        tokens.forEach((token, index) => {
          const result = sessionManager.validateSession(token);
          expect(result.isValid).toBe(true);
          expect(result.user?.username).toBe(`user${index + 1}`);
        });

        // Invalidate one session
        sessionManager.invalidateSession(tokens[1]);
        expect(sessionManager['activeSessions'].size).toBe(2);

        // Check remaining sessions
        expect(sessionManager.validateSession(tokens[0]).isValid).toBe(true);
        expect(sessionManager.validateSession(tokens[1]).isValid).toBe(false);
        expect(sessionManager.validateSession(tokens[2]).isValid).toBe(true);
      });
    });

    describe('Session Expiration', () => {
      it('should handle session expiration during validation', () => {
        const sessionKey = new Uint8Array([1, 2, 3, 4]);
        const shortTimeout = 5 * 1000; // 5 seconds

        const sessionToken = sessionManager.createSession({
          sessionKey,
          user: mockUser,
          timeout: shortTimeout,
        });

        const session = sessionManager['activeSessions'].get(sessionToken)!;

        // Validate while active
        mockDateNow.mockReturnValue(session.createdAt + 2 * 1000); // 2 seconds later
        expect(sessionManager.validateSession(sessionToken).isValid).toBe(true);

        // Try to validate after expiration
        mockDateNow.mockReturnValue(session.expiresAt + 1000); // After expiration
        expect(sessionManager.validateSession(sessionToken).isValid).toBe(false);
        expect(sessionManager['activeSessions'].has(sessionToken)).toBe(false);
      });

      it('should cleanup expired sessions periodically', () => {
        // Create sessions with different timeouts
        const timeouts = [10, 20, 30]; // seconds
        const tokens: string[] = [];

        timeouts.forEach((timeout, index) => {
          mockRandomUUID.mockReturnValueOnce(`token${index}`);
          const token = sessionManager.createSession({
            sessionKey: new Uint8Array([index]),
            user: { ...mockUser, username: `user${index}` },
            timeout: timeout * 1000,
          });
          tokens.push(token);
        });

        // Set time to expire first session only
        const firstSession = sessionManager['activeSessions'].get(tokens[0])!;
        const secondSession = sessionManager['activeSessions'].get(tokens[1])!;
        mockDateNow.mockReturnValue(firstSession.expiresAt + 1000); // After first expires, before second

        sessionManager.cleanupExpired();

        // First session should be removed, others remain
        expect(sessionManager['activeSessions'].size).toBe(2);
        expect(sessionManager['activeSessions'].has(tokens[0])).toBe(false);
        expect(sessionManager['activeSessions'].has(tokens[1])).toBe(true);
        expect(sessionManager['activeSessions'].has(tokens[2])).toBe(true);
      });
    });
  });

  describe('Edge Cases', () => {
    it('should handle very short session timeout', () => {
      const sessionKey = new Uint8Array([1, 2, 3, 4]);
      const veryShortTimeout = 1; // 1ms

      const sessionToken = sessionManager.createSession({
        sessionKey,
        user: mockUser,
        timeout: veryShortTimeout,
      });

      const session = sessionManager['activeSessions'].get(sessionToken)!;
      expect(session.expiresAt).toBe(session.createdAt + veryShortTimeout);

      // Immediately expired
      mockDateNow.mockReturnValue(session.createdAt + 2);
      const result = sessionManager.validateSession(sessionToken);
      expect(result.isValid).toBe(false);
    });

    it('should handle very long session timeout', () => {
      const sessionKey = new Uint8Array([1, 2, 3, 4]);
      const veryLongTimeout = 365 * 24 * 60 * 60 * 1000; // 1 year

      const sessionToken = sessionManager.createSession({
        sessionKey,
        user: mockUser,
        timeout: veryLongTimeout,
      });

      const session = sessionManager['activeSessions'].get(sessionToken)!;
      expect(session.expiresAt).toBe(session.createdAt + veryLongTimeout);
    });

    it('should handle zero timeout', () => {
      const sessionKey = new Uint8Array([1, 2, 3, 4]);

      const sessionToken = sessionManager.createSession({
        sessionKey,
        user: mockUser,
        timeout: 0,
      });

      const session = sessionManager['activeSessions'].get(sessionToken)!;
      expect(session.expiresAt).toBe(session.createdAt + mockConfig.sessionTimeout); // Uses default timeout when 0 is passed

      // Since validation uses > comparison, a session expiring at exactly the current time is still valid
      // But zero timeout means it expires at creation time, so it should be invalid on next validation
      mockDateNow.mockReturnValue(session.createdAt + mockConfig.sessionTimeout + 1); // After default timeout
      const result = sessionManager.validateSession(sessionToken);
      expect(result.isValid).toBe(false);
    });

    it('should handle negative timeout', () => {
      const sessionKey = new Uint8Array([1, 2, 3, 4]);

      const sessionToken = sessionManager.createSession({
        sessionKey,
        user: mockUser,
        timeout: -1000,
      });

      const session = sessionManager['activeSessions'].get(sessionToken)!;
      expect(session.expiresAt).toBe(session.createdAt - 1000); // Already expired

      const result = sessionManager.validateSession(sessionToken);
      expect(result.isValid).toBe(false);
    });

    it('should handle concurrent validation calls', () => {
      const sessionKey = new Uint8Array([1, 2, 3, 4]);
      const sessionToken = sessionManager.createSession({
        sessionKey,
        user: mockUser,
      });

      // Multiple concurrent validations
      const promises = Array(10).fill(null).map(() =>
        sessionManager.validateSession(sessionToken)
      );

      return Promise.all(promises).then(results => {
        results.forEach(result => {
          expect(result.isValid).toBe(true);
          expect(result.user).toEqual(mockUser);
        });
      });
    });

    it('should handle session validation during cleanup', async () => {
      const sessionKey = new Uint8Array([1, 2, 3, 4]);
      const sessionToken = sessionManager.createSession({
        sessionKey,
        user: mockUser,
        timeout: 10 * 1000, // 10 seconds
      });

      const session = sessionManager['activeSessions'].get(sessionToken)!;

      // Set time close to expiration
      mockDateNow.mockReturnValue(session.expiresAt - 1000);

      // Validate and cleanup concurrently
      const validatePromise = sessionManager.validateSession(sessionToken);
      sessionManager.cleanupExpired();

      expect(validatePromise).toEqual({
        isValid: true,
        user: mockUser,
      });
    });
  });
});