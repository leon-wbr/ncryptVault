import { jest } from '@jest/globals';
import { SessionManager } from './sessions';
import { JsonStorageAdapter } from './storage';
import { AuthConfig, User, VaultData } from '../types';
import * as fs from 'fs';

// Mock dependencies
jest.mock('fs', () => ({
  existsSync: jest.fn(),
  readFileSync: jest.fn(),
  writeFileSync: jest.fn(),
  rmSync: jest.fn(),
}));

const mockFs = fs as jest.Mocked<typeof fs>;

// Mock crypto.randomUUID
Object.defineProperty(global, 'crypto', {
  value: {
    randomUUID: jest.fn(),
  },
});

// Mock Date.now
const mockDateNow = jest.fn(() => 1000000000);
jest.spyOn(Date, 'now').mockImplementation(mockDateNow);

describe('Session Management Integration Tests', () => {
  let sessionManager: SessionManager;
  let storageAdapter: JsonStorageAdapter;
  let mockConfig: AuthConfig;
  let mockUsers: User[];
  let mockVaultData: VaultData;

  beforeEach(() => {
    jest.clearAllMocks();

    // Setup mocks
    (global.crypto.randomUUID as jest.Mock).mockImplementation(() => `session-${Math.random().toString(36).substr(2, 9)}`);
    mockDateNow.mockReturnValue(1000000000); // Fixed timestamp for testing

    mockConfig = {
      sessionTimeout: 60 * 60 * 1000, // 1 hour
    };

    sessionManager = new SessionManager(mockConfig);
    storageAdapter = new JsonStorageAdapter('./test-session-vault.json');

    mockUsers = [
      {
        username: 'user1',
        opaque_record: 'record1',
        createdAt: 1000000000,
      },
      {
        username: 'user2',
        opaque_record: 'record2',
        createdAt: 1000000000,
      },
      {
        username: 'admin',
        opaque_record: 'admin-record',
        createdAt: 1000000000,
      },
    ];

    mockVaultData = {
      version: '1.0',
      items: {},
      users: Object.fromEntries(mockUsers.map(user => [user.username, user])),
      sessions: {},
      server_state: { record: 'server-record' },
      createdAt: new Date().toISOString(),
    };

    // Setup file system mocks
    mockFs.existsSync.mockReturnValue(true);
    mockFs.readFileSync.mockReturnValue(JSON.stringify(mockVaultData));
    mockFs.writeFileSync.mockImplementation(() => {});
  });

  describe('Session Lifecycle Integration', () => {
    it('should handle complete session lifecycle with storage persistence', async () => {
      const user = mockUsers[0];
      const sessionKey = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);

      // Create session
      const sessionToken = sessionManager.createSession({
        sessionKey,
        user,
      });

      expect(sessionToken).toMatch(/^session-/);
      expect(sessionManager['activeSessions'].size).toBe(1);

      // Validate session
      const validation = sessionManager.validateSession(sessionToken);
      expect(validation.isValid).toBe(true);
      expect(validation.user).toEqual(user);

      // Simulate some activity
      mockDateNow.mockReturnValue(1000000000 + 30 * 60 * 1000); // 30 minutes later
      const midValidation = sessionManager.validateSession(sessionToken);
      expect(midValidation.isValid).toBe(true);

      // Check last activity update
      const session = sessionManager['activeSessions'].get(sessionToken);
      expect(session?.lastActivity).toBe(1000000000 + 30 * 60 * 1000);

      // Invalidate session
      sessionManager.invalidateSession(sessionToken);
      expect(sessionManager['activeSessions'].size).toBe(0);

      // Verify invalidated session
      const finalValidation = sessionManager.validateSession(sessionToken);
      expect(finalValidation.isValid).toBe(false);
    });

    it('should handle multiple users with concurrent sessions', async () => {
      const sessionTokens: string[] = [];
      const sessionKeys = [
        new Uint8Array([1, 2, 3, 4]),
        new Uint8Array([5, 6, 7, 8]),
        new Uint8Array([9, 10, 11, 12]),
      ];

      // Create sessions for multiple users
      mockUsers.forEach((user, index) => {
        (global.crypto.randomUUID as jest.Mock).mockReturnValueOnce(`session-${user.username}`);
        const token = sessionManager.createSession({
          sessionKey: sessionKeys[index],
          user,
        });
        sessionTokens.push(token);
      });

      expect(sessionManager['activeSessions'].size).toBe(3);

      // Validate all sessions
      sessionTokens.forEach((token, index) => {
        const validation = sessionManager.validateSession(token);
        expect(validation.isValid).toBe(true);
        expect(validation.user?.username).toBe(mockUsers[index].username);
      });

      // Simulate time passing and re-validate
      mockDateNow.mockReturnValue(1000000000 + 15 * 60 * 1000); // 15 minutes later

      sessionTokens.forEach((token, index) => {
        const validation = sessionManager.validateSession(token);
        expect(validation.isValid).toBe(true);
        expect(validation.user?.username).toBe(mockUsers[index].username);
      });

      // Invalidate one session
      sessionManager.invalidateSession(sessionTokens[1]);
      expect(sessionManager['activeSessions'].size).toBe(2);

      // Verify remaining sessions still work
      expect(sessionManager.validateSession(sessionTokens[0]).isValid).toBe(true);
      expect(sessionManager.validateSession(sessionTokens[1]).isValid).toBe(false);
      expect(sessionManager.validateSession(sessionTokens[2]).isValid).toBe(true);
    });
  });

  describe('Session Expiration Integration', () => {
    it('should handle session expiration with cleanup', () => {
      const user = mockUsers[0];
      const shortTimeout = 10 * 1000; // 10 seconds

      // Create session with short timeout
      const sessionToken = sessionManager.createSession({
        sessionKey: new Uint8Array([1, 2, 3, 4]),
        user,
        timeout: shortTimeout,
      });

      const session = sessionManager['activeSessions'].get(sessionToken)!;
      expect(session.expiresAt).toBe(1000000000 + shortTimeout);

      // Session should be valid initially
      expect(sessionManager.validateSession(sessionToken).isValid).toBe(true);

      // Set time to just before expiration
      mockDateNow.mockReturnValue(session.expiresAt - 1000);
      expect(sessionManager.validateSession(sessionToken).isValid).toBe(true);

      // Set time to after expiration
      mockDateNow.mockReturnValue(session.expiresAt + 1000);

      // Session should be invalid and cleaned up
      const expiredValidation = sessionManager.validateSession(sessionToken);
      expect(expiredValidation.isValid).toBe(false);
      expect(sessionManager['activeSessions'].has(sessionToken)).toBe(false);
    });

    it('should handle periodic cleanup of expired sessions', () => {
      const timeouts = [30, 60, 120]; // seconds
      const sessionTokens: string[] = [];

      // Create sessions with different timeouts
      timeouts.forEach((timeout, index) => {
        (global.crypto.randomUUID as jest.Mock).mockReturnValueOnce(`session-timeout-${timeout}`);
        const token = sessionManager.createSession({
          sessionKey: new Uint8Array([index]),
          user: mockUsers[index],
          timeout: timeout * 1000,
        });
        sessionTokens.push(token);
      });

      expect(sessionManager['activeSessions'].size).toBe(3);

      // Set time to expire first session
      const firstSession = sessionManager['activeSessions'].get(sessionTokens[0])!;
      mockDateNow.mockReturnValue(firstSession.expiresAt + 1000);

      // Run cleanup
      sessionManager.cleanupExpired();

      // First session should be removed
      expect(sessionManager['activeSessions'].size).toBe(2);
      expect(sessionManager.validateSession(sessionTokens[0]).isValid).toBe(false);

      // Set time to expire second session
      const secondSession = sessionManager['activeSessions'].get(sessionTokens[1])!;
      mockDateNow.mockReturnValue(secondSession.expiresAt + 1000);

      sessionManager.cleanupExpired();

      // Only third session should remain
      expect(sessionManager['activeSessions'].size).toBe(1);
      expect(sessionManager.validateSession(sessionTokens[2]).isValid).toBe(true);
    });

    it('should handle edge case: zero timeout sessions', () => {
      const user = mockUsers[0];

      const sessionToken = sessionManager.createSession({
        sessionKey: new Uint8Array([1, 2, 3, 4]),
        user,
        timeout: 0,
      });

      const session = sessionManager['activeSessions'].get(sessionToken)!;
      expect(session.expiresAt).toBe(session.createdAt); // Expires immediately

      // Session should be invalid immediately since Date.now() > session.createdAt
      const validation = sessionManager.validateSession(sessionToken);
      expect(validation.isValid).toBe(false);
      expect(sessionManager['activeSessions'].has(sessionToken)).toBe(false);
    });
  });

  describe('Session Storage Integration', () => {
    it('should persist session-related data in vault', async () => {
      const user = mockUsers[0];
      const sessionKey = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);

      // Create session
      const sessionToken = sessionManager.createSession({
        sessionKey,
        user,
      });

      // In a real implementation, session data might be stored in vault
      // For this test, we verify the session manager works with storage
      const vaultData = await storageAdapter.getVaultData();
      expect(vaultData.users[user.username]).toEqual(user);

      // Session validation should work independently of storage
      const validation = sessionManager.validateSession(sessionToken);
      expect(validation.isValid).toBe(true);
      expect(validation.user?.username).toBe(user.username);
    });

    it('should handle storage failures without affecting session management', async () => {
      const user = mockUsers[0];
      const sessionKey = new Uint8Array([1, 2, 3, 4]);

      // Create session
      const sessionToken = sessionManager.createSession({
        sessionKey,
        user,
      });

      // Simulate storage failure
      mockFs.writeFileSync.mockImplementation(() => {
        throw new Error('Storage failure');
      });

      // Session operations should still work
      const validation = sessionManager.validateSession(sessionToken);
      expect(validation.isValid).toBe(true);

      // But storage operations should fail
      await expect(storageAdapter.saveVaultData(mockVaultData)).rejects.toThrow('Storage failure');
    });
  });

  describe('Concurrent Session Operations', () => {
    it('should handle concurrent session validations', async () => {
      const user = mockUsers[0];
      const sessionKey = new Uint8Array([1, 2, 3, 4]);

      const sessionToken = sessionManager.createSession({
        sessionKey,
        user,
      });

      // Perform multiple concurrent validations
      const validationPromises = Array(20).fill(null).map(() =>
        sessionManager.validateSession(sessionToken)
      );

      const results = await Promise.all(validationPromises);

      // All validations should succeed
      results.forEach(result => {
        expect(result.isValid).toBe(true);
        expect(result.user?.username).toBe(user.username);
      });
    });

    it('should handle concurrent session creation and validation', async () => {
      const createAndValidatePromises = mockUsers.map(async (user) => {
        const sessionKey = new Uint8Array([Math.random() * 256, Math.random() * 256]);
        const sessionToken = sessionManager.createSession({
          sessionKey,
          user,
        });

        // Immediately validate the session
        const validation = sessionManager.validateSession(sessionToken);
        return { token: sessionToken, validation, user };
      });

      const results = await Promise.all(createAndValidatePromises);

      results.forEach(({ validation, user }) => {
        expect(validation.isValid).toBe(true);
        expect(validation.user?.username).toBe(user.username);
      });

      expect(sessionManager['activeSessions'].size).toBe(mockUsers.length);
    });

    it('should handle concurrent session invalidation', async () => {
      // Create multiple sessions
      const sessionTokens: string[] = [];
      mockUsers.forEach((user, index) => {
        (global.crypto.randomUUID as jest.Mock).mockReturnValueOnce(`concurrent-session-${index}`);
        const token = sessionManager.createSession({
          sessionKey: new Uint8Array([index]),
          user,
        });
        sessionTokens.push(token);
      });

      // Concurrently invalidate sessions
      const invalidatePromises = sessionTokens.map(token =>
        Promise.resolve(sessionManager.invalidateSession(token))
      );

      await Promise.all(invalidatePromises);

      // All sessions should be invalidated
      sessionTokens.forEach(token => {
        const validation = sessionManager.validateSession(token);
        expect(validation.isValid).toBe(false);
      });

      expect(sessionManager['activeSessions'].size).toBe(0);
    });
  });

  describe('Session Security Integration', () => {
    it('should prevent access to invalidated sessions', () => {
      const user = mockUsers[0];
      const sessionKey = new Uint8Array([1, 2, 3, 4]);

      const sessionToken = sessionManager.createSession({
        sessionKey,
        user,
      });

      // Session should work initially
      expect(sessionManager.validateSession(sessionToken).isValid).toBe(true);

      // Invalidate session
      sessionManager.invalidateSession(sessionToken);

      // Session should no longer work
      expect(sessionManager.validateSession(sessionToken).isValid).toBe(false);

      // Multiple checks should still return false
      for (let i = 0; i < 5; i++) {
        expect(sessionManager.validateSession(sessionToken).isValid).toBe(false);
      }
    });

    it('should handle session key integrity', () => {
      const user = mockUsers[0];
      const sessionKey = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

      const sessionToken = sessionManager.createSession({
        sessionKey,
        user,
      });

      const session = sessionManager['activeSessions'].get(sessionToken)!;

      // Session key should be properly base64 encoded
      expect(session.sessionKey).toBe(Buffer.from(sessionKey).toString('base64'));

      // Session should validate correctly
      const validation = sessionManager.validateSession(sessionToken);
      expect(validation.isValid).toBe(true);
      expect(validation.user).toEqual(user);
    });

    it('should handle very long session keys', () => {
      const user = mockUsers[0];
      const longSessionKey = new Uint8Array(1024).fill(42); // 1KB key

      const sessionToken = sessionManager.createSession({
        sessionKey: longSessionKey,
        user,
      });

      const session = sessionManager['activeSessions'].get(sessionToken)!;
      expect(session.sessionKey).toBe(Buffer.from(longSessionKey).toString('base64'));

      const validation = sessionManager.validateSession(sessionToken);
      expect(validation.isValid).toBe(true);
    });
  });

  describe('Session Performance Integration', () => {
    it('should handle large number of concurrent sessions', async () => {
      const numSessions = 100;
      const sessionTokens: string[] = [];
      const testUsers: User[] = [];

      // Create test users
      for (let i = 0; i < numSessions; i++) {
        testUsers.push({
          username: `perf-user-${i}`,
          opaque_record: `record-${i}`,
          createdAt: 1000000000,
        });
      }

      // Create many sessions
      const startTime = Date.now();
      testUsers.forEach((user, index) => {
        (global.crypto.randomUUID as jest.Mock).mockReturnValueOnce(`perf-session-${index}`);
        const token = sessionManager.createSession({
          sessionKey: new Uint8Array([index % 256]),
          user,
        });
        sessionTokens.push(token);
      });
      const createTime = Date.now() - startTime;

      expect(sessionManager['activeSessions'].size).toBe(numSessions);
      expect(createTime).toBeLessThan(1000); // Should complete within 1 second

      // Validate all sessions concurrently
      const validateStartTime = Date.now();
      const validationPromises = sessionTokens.map(token =>
        sessionManager.validateSession(token)
      );

      const validations = await Promise.all(validationPromises);
      const validateTime = Date.now() - validateStartTime;

      validations.forEach((validation, index) => {
        expect(validation.isValid).toBe(true);
        expect(validation.user?.username).toBe(`perf-user-${index}`);
      });

      expect(validateTime).toBeLessThan(2000); // Should complete within 2 seconds
    });

    it('should handle rapid session creation and cleanup', () => {
      const iterations = 50;

      for (let i = 0; i < iterations; i++) {
        const user = mockUsers[i % mockUsers.length];
        (global.crypto.randomUUID as jest.Mock).mockReturnValueOnce(`rapid-session-${i}`);

        const sessionToken = sessionManager.createSession({
          sessionKey: new Uint8Array([i % 256]),
          user,
          timeout: 1000, // 1 second timeout
        });

        // Immediately expire the session by setting time past expiration
        mockDateNow.mockReturnValue(1000000000 + 2000);

        // Validate (should clean up expired session)
        const validation = sessionManager.validateSession(sessionToken);
        expect(validation.isValid).toBe(false);
      }

      // All sessions should be cleaned up
      expect(sessionManager['activeSessions'].size).toBe(0);
    });
  });

  describe('Session Error Handling Integration', () => {
    it('should handle invalid session tokens gracefully', () => {
      const invalidTokens = [
        '',
        'invalid-token',
        'session-nonexistent',
        null,
        undefined,
      ];

      invalidTokens.forEach(invalidToken => {
        const validation = sessionManager.validateSession(invalidToken as any);
        expect(validation.isValid).toBe(false);
        expect(validation.user).toBeUndefined();
      });
    });

    it('should handle session operations after manager reset', () => {
      const user = mockUsers[0];
      const sessionKey = new Uint8Array([1, 2, 3, 4]);

      // Create session
      const sessionToken = sessionManager.createSession({
        sessionKey,
        user,
      });

      expect(sessionManager['activeSessions'].size).toBe(1);

      // Simulate manager reset by clearing sessions
      sessionManager['activeSessions'].clear();

      // Session validation should fail gracefully
      const validation = sessionManager.validateSession(sessionToken);
      expect(validation.isValid).toBe(false);
      expect(validation.user).toBeUndefined();

      // Invalidation should not throw
      expect(() => sessionManager.invalidateSession(sessionToken)).not.toThrow();

      // Cleanup should not throw
      expect(() => sessionManager.cleanupExpired()).not.toThrow();
    });

    it('should handle corrupted session data', () => {
      const user = mockUsers[0];
      const sessionKey = new Uint8Array([1, 2, 3, 4]);

      const sessionToken = sessionManager.createSession({
        sessionKey,
        user,
      });

      // Corrupt session data
      const session = sessionManager['activeSessions'].get(sessionToken)!;
      session.expiresAt = NaN;
      session.lastActivity = NaN;

      // Operations should handle corrupted data gracefully
      expect(() => sessionManager.validateSession(sessionToken)).not.toThrow();
      expect(() => sessionManager.cleanupExpired()).not.toThrow();
    });
  });

  describe('Session Monitoring Integration', () => {
    it('should track session activity over time', () => {
      const user = mockUsers[0];
      const sessionKey = new Uint8Array([1, 2, 3, 4]);

      const sessionToken = sessionManager.createSession({
        sessionKey,
        user,
      });

      const session = sessionManager['activeSessions'].get(sessionToken)!;
      const initialActivity = session.lastActivity;

      // Simulate multiple activities over time
      const activityTimes = [60, 120, 180, 240]; // seconds

      activityTimes.forEach(seconds => {
        mockDateNow.mockReturnValue(1000000000 + seconds * 1000);
        sessionManager.validateSession(sessionToken);

        const currentActivity = session.lastActivity;
        expect(currentActivity).toBe(1000000000 + seconds * 1000);
      });

      // Final activity should be the last validation time
      expect(session.lastActivity).toBe(1000000000 + 240 * 1000);
    });

    it('should provide session statistics', () => {
      // Create sessions with different characteristics
      const sessions = [
        { user: mockUsers[0], timeout: 60 * 1000 }, // 1 minute
        { user: mockUsers[1], timeout: 30 * 60 * 1000 }, // 30 minutes
        { user: mockUsers[2], timeout: 24 * 60 * 60 * 1000 }, // 24 hours
      ];

      sessions.forEach(({ user, timeout }, index) => {
        (global.crypto.randomUUID as jest.Mock).mockReturnValueOnce(`stats-session-${index}`);
        sessionManager.createSession({
          sessionKey: new Uint8Array([index]),
          user,
          timeout,
        });
      });

      // Check session count
      expect(sessionManager['activeSessions'].size).toBe(3);

      // Validate all sessions are active
      sessionManager['activeSessions'].forEach((session, token) => {
        const validation = sessionManager.validateSession(token);
        expect(validation.isValid).toBe(true);
      });
    });
  });
});