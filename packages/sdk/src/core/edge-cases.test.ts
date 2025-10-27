import { jest } from '@jest/globals';
import { OpaqueClient, OpaqueServer } from './opaque';
import { SessionManager } from './sessions';
import { JsonStorageAdapter, StorageService } from './storage';
import { AuthConfig, User, VaultData } from '../types';
import * as fs from 'fs';

// Mock all dependencies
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

jest.mock('fs', () => ({
  existsSync: jest.fn(),
  readFileSync: jest.fn(),
  writeFileSync: jest.fn(),
  rmSync: jest.fn(),
}));

const mockOpaque = require('@serenity-kit/opaque');
const mockFs = fs as jest.Mocked<typeof fs>;

// Mock crypto.randomUUID
Object.defineProperty(global, 'crypto', {
  value: {
    randomUUID: jest.fn(),
  },
});

// Mock Date.now
const mockDateNow = jest.fn();
// @ts-ignore
global.Date.now = mockDateNow;

describe('Edge Cases and Error Handling Tests', () => {
  let sessionManager: SessionManager;
  let storageAdapter: JsonStorageAdapter;
  let mockConfig: AuthConfig;

  beforeEach(() => {
    jest.clearAllMocks();

    // Setup mocks
    (global.crypto.randomUUID as jest.Mock).mockReturnValue('edge-case-session-123');
    mockDateNow.mockReturnValue(1000000000);

    mockConfig = {
      sessionTimeout: 60 * 60 * 1000, // 1 hour
    };

    sessionManager = new SessionManager(mockConfig);
    storageAdapter = new JsonStorageAdapter('./edge-case-vault.json');

    // Setup default file system mocks
    mockFs.existsSync.mockReturnValue(true);
    mockFs.readFileSync.mockReturnValue(JSON.stringify({
      version: '1.0',
      items: {},
      users: {},
      sessions: {},
      server_state: { record: 'edge-case-server-setup' },
      createdAt: new Date().toISOString(),
    }));
    mockFs.writeFileSync.mockImplementation(() => {});

    // Setup default OPAQUE mocks
    mockOpaque.server.createSetup.mockReturnValue('edge-case-server-setup');
  });

  describe('Extreme Input Values', () => {
    describe('Session Manager Edge Cases', () => {
      it('should handle extremely long session keys', () => {
        const user: User = {
          username: 'longkeyuser',
          opaque_record: 'record123',
          createdAt: 1000000000,
        };

        const longKey = new Uint8Array(65536).fill(42); // 64KB key
        const sessionToken = sessionManager.createSession({
          sessionKey: longKey,
          user,
        });

        const session = sessionManager['activeSessions'].get(sessionToken);
        expect(session?.sessionKey).toBe(Buffer.from(longKey).toString('base64'));
        expect(session?.sessionKey.length).toBeGreaterThan(80000); // Base64 encoded length
      });

      it('should handle zero-length session keys', () => {
        const user: User = {
          username: 'zerokeyuser',
          opaque_record: 'record123',
          createdAt: 1000000000,
        };

        const emptyKey = new Uint8Array(0);
        const sessionToken = sessionManager.createSession({
          sessionKey: emptyKey,
          user,
        });

        const session = sessionManager['activeSessions'].get(sessionToken);
        expect(session?.sessionKey).toBe(Buffer.from(emptyKey).toString('base64'));
        expect(session?.sessionKey).toBe('');
      });

      it('should handle negative and extreme timeout values', () => {
        const user: User = {
          username: 'timeoutuser',
          opaque_record: 'record123',
          createdAt: 1000000000,
        };

        const testCases = [
          { timeout: -1000, expectedOffset: -1000 },
          { timeout: 0, expectedOffset: 0 },
          { timeout: Number.MAX_SAFE_INTEGER, expectedOffset: Number.MAX_SAFE_INTEGER },
        ];

        testCases.forEach(({ timeout, expectedOffset }) => {
          (global.crypto.randomUUID as jest.Mock).mockReturnValueOnce(`timeout-session-${timeout}`);
          const sessionToken = sessionManager.createSession({
            sessionKey: new Uint8Array([1]),
            user,
            timeout,
          });

          const session = sessionManager['activeSessions'].get(sessionToken);
          expect(session?.expiresAt).toBe(1000000000 + expectedOffset);
        });
      });

      it('should handle extremely long usernames', () => {
        const longUsername = 'a'.repeat(10000); // 10KB username
        const user: User = {
          username: longUsername,
          opaque_record: 'record123',
          createdAt: 1000000000,
        };

        const sessionToken = sessionManager.createSession({
          sessionKey: new Uint8Array([1]),
          user,
        });

        const validation = sessionManager.validateSession(sessionToken);
        expect(validation.isValid).toBe(true);
        expect(validation.user?.username).toBe(longUsername);
      });
    });

    describe('Storage Adapter Edge Cases', () => {
      it('should handle extremely deep nested keys', async () => {
        const item = {
          id: 'deep-item',
          content: 'deep-content',
          createdAt: Date.now(),
          type: 'encrypted' as const,
        };

        const deepKey = 'level1.level2.level3.level4.level5.level6.level7.level8.level9.level10.item';

        await storageAdapter.storeItem(item, deepKey);

        const retrieved = await storageAdapter.getItem(deepKey);
        expect(retrieved).toEqual(item);

        const listed = await storageAdapter.listItems('level1.level2.level3');
        expect(listed).toHaveLength(1);
      });

      it('should handle keys with special characters and unicode', async () => {
        const specialKeys = [
          'key with spaces',
          'key-with-dashes',
          'key_with_underscores',
          'key.with.dots',
          'key/with/slashes',
          'key\\with\\backslashes',
          'key:with:colons',
          'key@with@ats',
          'key#with#hashes',
          'key$with$dollars',
          'key%with%percent',
          'key^with^carets',
          'key&with&ampersands',
          'key*with*asterisks',
          'key+with+plus',
          'key=with=equals',
          'key|with|pipes',
          'key<with<less>',
          'key>with>greater',
          'key?with?question',
          'key~with~tilde',
          'key`with`backticks',
          'key{with}braces',
          'key[with]brackets',
          'key(with)parens',
          '🚀emoji🚀key🚀',
          'ключ', // Cyrillic
          '鍵', // Japanese
          '🔑', // Emoji key
        ];

        const itemTemplate = {
          content: 'special-content',
          createdAt: Date.now(),
          type: 'encrypted' as const,
        };

        // Store items with special keys
        await Promise.all(
          specialKeys.map((key, index) =>
            storageAdapter.storeItem(
              { ...itemTemplate, id: `special-item-${index}` },
              key
            )
          )
        );

        // Retrieve all items
        const retrieved = await Promise.all(
          specialKeys.map(key => storageAdapter.getItem(key))
        );

        retrieved.forEach((item, index) => {
          expect(item?.id).toBe(`special-item-${index}`);
        });
      });

      it('should handle extremely large vault data', async () => {
        const largeItems = Array(10000).fill(null).map((_, i) => ({
          id: `large-item-${i}`,
          content: `large-content-${i}`.repeat(100), // Make content large
          createdAt: Date.now(),
          type: 'encrypted' as const,
          metadata: {
            user: 'large-user',
            factors: Array(10).fill(null).map((_, j) => ({
              id: `factor-${i}-${j}`,
              content: `factor-content-${i}-${j}`.repeat(50),
              createdAt: Date.now(),
              type: 'password' as const,
            })),
          },
        }));

        // Store large items
        const storeStart = Date.now();
        await Promise.all(
          largeItems.map((item, i) =>
            storageAdapter.storeItem(item, `large.namespace.item${i}`)
          )
        );
        const storeTime = Date.now() - storeStart;

        expect(storeTime).toBeLessThan(30000); // Should complete within 30 seconds

        // Retrieve random items
        const randomIndices = [0, 1000, 5000, 9999];
        const retrieveStart = Date.now();
        const retrieved = await Promise.all(
          randomIndices.map(i => storageAdapter.getItem(`large.namespace.item${i}`))
        );
        const retrieveTime = Date.now() - retrieveStart;

        expect(retrieveTime).toBeLessThan(5000); // Should complete within 5 seconds

        retrieved.forEach((item, idx) => {
          const originalIndex = randomIndices[idx];
          expect(item?.id).toBe(`large-item-${originalIndex}`);
        });
      });

      it('should handle empty and null values in vault data', async () => {
        const edgeCaseItems = [
          {
            id: 'empty-content',
            content: '',
            createdAt: Date.now(),
            type: 'encrypted' as const,
          },
          {
            id: 'null-metadata',
            content: 'content',
            createdAt: Date.now(),
            type: 'encrypted' as const,
            metadata: null,
          },
          {
            id: 'empty-metadata',
            content: 'content',
            createdAt: Date.now(),
            type: 'encrypted' as const,
            metadata: {},
          },
          {
            id: 'undefined-factors',
            content: 'content',
            createdAt: Date.now(),
            type: 'encrypted' as const,
            metadata: { factors: undefined },
          },
        ];

        await Promise.all(
          edgeCaseItems.map((item, i) =>
            storageAdapter.storeItem(item, `edge.items.item${i}`)
          )
        );

        const retrieved = await Promise.all(
          edgeCaseItems.map((_, i) =>
            storageAdapter.getItem(`edge.items.item${i}`)
          )
        );

        retrieved.forEach((item, i) => {
          expect(item?.id).toBe(edgeCaseItems[i].id);
          expect(item?.content).toBe(edgeCaseItems[i].content);
        });
      });
    });

    describe('OPAQUE Protocol Edge Cases', () => {
      it('should handle extremely long passwords', async () => {
        const longPassword = 'a'.repeat(100000); // 100KB password

        mockOpaque.client.startRegistration.mockResolvedValue({
          clientRegistrationState: 'long-password-state',
          registrationRequest: 'long-password-request',
        });

        const result = await OpaqueClient.startRegistration(longPassword);
        expect(result.clientRegistrationState).toBe('long-password-state');
        expect(mockOpaque.client.startRegistration).toHaveBeenCalledWith({ password: longPassword });
      });

      it('should handle passwords with special characters', async () => {
        const specialPasswords = [
          'password\nwith\nnewlines',
          'password\twith\ttabs',
          'password\x00with\x00nulls',
          'password\u0000with\u0000unicode',
          '🚀password🔑with🌟emojis⭐',
          'password"with"quotes',
          "password'with'quotes",
          'password\\with\\backslashes',
          'password/with/slashes',
          'password?with?question&marks=and&equals',
        ];

        for (const password of specialPasswords) {
          mockOpaque.client.startRegistration.mockResolvedValueOnce({
            clientRegistrationState: `state-${password.length}`,
            registrationRequest: `request-${password.length}`,
          });

          const result = await OpaqueClient.startRegistration(password);
          expect(result).toBeDefined();
          expect(mockOpaque.client.startRegistration).toHaveBeenCalledWith({ password });
        }
      });

      it('should handle empty and null user identifiers', async () => {
        const edgeCases = ['', null, undefined];

        for (const userId of edgeCases) {
          mockOpaque.server.createRegistrationResponse.mockResolvedValueOnce({
            registrationResponse: `response-for-${String(userId)}`,
          });

          const result = await OpaqueServer.createRegistrationResponse(
            'server-setup',
            'registration-request',
            userId as any
          );

          expect(result.registrationResponse).toBe(`response-for-${String(userId)}`);
        }
      });
    });
  });

  describe('Resource Exhaustion Scenarios', () => {
    it('should handle memory pressure with many concurrent sessions', async () => {
      const numSessions = 10000;
      const user: User = {
        username: 'memory-user',
        opaque_record: 'memory-record',
        createdAt: 1000000000,
      };

      const sessionPromises = Array(numSessions).fill(null).map((_, i) => {
        (global.crypto.randomUUID as jest.Mock).mockReturnValueOnce(`memory-session-${i}`);
        return sessionManager.createSession({
          sessionKey: new Uint8Array([i % 256]),
          user: { ...user, username: `memory-user-${i}` },
        });
      });

      const startTime = Date.now();
      const sessionTokens = await Promise.all(sessionPromises);
      const endTime = Date.now();

      expect(sessionTokens).toHaveLength(numSessions);
      expect(sessionManager['activeSessions'].size).toBe(numSessions);
      expect(endTime - startTime).toBeLessThan(10000); // Should complete within 10 seconds

      // Validate a sample of sessions
      const sampleIndices = [0, 1000, 5000, 9999];
      const validations = sampleIndices.map(i =>
        sessionManager.validateSession(sessionTokens[i])
      );

      validations.forEach(validation => {
        expect(validation.isValid).toBe(true);
      });
    });

    it('should handle storage I/O pressure with many operations', async () => {
      const numOperations = 1000;
      const items = Array(numOperations).fill(null).map((_, i) => ({
        id: `io-item-${i}`,
        content: `io-content-${i}`.repeat(10), // Make content larger
        createdAt: Date.now(),
        type: 'encrypted' as const,
      }));

      const startTime = Date.now();

      // Concurrent store operations
      await Promise.all(
        items.map((item, i) =>
          storageAdapter.storeItem(item, `io.test.item${i}`)
        )
      );

      // Concurrent read operations
      const retrieved = await Promise.all(
        items.map((_, i) =>
          storageAdapter.getItem(`io.test.item${i}`)
        )
      );

      const endTime = Date.now();

      expect(retrieved).toHaveLength(numOperations);
      expect(endTime - startTime).toBeLessThan(30000); // Should complete within 30 seconds

      retrieved.forEach((item, i) => {
        expect(item?.id).toBe(`io-item-${i}`);
      });
    });
  });

  describe('Race Conditions and Concurrency', () => {
    it('should handle concurrent session creation and validation', async () => {
      const user: User = {
        username: 'race-user',
        opaque_record: 'race-record',
        createdAt: 1000000000,
      };

      const numOperations = 100;

      // Interleave session creation and validation
      const operations = Array(numOperations).fill(null).map(async (_, i) => {
        (global.crypto.randomUUID as jest.Mock).mockReturnValueOnce(`race-session-${i}`);

        const sessionToken = sessionManager.createSession({
          sessionKey: new Uint8Array([i % 256]),
          user,
        });

        // Immediately validate
        const validation = sessionManager.validateSession(sessionToken);

        // Small delay to increase chance of race conditions
        await new Promise(resolve => setImmediate(resolve));

        // Validate again
        const secondValidation = sessionManager.validateSession(sessionToken);

        return { token: sessionToken, first: validation, second: secondValidation };
      });

      const results = await Promise.all(operations);

      results.forEach(({ first, second }) => {
        expect(first.isValid).toBe(true);
        expect(second.isValid).toBe(true);
        expect(first.user).toEqual(user);
        expect(second.user).toEqual(user);
      });

      expect(sessionManager['activeSessions'].size).toBe(numOperations);
    });

    it('should handle concurrent storage operations', async () => {
      const numOperations = 200;
      const operations = Array(numOperations).fill(null).map(async (_, i) => {
        const item = {
          id: `race-item-${i}`,
          content: `race-content-${i}`,
          createdAt: Date.now(),
          type: 'encrypted' as const,
        };

        // Store
        await storageAdapter.storeItem(item, `race.test.item${i}`);

        // Immediately read
        const retrieved = await storageAdapter.getItem(`race.test.item${i}`);

        // Small delay
        await new Promise(resolve => setImmediate(resolve));

        // Read again
        const retrieved2 = await storageAdapter.getItem(`race.test.item${i}`);

        return { original: item, first: retrieved, second: retrieved2 };
      });

      const results = await Promise.all(operations);

      results.forEach(({ original, first, second }) => {
        expect(first).toEqual(original);
        expect(second).toEqual(original);
      });

      // Verify all items are stored
      const allItems = await storageAdapter.listItems('race');
      expect(allItems).toHaveLength(numOperations);
    });

    it('should handle session cleanup during concurrent operations', async () => {
      const user: User = {
        username: 'cleanup-race-user',
        opaque_record: 'cleanup-record',
        createdAt: 1000000000,
      };

      const numSessions = 50;

      // Create sessions with very short timeout
      const sessionTokens: string[] = [];
      for (let i = 0; i < numSessions; i++) {
        (global.crypto.randomUUID as jest.Mock).mockReturnValueOnce(`cleanup-session-${i}`);
        const token = sessionManager.createSession({
          sessionKey: new Uint8Array([i % 256]),
          user,
          timeout: 1000, // 1 second
        });
        sessionTokens.push(token);
      }

      expect(sessionManager['activeSessions'].size).toBe(numSessions);

      // Concurrent validation and cleanup operations
      const operations = sessionTokens.map(async (token) => {
        // Some operations validate
        const validation = sessionManager.validateSession(token);

        // Some operations trigger cleanup
        sessionManager.cleanupExpired();

        // Small delay to allow interleaving
        await new Promise(resolve => setImmediate(resolve));

        // Final validation
        const finalValidation = sessionManager.validateSession(token);

        return { validation, finalValidation };
      });

      // Set time to expire all sessions
      mockDateNow.mockReturnValue(1000000000 + 2000);

      const results = await Promise.all(operations);

      // All sessions should eventually be cleaned up
      results.forEach(({ validation, finalValidation }) => {
        // First validation might pass or fail depending on timing
        expect(finalValidation.isValid).toBe(false);
      });

      expect(sessionManager['activeSessions'].size).toBe(0);
    });
  });

  describe('Data Corruption and Recovery', () => {
    it('should handle corrupted session data', () => {
      const user: User = {
        username: 'corrupt-user',
        opaque_record: 'corrupt-record',
        createdAt: 1000000000,
      };

      const sessionToken = sessionManager.createSession({
        sessionKey: new Uint8Array([1, 2, 3]),
        user,
      });

      const session = sessionManager['activeSessions'].get(sessionToken)!;

      // Corrupt session data
      session.expiresAt = NaN;
      session.lastActivity = NaN;
      (session as any).sessionKey = null;
      (session as any).user = undefined;

      // Operations should handle corruption gracefully
      expect(() => sessionManager.validateSession(sessionToken)).not.toThrow();
      expect(() => sessionManager.invalidateSession(sessionToken)).not.toThrow();
      expect(() => sessionManager.cleanupExpired()).not.toThrow();
    });

    it('should handle corrupted vault data', async () => {
      // Start with valid data
      const validItem = {
        id: 'corrupt-test-item',
        content: 'corrupt-test-content',
        createdAt: Date.now(),
        type: 'encrypted' as const,
      };

      await storageAdapter.storeItem(validItem, 'corrupt.test.item');

      // Simulate vault data corruption
      mockFs.readFileSync.mockReturnValueOnce('corrupted json data { invalid');

      await expect(storageAdapter.getItem('corrupt.test.item')).rejects.toThrow();

      // Should recover after reset
      mockFs.existsSync.mockReturnValueOnce(false); // Simulate file deletion
      await storageAdapter.resetVaultData();

      const newVault = await storageAdapter.getVaultData();
      expect(newVault.items).toEqual({});
    });

    it('should handle partial storage failures', async () => {
      const items = Array(10).fill(null).map((_, i) => ({
        id: `partial-item-${i}`,
        content: `partial-content-${i}`,
        createdAt: Date.now(),
        type: 'encrypted' as const,
      }));

      // Make some writes fail
      let writeCount = 0;
      mockFs.writeFileSync.mockImplementation(() => {
        writeCount++;
        if (writeCount % 3 === 0) { // Every 3rd write fails
          throw new Error('Partial write failure');
        }
      });

      const results = await Promise.allSettled(
        items.map((item, i) =>
          storageAdapter.storeItem(item, `partial.test.item${i}`)
        )
      );

      const successful = results.filter(r => r.status === 'fulfilled').length;
      const failed = results.filter(r => r.status === 'rejected').length;

      expect(failed).toBeGreaterThan(0); // Some should fail
      expect(successful).toBeGreaterThan(0); // Some should succeed

      // List should return only successfully stored items
      const listed = await storageAdapter.listItems('partial');
      expect(listed.length).toBeLessThanOrEqual(successful);
    });
  });

  describe('Boundary Conditions', () => {
    it('should handle exactly maximum allowed values', () => {
      // Test with maximum safe integer timestamps
      const maxTime = Number.MAX_SAFE_INTEGER;
      mockDateNow.mockReturnValue(maxTime);

      const user: User = {
        username: 'max-time-user',
        opaque_record: 'max-record',
        createdAt: maxTime,
      };

      const sessionToken = sessionManager.createSession({
        sessionKey: new Uint8Array([1]),
        user,
      });

      const session = sessionManager['activeSessions'].get(sessionToken);
      expect(session?.createdAt).toBe(maxTime);
      expect(session?.expiresAt).toBe(maxTime + mockConfig.sessionTimeout);
    });

    it('should handle minimum allowed values', () => {
      const minTime = 0;
      mockDateNow.mockReturnValue(minTime);

      const user: User = {
        username: 'min-time-user',
        opaque_record: 'min-record',
        createdAt: minTime,
      };

      const sessionToken = sessionManager.createSession({
        sessionKey: new Uint8Array([1]),
        user,
      });

      const validation = sessionManager.validateSession(sessionToken);
      expect(validation.isValid).toBe(true);
    });

    it('should handle exactly boundary timeout values', () => {
      const user: User = {
        username: 'boundary-user',
        opaque_record: 'boundary-record',
        createdAt: 1000000000,
      };

      const boundaryTimeouts = [
        1, // Minimum positive timeout
        1000, // 1 second
        60 * 1000, // 1 minute
        60 * 60 * 1000, // 1 hour
        24 * 60 * 60 * 1000, // 1 day
        Number.MAX_SAFE_INTEGER - 1000000000, // Near maximum
      ];

      boundaryTimeouts.forEach(timeout => {
        (global.crypto.randomUUID as jest.Mock).mockReturnValueOnce(`boundary-session-${timeout}`);
        const sessionToken = sessionManager.createSession({
          sessionKey: new Uint8Array([1]),
          user,
          timeout,
        });

        const session = sessionManager['activeSessions'].get(sessionToken);
        expect(session?.expiresAt).toBe(1000000000 + timeout);
      });
    });

    it('should handle empty collections and maps', () => {
      // Test with empty session manager
      expect(sessionManager['activeSessions'].size).toBe(0);

      const validation = sessionManager.validateSession('nonexistent');
      expect(validation.isValid).toBe(false);

      sessionManager.invalidateSession('nonexistent'); // Should not throw
      sessionManager.cleanupExpired(); // Should not throw

      expect(sessionManager['activeSessions'].size).toBe(0);
    });
  });

  describe('Error Propagation and Handling', () => {
    it('should propagate and handle OPAQUE protocol errors', async () => {
      const errorCases = [
        { error: new Error('Invalid password'), operation: 'startRegistration' },
        { error: new Error('Server error'), operation: 'createRegistrationResponse' },
        { error: new Error('Network timeout'), operation: 'startLogin' },
        { error: new Error('Session expired'), operation: 'finishLogin' },
      ];

      for (const { error, operation } of errorCases) {
        mockOpaque.client[operation]?.mockRejectedValueOnce(error);
        mockOpaque.server[operation]?.mockRejectedValueOnce(error);

        // Test client operations
        if (mockOpaque.client[operation]) {
          await expect((OpaqueClient as any)[operation]('test')).rejects.toThrow(error.message);
        }

        // Test server operations
        if (mockOpaque.server[operation]) {
          await expect((OpaqueServer as any)[operation]('test')).rejects.toThrow(error.message);
        }
      }
    });

    it('should handle file system permission errors', async () => {
      const permissionErrors = [
        new Error('EACCES: permission denied'),
        new Error('ENOENT: no such file or directory'),
        new Error('ENOSPC: no space left on device'),
        new Error('EMFILE: too many open files'),
      ];

      for (const error of permissionErrors) {
        mockFs.writeFileSync.mockImplementationOnce(() => {
          throw error;
        });

        const item = {
          id: 'permission-test',
          content: 'permission-content',
          createdAt: Date.now(),
          type: 'encrypted' as const,
        };

        await expect(storageAdapter.storeItem(item, 'permission.test')).rejects.toThrow(error.message);
      }
    });

    it('should handle JSON parsing errors gracefully', async () => {
      const jsonErrors = [
        '{ invalid json',
        '{"incomplete": "json"',
        'null',
        'undefined',
        '',
        'not json at all',
      ];

      for (const invalidJson of jsonErrors) {
        mockFs.readFileSync.mockReturnValueOnce(invalidJson);

        await expect(storageAdapter.getVaultData()).rejects.toThrow();
      }
    });

    it('should handle network-like errors in OPAQUE operations', async () => {
      const networkErrors = [
        new Error('ECONNREFUSED'),
        new Error('ETIMEDOUT'),
        new Error('ENOTFOUND'),
        new Error('ECONNRESET'),
      ];

      for (const error of networkErrors) {
        mockOpaque.client.startRegistration.mockRejectedValueOnce(error);
        mockOpaque.server.createRegistrationResponse.mockRejectedValueOnce(error);

        await expect(OpaqueClient.startRegistration('password')).rejects.toThrow();
        await expect(OpaqueServer.createRegistrationResponse('setup', 'request', 'user')).rejects.toThrow();
      }
    });
  });

  describe('Performance Degradation Tests', () => {
    it('should maintain performance with increasing load', async () => {
      const loadLevels = [10, 100, 1000];

      for (const load of loadLevels) {
        const startTime = Date.now();

        // Create load sessions
        const sessionPromises = Array(load).fill(null).map((_, i) => {
          (global.crypto.randomUUID as jest.Mock).mockReturnValueOnce(`perf-session-${load}-${i}`);
          return sessionManager.createSession({
            sessionKey: new Uint8Array([i % 256]),
            user: {
              username: `perf-user-${load}-${i}`,
              opaque_record: `perf-record-${i}`,
              createdAt: 1000000000,
            },
          });
        });

        await Promise.all(sessionPromises);

        // Validate all sessions
        const validatePromises = Array(load).fill(null).map((_, i) =>
          sessionManager.validateSession(`perf-session-${load}-${i}`)
        );

        await Promise.all(validatePromises);

        const endTime = Date.now();
        const duration = endTime - startTime;

        // Performance should degrade gracefully (linear or near-linear)
        expect(duration).toBeLessThan(load * 10); // Rough performance expectation
        expect(sessionManager['activeSessions'].size).toBe(load);

        // Cleanup for next iteration
        sessionManager['activeSessions'].clear();
      }
    });

    it('should handle memory leaks in long-running scenarios', async () => {
      const initialSessionCount = sessionManager['activeSessions'].size;
      const iterations = 100;

      for (let i = 0; i < iterations; i++) {
        const user: User = {
          username: `leak-user-${i}`,
          opaque_record: `leak-record-${i}`,
          createdAt: 1000000000,
        };

        (global.crypto.randomUUID as jest.Mock).mockReturnValueOnce(`leak-session-${i}`);
        const sessionToken = sessionManager.createSession({
          sessionKey: new Uint8Array([i % 256]),
          user,
        });

        // Validate and immediately expire
        sessionManager.validateSession(sessionToken);
        mockDateNow.mockReturnValue(1000000000 + mockConfig.sessionTimeout + 1000);

        sessionManager.cleanupExpired();
      }

      // Should not accumulate sessions
      expect(sessionManager['activeSessions'].size).toBe(initialSessionCount);
    });
  });
});