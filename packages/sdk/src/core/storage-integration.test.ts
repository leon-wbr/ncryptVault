import { jest } from '@jest/globals';
import { JsonStorageAdapter, StorageService, VaultItem } from './storage';
import { User, VaultData } from '../types';
import * as fs from 'fs';

// Mock fs module with persistent storage simulation
const mockVaultStorage = new Map<string, string>();

jest.mock('fs', () => ({
  existsSync: jest.fn((filePath: string) => mockVaultStorage.has(filePath)),
  readFileSync: jest.fn((filePath: string, encoding: string) => {
    const data = mockVaultStorage.get(filePath);
    if (!data) {
      throw new Error(`ENOENT: no such file or directory, open '${filePath}'`);
    }
    return data;
  }),
  writeFileSync: jest.fn((filePath: string, data: string) => {
    mockVaultStorage.set(filePath, data);
  }),
  rmSync: jest.fn((filePath: string) => {
    mockVaultStorage.delete(filePath);
  }),
}));

// Mock @serenity-kit/opaque
jest.mock('@serenity-kit/opaque', () => ({
  ready: Promise.resolve(),
  server: {
    createSetup: jest.fn(),
  },
}));

const mockFs = fs as jest.Mocked<typeof fs>;
const mockOpaque = require('@serenity-kit/opaque');

describe('Storage Operations Integration Tests', () => {
  let storageAdapter: JsonStorageAdapter;
  let mockVaultData: VaultData;
  let mockUsers: User[];
  let mockItems: VaultItem[];

  beforeEach(() => {
    jest.clearAllMocks();
    mockVaultStorage.clear(); // Clear the persistent storage

    storageAdapter = new JsonStorageAdapter('./integration-vault.json');

    mockUsers = [
      {
        username: 'alice',
        opaque_record: 'alice-record-123',
        createdAt: Date.now(),
      },
      {
        username: 'bob',
        opaque_record: 'bob-record-456',
        createdAt: Date.now(),
      },
      {
        username: 'charlie',
        opaque_record: 'charlie-record-789',
        createdAt: Date.now(),
      },
    ];

    mockItems = [
      {
        id: 'password-item-1',
        content: 'encrypted-password-data-1',
        createdAt: Date.now(),
        type: 'encrypted',
        metadata: {
          user: 'alice',
          encryptionVersion: 2,
          factors: [
            {
              id: 'password-factor',
              content: 'encrypted-factor-data',
              createdAt: Date.now(),
              type: 'password',
            },
          ],
        },
      },
      {
        id: 'secret-item-2',
        content: 'encrypted-secret-data-2',
        createdAt: Date.now(),
        type: 'encrypted',
        metadata: {
          user: 'bob',
          encryptionVersion: 2,
        },
      },
      {
        id: 'api-key-item-3',
        content: 'encrypted-api-key-data-3',
        createdAt: Date.now(),
        type: 'encrypted',
        metadata: {
          user: 'charlie',
          encryptionVersion: 1,
        },
      },
    ];

    mockVaultData = {
      version: '1.0',
      items: {
        'alice.passwords.github': mockItems[0],
        'bob.secrets.api-keys': mockItems[1],
        'charlie.credentials.database': mockItems[2],
      },
      users: Object.fromEntries(mockUsers.map(user => [user.username, user])),
      sessions: {},
      server_state: { record: 'server-setup-123' },
      createdAt: new Date().toISOString(),
    };

    // Initialize the mock storage with test data
    mockVaultStorage.set('./integration-vault.json', JSON.stringify(mockVaultData));
    mockOpaque.server.createSetup.mockReturnValue('new-server-setup');
  });

  describe('Complete CRUD Operations Workflow', () => {
    it('should handle full CRUD lifecycle for vault items', async () => {
      // CREATE: Store new items
      const newItem1: VaultItem = {
        id: 'new-item-1',
        content: 'new-encrypted-content-1',
        createdAt: Date.now(),
        type: 'encrypted',
        metadata: { user: 'alice' },
      };

      const newItem2: VaultItem = {
        id: 'new-item-2',
        content: 'new-encrypted-content-2',
        createdAt: Date.now(),
        type: 'encrypted',
        metadata: { user: 'bob' },
      };

      await storageAdapter.storeItem(newItem1, 'alice.documents.newdoc');
      await storageAdapter.storeItem(newItem2, 'bob.files.secret');

      // READ: Retrieve items
      const retrieved1 = await storageAdapter.getItem('alice.documents.newdoc');
      const retrieved2 = await storageAdapter.getItem('bob.files.secret');

      expect(retrieved1).toEqual(newItem1);
      expect(retrieved2).toEqual(newItem2);

      // LIST: List items
      const aliceItems = await storageAdapter.listItems('alice');
      expect(aliceItems).toHaveLength(2); // Original + new
      expect(aliceItems.some(item => item.id === 'password-item-1')).toBe(true);
      expect(aliceItems.some(item => item.id === 'new-item-1')).toBe(true);

      const bobItems = await storageAdapter.listItems('bob');
      expect(bobItems).toHaveLength(2); // Original + new
      expect(bobItems.some(item => item.id === 'secret-item-2')).toBe(true);
      expect(bobItems.some(item => item.id === 'new-item-2')).toBe(true);

      // UPDATE: Update existing item (simulate by overwriting)
      const updatedItem1 = {
        ...newItem1,
        content: 'updated-encrypted-content-1',
        metadata: { ...newItem1.metadata, encryptionVersion: 2 },
      };

      await storageAdapter.storeItem(updatedItem1, 'alice.documents.newdoc');

      const retrievedUpdated = await storageAdapter.getItem('alice.documents.newdoc');
      expect(retrievedUpdated?.content).toBe('updated-encrypted-content-1');

      // DELETE: Delete items
      await storageAdapter.deleteItem('alice.documents.newdoc');
      await storageAdapter.deleteItem('bob.files.secret');

      const deleted1 = await storageAdapter.getItem('alice.documents.newdoc');
      const deleted2 = await storageAdapter.getItem('bob.files.secret');

      expect(deleted1).toBeNull();
      expect(deleted2).toBeNull();

      // Verify final state
      const finalAliceItems = await storageAdapter.listItems('alice');
      expect(finalAliceItems).toHaveLength(1); // Only original remains
      expect(finalAliceItems[0].id).toBe('password-item-1');

      const finalBobItems = await storageAdapter.listItems('bob');
      expect(finalBobItems).toHaveLength(1); // Only original remains
      expect(finalBobItems[0].id).toBe('secret-item-2');
    });

    it('should handle complex nested key structures', async () => {
      const complexItems = [
        {
          id: 'level1-item',
          content: 'content1',
          createdAt: Date.now(),
          type: 'encrypted' as const,
        },
        {
          id: 'level2-item',
          content: 'content2',
          createdAt: Date.now(),
          type: 'encrypted' as const,
        },
        {
          id: 'level3-item',
          content: 'content3',
          createdAt: Date.now(),
          type: 'encrypted' as const,
        },
      ];

      // Store items at different nesting levels
      await storageAdapter.storeItem(complexItems[0], 'org.team.project');
      await storageAdapter.storeItem(complexItems[1], 'org.team.project.secrets');
      await storageAdapter.storeItem(complexItems[2], 'org.team.project.secrets.api-keys');

      // Retrieve specific items
      const item1 = await storageAdapter.getItem('org.team.project');
      const item2 = await storageAdapter.getItem('org.team.project.secrets');
      const item3 = await storageAdapter.getItem('org.team.project.secrets.api-keys');

      expect(item1?.id).toBe('level1-item');
      expect(item2?.id).toBe('level2-item');
      expect(item3?.id).toBe('level3-item');

      // List at different levels
      const orgItems = await storageAdapter.listItems('org');
      expect(orgItems).toHaveLength(3);

      const teamItems = await storageAdapter.listItems('org.team');
      expect(teamItems).toHaveLength(3);

      const projectItems = await storageAdapter.listItems('org.team.project');
      expect(projectItems).toHaveLength(2); // secrets and api-keys level

      const secretsItems = await storageAdapter.listItems('org.team.project.secrets');
      expect(secretsItems).toHaveLength(1); // only api-keys
      expect(secretsItems[0].id).toBe('level3-item');
    });
  });

  describe('Multi-User Storage Operations', () => {
    it('should isolate user data correctly', async () => {
      // Each user stores items in their namespace
      const userItems = mockUsers.map(user => ({
        id: `${user.username}-personal-item`,
        content: `encrypted-personal-data-for-${user.username}`,
        createdAt: Date.now(),
        type: 'encrypted' as const,
        metadata: { user: user.username },
      }));

      // Store items for each user
      await Promise.all(
        userItems.map((item, index) =>
          storageAdapter.storeItem(item, `${mockUsers[index].username}.personal.${item.id}`)
        )
      );

      // Verify each user can only see their own items
      for (const user of mockUsers) {
        const userList = await storageAdapter.listItems(user.username);
        const personalItems = userList.filter(item =>
          item.metadata?.user === user.username
        );

        expect(personalItems).toHaveLength(1);
        expect(personalItems[0].id).toBe(`${user.username}-personal-item`);
        expect(personalItems[0].metadata?.user).toBe(user.username);
      }

      // Cross-user access should not be possible through listing
      const aliceItems = await storageAdapter.listItems('alice');
      const bobItemsInAliceSpace = aliceItems.filter(item =>
        item.metadata?.user === 'bob'
      );
      expect(bobItemsInAliceSpace).toHaveLength(0);
    });

    it('should handle shared resources correctly', async () => {
      // Create shared items
      const sharedItem: VaultItem = {
        id: 'shared-resource',
        content: 'encrypted-shared-data',
        createdAt: Date.now(),
        type: 'encrypted',
        metadata: {
          user: 'shared',
          factors: [
            {
              id: 'shared-access',
              content: 'shared-access-factor',
              createdAt: Date.now(),
              type: 'recovery_code',
            },
          ],
        },
      };

      await storageAdapter.storeItem(sharedItem, 'shared.resources.common');

      // All users should be able to access shared items
      for (const user of mockUsers) {
        const sharedList = await storageAdapter.listItems('shared');
        expect(sharedList).toHaveLength(1);
        expect(sharedList[0].id).toBe('shared-resource');
        expect(sharedList[0].metadata?.user).toBe('shared');
      }

      // Individual access
      const retrieved = await storageAdapter.getItem('shared.resources.common');
      expect(retrieved).toEqual(sharedItem);
    });
  });

  describe('Storage Performance and Scalability', () => {
    it('should handle large number of items efficiently', async () => {
      const numItems = 1000;
      const largeItems: VaultItem[] = [];

      // Create many items
      for (let i = 0; i < numItems; i++) {
        largeItems.push({
          id: `bulk-item-${i}`,
          content: `encrypted-bulk-content-${i}`,
          createdAt: Date.now(),
          type: 'encrypted',
          metadata: { user: 'bulk-user' },
        });
      }

      // Store all items
      const storeStart = Date.now();
      await Promise.all(
        largeItems.map((item, index) =>
          storageAdapter.storeItem(item, `bulk.items.item${index}`)
        )
      );
      const storeTime = Date.now() - storeStart;

      expect(storeTime).toBeLessThan(5000); // Should complete within 5 seconds

      // List all items
      const listStart = Date.now();
      const allItems = await storageAdapter.listItems('bulk');
      const listTime = Date.now() - listStart;

      expect(allItems).toHaveLength(numItems);
      expect(listTime).toBeLessThan(2000); // Should complete within 2 seconds

      // Random access test
      const randomIndices = [0, 100, 500, 999];
      const accessStart = Date.now();
      await Promise.all(
        randomIndices.map(index =>
          storageAdapter.getItem(`bulk.items.item${index}`)
        )
      );
      const accessTime = Date.now() - accessStart;

      expect(accessTime).toBeLessThan(1000); // Should complete within 1 second
    });

    it('should handle concurrent storage operations', async () => {
      const concurrentItems = Array(50).fill(null).map((_, i) => ({
        id: `concurrent-item-${i}`,
        content: `concurrent-content-${i}`,
        createdAt: Date.now(),
        type: 'encrypted' as const,
        metadata: { user: 'concurrent-user' },
      }));

      // Perform concurrent store operations
      await Promise.all(
        concurrentItems.map((item, i) =>
          storageAdapter.storeItem(item, `concurrent.test.item${i}`)
        )
      );

      // Perform concurrent read operations
      const retrieved = await Promise.all(
        concurrentItems.map((_, i) =>
          storageAdapter.getItem(`concurrent.test.item${i}`)
        )
      );

      retrieved.forEach((item, i) => {
        expect(item?.id).toBe(`concurrent-item-${i}`);
        expect(item?.content).toBe(`concurrent-content-${i}`);
      });

      // List all concurrent items
      const listed = await storageAdapter.listItems('concurrent');
      expect(listed).toHaveLength(50);
    });
  });

  describe('Storage Error Handling and Recovery', () => {
    it('should handle file system errors during operations', async () => {
      const item: VaultItem = {
        id: 'error-test-item',
        content: 'error-test-content',
        createdAt: Date.now(),
        type: 'encrypted',
      };

      // Simulate write error
      mockFs.writeFileSync.mockImplementation(() => {
        throw new Error('Disk write failed');
      });

      await expect(storageAdapter.storeItem(item, 'error.test')).rejects.toThrow('Disk write failed');

      // Simulate read error
      mockFs.readFileSync.mockImplementation(() => {
        throw new Error('Disk read failed');
      });

      await expect(storageAdapter.getItem('any.key')).rejects.toThrow('Disk read failed');
      await expect(storageAdapter.listItems()).rejects.toThrow('Disk read failed');
    });

    it('should handle corrupted vault data gracefully', async () => {
      // Simulate corrupted JSON
      mockFs.readFileSync.mockReturnValueOnce('corrupted json data { invalid');

      await expect(storageAdapter.getVaultData()).rejects.toThrow();

      // Should recover with reset
      mockFs.existsSync.mockReturnValue(false); // Simulate file doesn't exist
      const resetData = await storageAdapter.resetVaultData();

      expect(resetData).toBeUndefined(); // resetVaultData returns void

      // New vault should be created
      const newVault = await storageAdapter.getVaultData();
      expect(newVault.version).toBe('1.0');
      expect(newVault.server_state.record).toBe('new-server-setup');
    });

    it('should handle partial write failures', async () => {
      const item1: VaultItem = {
        id: 'partial-1',
        content: 'content-1',
        createdAt: Date.now(),
        type: 'encrypted',
      };

      const item2: VaultItem = {
        id: 'partial-2',
        content: 'content-2',
        createdAt: Date.now(),
        type: 'encrypted',
      };

      // First write succeeds
      await storageAdapter.storeItem(item1, 'partial.test1');

      // Second write fails
      mockFs.writeFileSync.mockImplementationOnce(() => {
        throw new Error('Partial write failure');
      });

      await expect(storageAdapter.storeItem(item2, 'partial.test2')).rejects.toThrow('Partial write failure');

      // First item should still exist
      const retrieved1 = await storageAdapter.getItem('partial.test1');
      expect(retrieved1).toEqual(item1);

      // Second item should not exist
      const retrieved2 = await storageAdapter.getItem('partial.test2');
      expect(retrieved2).toBeNull();
    });
  });

  describe('Storage Backup and Recovery', () => {
    it('should support vault data export/import workflow', async () => {
      // Add some test data
      const exportItem: VaultItem = {
        id: 'export-test-item',
        content: 'export-test-content',
        createdAt: Date.now(),
        type: 'encrypted',
        metadata: { user: 'export-user' },
      };

      await storageAdapter.storeItem(exportItem, 'export.test.item');

      // Export vault data
      const exportedData = await storageAdapter.getVaultData();

      // Create new storage adapter (simulating recovery)
      const recoveryAdapter = new JsonStorageAdapter('./recovery-vault.json');

      // Mock empty vault for recovery
      mockVaultStorage.delete('./recovery-vault.json');
      mockVaultStorage.set('./recovery-vault.json', JSON.stringify({
        version: '1.0',
        items: {},
        users: {},
        sessions: {},
        server_state: { record: 'recovery-server-setup' },
        createdAt: new Date().toISOString(),
      }));

      // Import data
      await recoveryAdapter.saveVaultData(exportedData);

      // Verify recovery
      const recoveredData = await recoveryAdapter.getVaultData();
      expect(recoveredData.items['export.test.item']).toEqual(exportItem);
      expect(recoveredData.users).toEqual(exportedData.users);
    });

    it('should handle vault reset and data migration', async () => {
      // Populate vault with data
      const resetItems = Array(10).fill(null).map((_, i) => ({
        id: `reset-item-${i}`,
        content: `reset-content-${i}`,
        createdAt: Date.now(),
        type: 'encrypted' as const,
        metadata: { user: 'reset-user' },
      }));

      await Promise.all(
        resetItems.map((item, i) =>
          storageAdapter.storeItem(item, `reset.data.item${i}`)
        )
      );

      // Verify data exists
      const beforeReset = await storageAdapter.listItems('reset');
      expect(beforeReset).toHaveLength(10);

      // Reset vault
      await storageAdapter.resetVaultData();

      // Verify vault is empty (new vault created)
      const afterReset = await storageAdapter.getVaultData();
      expect(Object.keys(afterReset.items)).toHaveLength(0);
      expect(Object.keys(afterReset.users)).toHaveLength(0);

      // New server setup should be generated
      expect(afterReset.server_state.record).toBe('new-server-setup');
    });
  });

  describe('Storage Service Integration', () => {
    let storageService: StorageService;

    beforeEach(() => {
      storageService = new StorageService(storageAdapter);
    });

    it('should integrate StorageService with JsonStorageAdapter', async () => {
      const serviceItem: VaultItem = {
        id: 'service-item',
        content: 'service-content',
        createdAt: Date.now(),
        type: 'encrypted',
        metadata: { user: 'service-user' },
      };

      // Use StorageService to store item
      await StorageService.storeItem(serviceItem, 'service.test.item');

      // Retrieve via adapter
      const retrieved = await storageAdapter.getItem('service.test.item');
      expect(retrieved).toEqual(serviceItem);

      // List via service
      const listed = await StorageService.listItems('service');
      expect(listed).toHaveLength(1);
      expect(listed[0]).toEqual(serviceItem);

      // Delete via service
      await StorageService.deleteItem('service.test.item');

      // Verify deletion
      const deleted = await storageAdapter.getItem('service.test.item');
      expect(deleted).toBeNull();
    });

    it('should handle template-based key operations', async () => {
      const templateItem: VaultItem = {
        id: 'template-item',
        content: 'template-content',
        createdAt: Date.now(),
        type: 'encrypted',
      };

      // Use template key
      const keyTemplate = { template: '{user}.templates.{itemId}', variables: { user: 'alice', itemId: 'doc1' } };

      await StorageService.storeItem(templateItem, keyTemplate);

      // Retrieve with template
      const retrieved = await StorageService.getItem(keyTemplate);
      expect(retrieved).toEqual(templateItem);

      // List with template
      const listed = await StorageService.listItems({ template: '{user}.templates', variables: { user: 'alice' } });
      expect(listed).toHaveLength(1);
    });
  });

  describe('Storage Security and Integrity', () => {
    it('should prevent unauthorized access patterns', async () => {
      // Create items with different user permissions
      const secureItems = [
        {
          id: 'public-item',
          content: 'public-content',
          createdAt: Date.now(),
          type: 'encrypted' as const,
          metadata: { user: 'public' },
        },
        {
          id: 'private-item-alice',
          content: 'private-content-alice',
          createdAt: Date.now(),
          type: 'encrypted' as const,
          metadata: { user: 'alice', factors: [] },
        },
        {
          id: 'private-item-bob',
          content: 'private-content-bob',
          createdAt: Date.now(),
          type: 'encrypted' as const,
          metadata: { user: 'bob', factors: [] },
        },
      ];

      await Promise.all([
        storageAdapter.storeItem(secureItems[0], 'public.shared.item'),
        storageAdapter.storeItem(secureItems[1], 'alice.private.secret'),
        storageAdapter.storeItem(secureItems[2], 'bob.private.secret'),
      ]);

      // Alice should see public and her private items
      const aliceItems = await storageAdapter.listItems('alice');
      expect(aliceItems).toHaveLength(1);
      expect(aliceItems[0].metadata?.user).toBe('alice');

      // Bob should see public and his private items
      const bobItems = await storageAdapter.listItems('bob');
      expect(bobItems).toHaveLength(1);
      expect(bobItems[0].metadata?.user).toBe('bob');

      // Public items should be accessible to all
      const publicItems = await storageAdapter.listItems('public');
      expect(publicItems).toHaveLength(1);
      expect(publicItems[0].metadata?.user).toBe('public');
    });

    it('should handle item metadata integrity', async () => {
      const metadataItem: VaultItem = {
        id: 'metadata-test',
        content: 'metadata-content',
        createdAt: Date.now(),
        type: 'encrypted',
        metadata: {
          user: 'metadata-user',
          encryptionVersion: 2,
          factors: [
            {
              id: 'factor1',
              content: 'factor-content-1',
              createdAt: Date.now(),
              type: 'password',
            },
            {
              id: 'factor2',
              content: 'factor-content-2',
              createdAt: Date.now(),
              type: 'recovery_code',
            },
          ],
        },
      };

      await storageAdapter.storeItem(metadataItem, 'metadata.test.item');

      const retrieved = await storageAdapter.getItem('metadata.test.item');
      expect(retrieved?.metadata).toEqual(metadataItem.metadata);
      expect(retrieved?.metadata?.factors).toHaveLength(2);
      expect(retrieved?.metadata?.factors?.[0].type).toBe('password');
      expect(retrieved?.metadata?.factors?.[1].type).toBe('recovery_code');
    });
  });
});