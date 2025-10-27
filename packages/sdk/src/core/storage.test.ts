import { jest } from '@jest/globals';
import * as fs from 'fs';
import { JsonStorageAdapter, StorageService, VaultItem, VaultData } from './storage';
import { User } from '../types';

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

describe('JsonStorageAdapter', () => {
  let adapter: JsonStorageAdapter;
  let mockVaultData: VaultData;

  beforeEach(() => {
    jest.clearAllMocks();
    mockVaultStorage.clear(); // Clear the persistent storage

    adapter = new JsonStorageAdapter('./test-vault.json');

    mockVaultData = {
      version: '1.0',
      items: {
        'item1': {
          id: 'item1',
          content: 'encrypted-content-1',
          createdAt: Date.now(),
          type: 'encrypted',
        },
        'item2': {
          id: 'item2',
          content: 'encrypted-content-2',
          createdAt: Date.now(),
          type: 'encrypted',
          metadata: {
            user: 'testuser',
            encryptionVersion: 2,
          },
        },
      },
      users: {
        'user1': {
          username: 'user1',
          opaque_record: 'record1',
          createdAt: Date.now(),
        },
      },
      sessions: {},
      server_state: { record: 'server-record-123' },
      createdAt: new Date().toISOString(),
    };

    // Initialize the mock storage with test data
    mockVaultStorage.set('./test-vault.json', JSON.stringify(mockVaultData));
    mockOpaque.server.createSetup.mockReturnValue('new-server-setup');
  });

  describe('constructor', () => {
    it('should initialize with default file path', () => {
      const defaultAdapter = new JsonStorageAdapter();
      expect(defaultAdapter['filePath']).toBe('./vault.json');
    });

    it('should initialize with custom file path', () => {
      expect(adapter['filePath']).toBe('./test-vault.json');
    });
  });

  describe('loadVault', () => {
    it('should load existing vault data', async () => {
      mockFs.existsSync.mockReturnValue(true);
      mockFs.readFileSync.mockReturnValue(JSON.stringify(mockVaultData));

      const result = await adapter['loadVault']();

      expect(result).toEqual(mockVaultData);
      expect(mockFs.existsSync).toHaveBeenCalledWith('./test-vault.json');
      expect(mockFs.readFileSync).toHaveBeenCalledWith('./test-vault.json', 'utf8');
    });

    it('should create new vault when file does not exist', async () => {
      // Remove the file from mock storage
      mockVaultStorage.delete('./test-vault.json');

      const result = await adapter['loadVault']();

      expect(mockOpaque.server.createSetup).toHaveBeenCalled();
      expect(mockVaultStorage.has('./test-vault.json')).toBe(true);

      const writtenData = JSON.parse(mockVaultStorage.get('./test-vault.json')!);
      expect(writtenData.version).toBe('1.0');
      expect(writtenData.server_state.record).toBe('new-server-setup');
      expect(result.server_state.record).toBe('new-server-setup');
    });

    it('should handle JSON parse errors', async () => {
      // Set invalid JSON in mock storage
      mockVaultStorage.set('./test-vault.json', 'invalid json');

      await expect(adapter['loadVault']()).rejects.toThrow('Unexpected token');
    });

    it('should handle file system errors during read', async () => {
      // Mock the readFileSync to throw an error
      mockFs.readFileSync.mockImplementationOnce(() => {
        throw new Error('File system error');
      });

      await expect(adapter['loadVault']()).rejects.toThrow('File system error');
    });
  });

  describe('saveVault', () => {
    it('should save vault data to file', async () => {
      await adapter['saveVault'](mockVaultData);

      expect(mockVaultStorage.get('./test-vault.json')).toBe(JSON.stringify(mockVaultData, null, 2));
    });

    it('should handle file system errors during write', async () => {
      // Mock the writeFileSync to throw an error
      mockFs.writeFileSync.mockImplementationOnce(() => {
        throw new Error('Write error');
      });

      await expect(adapter['saveVault'](mockVaultData)).rejects.toThrow('Write error');
    });
  });

  describe('resetVaultData', () => {
    it('should remove existing vault file and create new one', async () => {
      await adapter.resetVaultData();

      expect(mockVaultStorage.has('./test-vault.json')).toBe(true); // File should exist after reset
      expect(mockOpaque.server.createSetup).toHaveBeenCalled();

      const resetData = JSON.parse(mockVaultStorage.get('./test-vault.json')!);
      expect(resetData.server_state.record).toBe('new-server-setup');
    });

    it('should handle non-existent file during reset', async () => {
      // Remove the file from mock storage
      mockVaultStorage.delete('./test-vault.json');

      await adapter.resetVaultData();

      expect(mockVaultStorage.has('./test-vault.json')).toBe(true); // File should be created
      expect(mockOpaque.server.createSetup).toHaveBeenCalled();
    });
  });

  describe('getVaultData', () => {
    it('should return vault data', async () => {
      const result = await adapter.getVaultData();
      expect(result).toEqual(mockVaultData);
    });
  });

  describe('saveVaultData', () => {
    it('should save vault data', async () => {
      await adapter.saveVaultData(mockVaultData);
      expect(mockFs.writeFileSync).toHaveBeenCalled();
    });
  });

  describe('setNestedKey', () => {
    it('should set value at top level', () => {
      const obj: any = {};
      adapter['setNestedKey'](obj, 'key1', 'value1');
      expect(obj.key1).toBe('value1');
    });

    it('should set value at nested level', () => {
      const obj: any = {};
      adapter['setNestedKey'](obj, 'a.b.c', 'value');
      expect(obj.a.b.c).toBe('value');
    });

    it('should create intermediate objects', () => {
      const obj: any = {};
      adapter['setNestedKey'](obj, 'x.y.z', 42);
      expect(obj.x.y.z).toBe(42);
      expect(typeof obj.x).toBe('object');
      expect(typeof obj.x.y).toBe('object');
    });

    it('should handle numeric keys', () => {
      const obj: any = {};
      adapter['setNestedKey'](obj, 'items.0.name', 'first');
      expect(obj.items[0].name).toBe('first');
    });
  });

  describe('getNestedKey', () => {
    const testObj = {
      a: {
        b: {
          c: 'value',
          d: [1, 2, 3],
        },
      },
      simple: 'simple-value',
    };

    it('should get value at top level', () => {
      const result = adapter['getNestedKey'](testObj, 'simple');
      expect(result).toBe('simple-value');
    });

    it('should get nested value', () => {
      const result = adapter['getNestedKey'](testObj, 'a.b.c');
      expect(result).toBe('value');
    });

    it('should get array element', () => {
      const result = adapter['getNestedKey'](testObj, 'a.b.d.1');
      expect(result).toBe(2);
    });

    it('should return undefined for non-existent path', () => {
      const result = adapter['getNestedKey'](testObj, 'non.existent.path');
      expect(result).toBeUndefined();
    });

    it('should return undefined for null/undefined parent', () => {
      const result = adapter['getNestedKey'](testObj, 'a.nonexistent.c');
      expect(result).toBeUndefined();
    });
  });

  describe('deleteNestedKey', () => {
    it('should delete top level key', () => {
      const obj = { a: 1, b: 2 };
      adapter['deleteNestedKey'](obj, 'a');
      expect(obj).toEqual({ b: 2 });
    });

    it('should delete nested key', () => {
      const obj = { a: { b: { c: 1, d: 2 } } };
      adapter['deleteNestedKey'](obj, 'a.b.c');
      expect(obj).toEqual({ a: { b: { d: 2 } } });
    });

    it('should handle non-existent path', () => {
      const obj = { a: 1 };
      adapter['deleteNestedKey'](obj, 'non.existent');
      expect(obj).toEqual({ a: 1 });
    });

    it('should handle undefined keys', () => {
      const obj = { a: { b: 1 } };
      adapter['deleteNestedKey'](obj, 'a.undefined');
      expect(obj).toEqual({ a: { b: 1 } });
    });
  });

  describe('storeItem', () => {
    it('should store item at specified key', async () => {
      const item: VaultItem = {
        id: 'test-item',
        content: 'test-content',
        createdAt: Date.now(),
        type: 'encrypted',
      };

      await adapter.storeItem(item, 'test.key');

      const writtenData = JSON.parse(mockVaultStorage.get('./test-vault.json')!);
      expect(writtenData.items['test.key']).toEqual(item);
    });

    it('should store item with nested key path', async () => {
      const item: VaultItem = {
        id: 'nested-item',
        content: 'nested-content',
        createdAt: Date.now(),
        type: 'encrypted',
      };

      await adapter.storeItem(item, 'folder.subfolder.item');

      const writtenData = JSON.parse(mockVaultStorage.get('./test-vault.json')!);
      expect(writtenData.items.folder.subfolder.item).toEqual(item);
    });
  });

  describe('getItem', () => {
    it('should retrieve existing item', async () => {
      const result = await adapter.getItem('item1');
      expect(result).toEqual(mockVaultData.items.item1);
    });

    it('should return null for non-existent item', async () => {
      const result = await adapter.getItem('nonexistent');
      expect(result).toBeNull();
    });

    it('should retrieve nested item', async () => {
      const nestedItem: VaultItem = {
        id: 'nested',
        content: 'nested-content',
        createdAt: Date.now(),
        type: 'encrypted',
      };

      // Add nested item to mock data
      mockVaultData.items['folder.nested'] = nestedItem;
      mockVaultStorage.set('./test-vault.json', JSON.stringify(mockVaultData));

      const result = await adapter.getItem('folder.nested');
      expect(result).toEqual(nestedItem);
    });
  });

  describe('listItems', () => {
    it('should list all items when no path specified', async () => {
      const result = await adapter.listItems();

      expect(result).toHaveLength(2);
      expect(result).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: 'item1' }),
          expect.objectContaining({ id: 'item2' }),
        ])
      );
    });

    it('should list items under specific path', async () => {
      // Add nested items
      mockVaultData.items['folder.item1'] = {
        id: 'folder.item1',
        content: 'folder-content-1',
        createdAt: Date.now(),
        type: 'encrypted',
      };
      mockVaultData.items['folder.item2'] = {
        id: 'folder.item2',
        content: 'folder-content-2',
        createdAt: Date.now(),
        type: 'encrypted',
      };
      mockVaultData.items['other.item'] = {
        id: 'other.item',
        content: 'other-content',
        createdAt: Date.now(),
        type: 'encrypted',
      };

      mockVaultStorage.set('./test-vault.json', JSON.stringify(mockVaultData));

      const result = await adapter.listItems('folder');

      expect(result).toHaveLength(2);
      expect(result.every(item => item.id.startsWith('folder.'))).toBe(true);
    });

    it('should return empty array for non-existent path', async () => {
      const result = await adapter.listItems('nonexistent');
      expect(result).toEqual([]);
    });

    it('should handle complex nested structures', async () => {
      mockVaultData.items['a.b.c.item1'] = {
        id: 'a.b.c.item1',
        content: 'deep-content',
        createdAt: Date.now(),
        type: 'encrypted',
      };
      mockVaultData.items['a.b.d.item2'] = {
        id: 'a.b.d.item2',
        content: 'deep-content-2',
        createdAt: Date.now(),
        type: 'encrypted',
      };

      mockVaultStorage.set('./test-vault.json', JSON.stringify(mockVaultData));

      const result = await adapter.listItems('a.b');

      expect(result).toHaveLength(2);
      expect(result.every(item => item.id.startsWith('a.b.'))).toBe(true);
    });
  });

  describe('deleteItem', () => {
    it('should delete existing item', async () => {
      await adapter.deleteItem('item1');

      const writtenData = JSON.parse(mockVaultStorage.get('./test-vault.json')!);
      expect(writtenData.items.item1).toBeUndefined();
      expect(writtenData.items.item2).toBeDefined();
    });

    it('should handle deleting non-existent item', async () => {
      await adapter.deleteItem('nonexistent');

      const writtenData = JSON.parse(mockVaultStorage.get('./test-vault.json')!);
      expect(Object.keys(writtenData.items)).toHaveLength(2);
    });

    it('should delete nested item', async () => {
      mockVaultData.items['folder.nested'] = {
        id: 'folder.nested',
        content: 'nested-content',
        createdAt: Date.now(),
        type: 'encrypted',
      };
      mockVaultStorage.set('./test-vault.json', JSON.stringify(mockVaultData));

      await adapter.deleteItem('folder.nested');

      const writtenData = JSON.parse(mockVaultStorage.get('./test-vault.json')!);
      expect(writtenData.items['folder.nested']).toBeUndefined();
    });
  });
});

describe('StorageService', () => {
  let mockAdapter: jest.Mocked<JsonStorageAdapter>;

  beforeEach(() => {
    jest.clearAllMocks();
    mockVaultStorage.clear(); // Clear the persistent storage

    // Create a proper mock adapter with all methods as jest functions
    mockAdapter = jest.mocked(new JsonStorageAdapter('./service-test-vault.json'));

    StorageService['adapter'] = mockAdapter;
  });

  describe('constructor', () => {
    it('should initialize with provided adapter', () => {
      const service = new StorageService(mockAdapter);
      expect(StorageService['adapter']).toBe(mockAdapter);
    });

    it('should initialize with default adapter when none provided', () => {
      const service = new StorageService();
      expect(StorageService['adapter']).toBeInstanceOf(JsonStorageAdapter);
    });
  });

  describe('getAdapter', () => {
    it('should return the current adapter', () => {
      const adapter = StorageService['getAdapter']();
      expect(adapter).toBe(mockAdapter);
    });
  });

  describe('storeItem', () => {
    it('should delegate to adapter storeItem', async () => {
      const item: VaultItem = {
        id: 'test',
        content: 'content',
        createdAt: Date.now(),
        type: 'encrypted',
      };

      await StorageService.storeItem(item, 'test.key');

      expect(mockAdapter.storeItem).toHaveBeenCalledWith(item, 'test.key');
    });

    it('should handle template key objects', async () => {
      const item: VaultItem = {
        id: 'test',
        content: 'content',
        createdAt: Date.now(),
        type: 'encrypted',
      };

      const keyTemplate = { template: 'user.{userId}.item', variables: { userId: '123' } };

      mockAdapter.storeItem.mockResolvedValue();

      await StorageService.storeItem(item, keyTemplate);

      expect(mockAdapter.storeItem).toHaveBeenCalledWith(item, keyTemplate as any);
    });
  });

  describe('getItem', () => {
    it('should delegate to adapter getItem', async () => {
      const item: VaultItem = {
        id: 'test',
        content: 'content',
        createdAt: Date.now(),
        type: 'encrypted',
      };

      mockAdapter.getItem.mockResolvedValue(item);

      const result = await StorageService.getItem('test.key');

      expect(mockAdapter.getItem).toHaveBeenCalledWith('test.key');
      expect(result).toEqual(item);
    });

    it('should handle template key objects', async () => {
      const keyTemplate = { template: 'user.{userId}', variables: { userId: '123' } };

      mockAdapter.getItem.mockResolvedValue(null);

      const result = await StorageService.getItem(keyTemplate);

      expect(mockAdapter.getItem).toHaveBeenCalledWith(keyTemplate as any);
      expect(result).toBeNull();
    });
  });

  describe('listItems', () => {
    it('should delegate to adapter listItems', async () => {
      const items: VaultItem[] = [
        {
          id: 'item1',
          content: 'content1',
          createdAt: Date.now(),
          type: 'encrypted',
        },
      ];

      mockAdapter.listItems.mockResolvedValue(items);

      const result = await StorageService.listItems('folder');

      expect(mockAdapter.listItems).toHaveBeenCalledWith('folder');
      expect(result).toEqual(items);
    });

    it('should handle template path objects', async () => {
      const pathTemplate = { template: 'user.{userId}', variables: { userId: '123' } };

      mockAdapter.listItems.mockResolvedValue([]);

      const result = await StorageService.listItems(pathTemplate);

      expect(mockAdapter.listItems).toHaveBeenCalledWith(pathTemplate as any);
      expect(result).toEqual([]);
    });
  });

  describe('deleteItem', () => {
    it('should delegate to adapter deleteItem', async () => {
      mockAdapter.deleteItem.mockResolvedValue();

      await StorageService.deleteItem('test.key');

      expect(mockAdapter.deleteItem).toHaveBeenCalledWith('test.key');
    });

    it('should handle template key objects', async () => {
      const keyTemplate = { template: 'user.{userId}.item', variables: { userId: '123' } };

      mockAdapter.deleteItem.mockResolvedValue();

      await StorageService.deleteItem(keyTemplate);

      expect(mockAdapter.deleteItem).toHaveBeenCalledWith(keyTemplate as any);
    });
  });

  describe('resetVaultData', () => {
    it('should delegate to adapter resetVaultData', async () => {
      mockAdapter.resetVaultData.mockResolvedValue();

      await StorageService.resetVaultData();

      expect(mockAdapter.resetVaultData).toHaveBeenCalled();
    });
  });

  describe('getVaultData', () => {
    it('should delegate to adapter getVaultData', async () => {
      const vaultData: VaultData = {
        version: '1.0',
        items: {},
        users: {},
        sessions: {},
        server_state: { record: 'test' },
        createdAt: new Date().toISOString(),
      };

      mockAdapter.getVaultData.mockResolvedValue(vaultData);

      const result = await StorageService.getVaultData();

      expect(mockAdapter.getVaultData).toHaveBeenCalled();
      expect(result).toEqual(vaultData);
    });
  });

  describe('saveVaultData', () => {
    it('should delegate to adapter saveVaultData', async () => {
      const vaultData: VaultData = {
        version: '1.0',
        items: {},
        users: {},
        sessions: {},
        server_state: { record: 'test' },
        createdAt: new Date().toISOString(),
      };

      mockAdapter.saveVaultData.mockResolvedValue();

      await StorageService.saveVaultData(vaultData);

      expect(mockAdapter.saveVaultData).toHaveBeenCalledWith(vaultData);
    });
  });
});

// Integration tests for storage operations
describe('Storage Integration Tests', () => {
  let adapter: JsonStorageAdapter;

  beforeEach(() => {
    jest.clearAllMocks();
    adapter = new JsonStorageAdapter('./integration-test-vault.json');

    // Mock initial empty vault
    const initialVault: VaultData = {
      version: '1.0',
      items: {},
      users: {},
      sessions: {},
      server_state: { record: 'initial-server-record' },
      createdAt: new Date().toISOString(),
    };

    mockVaultStorage.set('./integration-test-vault.json', JSON.stringify(initialVault));
  });

  describe('Complete Storage Workflow', () => {
    it('should handle store, retrieve, list, and delete operations', async () => {
      const item1: VaultItem = {
        id: 'item1',
        content: 'content1',
        createdAt: Date.now(),
        type: 'encrypted',
        metadata: { user: 'user1' },
      };

      const item2: VaultItem = {
        id: 'item2',
        content: 'content2',
        createdAt: Date.now(),
        type: 'encrypted',
      };

      // Store items
      await adapter.storeItem(item1, 'user1.secrets.password');
      await adapter.storeItem(item2, 'user1.secrets.api_key');

      // Retrieve items
      const retrieved1 = await adapter.getItem('user1.secrets.password');
      const retrieved2 = await adapter.getItem('user1.secrets.api_key');

      expect(retrieved1).toEqual(item1);
      expect(retrieved2).toEqual(item2);

      // List items
      const allItems = await adapter.listItems();
      expect(allItems).toHaveLength(2);

      const userItems = await adapter.listItems('user1');
      expect(userItems).toHaveLength(2);

      const secretsItems = await adapter.listItems('user1.secrets');
      expect(secretsItems).toHaveLength(2);

      // Delete one item
      await adapter.deleteItem('user1.secrets.password');

      const remainingItems = await adapter.listItems();
      expect(remainingItems).toHaveLength(1);
      expect(remainingItems[0].id).toBe('user1.secrets.api_key');

      // Verify deleted item is gone
      const deletedItem = await adapter.getItem('user1.secrets.password');
      expect(deletedItem).toBeNull();
    });

    it('should handle concurrent operations', async () => {
      const items = Array(10).fill(null).map((_, i) => ({
        id: `item${i}`,
        content: `content${i}`,
        createdAt: Date.now(),
        type: 'encrypted' as const,
      }));

      // Store items concurrently
      await Promise.all(
        items.map((item, i) => adapter.storeItem(item, `concurrent.item${i}`))
      );

      // Retrieve items concurrently
      const retrieved = await Promise.all(
        items.map((_, i) => adapter.getItem(`concurrent.item${i}`))
      );

      expect(retrieved).toHaveLength(10);
      retrieved.forEach((item, i) => {
        expect(item?.id).toBe(`item${i}`);
      });

      // List all items
      const allItems = await adapter.listItems('concurrent');
      expect(allItems).toHaveLength(10);
    });

    it('should handle vault reset operations', async () => {
      // Add some data
      const item: VaultItem = {
        id: 'test-item',
        content: 'test-content',
        createdAt: Date.now(),
        type: 'encrypted',
      };

      await adapter.storeItem(item, 'test.item');

      // Verify data exists
      const retrieved = await adapter.getItem('test.item');
      expect(retrieved).toEqual(item);

      // Reset vault
      await adapter.resetVaultData();

      // Verify vault is reset (should create new empty vault)
      const vaultData = await adapter.getVaultData();
      expect(vaultData.items).toEqual({});
      expect(vaultData.users).toEqual({});
      expect(vaultData.sessions).toEqual({});
      expect(vaultData.server_state.record).toBe('new-server-setup');
    });
  });

  describe('Error Handling', () => {
    it('should handle file system errors during operations', async () => {
      // Mock the readFileSync to throw an error
      mockFs.readFileSync.mockImplementationOnce(() => {
        throw new Error('Disk full');
      });

      await expect(adapter.getItem('test')).rejects.toThrow('Disk full');
    });

    it('should handle corrupted vault data', async () => {
      mockFs.readFileSync.mockReturnValueOnce('corrupted json data');

      await expect(adapter.getVaultData()).rejects.toThrow();
    });

    it('should handle write errors during save', async () => {
      mockFs.writeFileSync.mockImplementation(() => {
        throw new Error('Permission denied');
      });

      const item: VaultItem = {
        id: 'test',
        content: 'content',
        createdAt: Date.now(),
        type: 'encrypted',
      };

      await expect(adapter.storeItem(item, 'test')).rejects.toThrow('Permission denied');
    });
  });


// Integration tests for storage operations
describe('Storage Integration Tests', () => {
  let adapter: JsonStorageAdapter;

  beforeEach(() => {
    jest.clearAllMocks();
    adapter = new JsonStorageAdapter('./integration-test-vault.json');

    // Mock initial empty vault
    const initialVault: VaultData = {
      version: '1.0',
      items: {},
      users: {},
      sessions: {},
      server_state: { record: 'initial-server-record' },
      createdAt: new Date().toISOString(),
    };

    mockVaultStorage.set('./integration-test-vault.json', JSON.stringify(initialVault));
  });

  describe('Complete Storage Workflow', () => {
    it('should handle store, retrieve, list, and delete operations', async () => {
      const item1: VaultItem = {
        id: 'item1',
        content: 'content1',
        createdAt: Date.now(),
        type: 'encrypted',
        metadata: { user: 'user1' },
      };

      const item2: VaultItem = {
        id: 'item2',
        content: 'content2',
        createdAt: Date.now(),
        type: 'encrypted',
      };

      // Store items
      await adapter.storeItem(item1, 'user1.secrets.password');
      await adapter.storeItem(item2, 'user1.secrets.api_key');

      // Retrieve items
      const retrieved1 = await adapter.getItem('user1.secrets.password');
      const retrieved2 = await adapter.getItem('user1.secrets.api_key');

      expect(retrieved1).toEqual(item1);
      expect(retrieved2).toEqual(item2);

      // List items
      const allItems = await adapter.listItems();
      expect(allItems).toHaveLength(2);

      const userItems = await adapter.listItems('user1');
      expect(userItems).toHaveLength(2);

      const secretsItems = await adapter.listItems('user1.secrets');
      expect(secretsItems).toHaveLength(2);

      // Delete one item
      await adapter.deleteItem('user1.secrets.password');

      const remainingItems = await adapter.listItems();
      expect(remainingItems).toHaveLength(1);
      expect(remainingItems[0].id).toBe('user1.secrets.api_key');

      // Verify deleted item is gone
      const deletedItem = await adapter.getItem('user1.secrets.password');
      expect(deletedItem).toBeNull();
    });

    it('should handle concurrent operations', async () => {
      const items = Array(10).fill(null).map((_, i) => ({
        id: `item${i}`,
        content: `content${i}`,
        createdAt: Date.now(),
        type: 'encrypted' as const,
      }));

      // Store items concurrently
      await Promise.all(
        items.map((item, i) => adapter.storeItem(item, `concurrent.item${i}`))
      );

      // Retrieve items concurrently
      const retrieved = await Promise.all(
        items.map((_, i) => adapter.getItem(`concurrent.item${i}`))
      );

      expect(retrieved).toHaveLength(10);
      retrieved.forEach((item, i) => {
        expect(item?.id).toBe(`item${i}`);
      });

      // List all items
      const allItems = await adapter.listItems('concurrent');
      expect(allItems).toHaveLength(10);
    });

    it('should handle vault reset operations', async () => {
      // Add some data
      const item: VaultItem = {
        id: 'test-item',
        content: 'test-content',
        createdAt: Date.now(),
        type: 'encrypted',
      };

      await adapter.storeItem(item, 'test.item');

      // Verify data exists
      const retrieved = await adapter.getItem('test.item');
      expect(retrieved).toEqual(item);

      // Reset vault
      await adapter.resetVaultData();

      // Verify vault is reset (should create new empty vault)
      const vaultData = await adapter.getVaultData();
      expect(vaultData.items).toEqual({});
      expect(vaultData.users).toEqual({});
      expect(vaultData.sessions).toEqual({});
      expect(vaultData.server_state.record).toBe('new-server-setup');
    });
  });

  describe('Error Handling', () => {
    it('should handle file system errors during operations', async () => {
      // Mock the readFileSync to throw an error
      mockFs.readFileSync.mockImplementationOnce(() => {
        throw new Error('Disk full');
      });

      await expect(adapter.getItem('test')).rejects.toThrow('Disk full');
    });

    it('should handle corrupted vault data', async () => {
      mockFs.readFileSync.mockReturnValueOnce('corrupted json data');

      await expect(adapter.getVaultData()).rejects.toThrow();
    });

    it('should handle write errors during save', async () => {
      mockFs.writeFileSync.mockImplementation(() => {
        throw new Error('Permission denied');
      });

      const item: VaultItem = {
        id: 'test',
        content: 'content',
        createdAt: Date.now(),
        type: 'encrypted',
      };

      await expect(adapter.storeItem(item, 'test')).rejects.toThrow('Permission denied');
    });
  });

});

// Integration tests for storage operations
describe('Storage Integration Tests', () => {
  let adapter: JsonStorageAdapter;

  beforeEach(() => {
    jest.clearAllMocks();
    adapter = new JsonStorageAdapter('./integration-test-vault.json');

    // Mock initial empty vault
    const initialVault: VaultData = {
      version: '1.0',
      items: {},
      users: {},
      sessions: {},
      server_state: { record: 'initial-server-record' },
      createdAt: new Date().toISOString(),
    };

    mockVaultStorage.set('./integration-test-vault.json', JSON.stringify(initialVault));
  });

  describe('Complete Storage Workflow', () => {
    it('should handle store, retrieve, list, and delete operations', async () => {
      const item1: VaultItem = {
        id: 'item1',
        content: 'content1',
        createdAt: Date.now(),
        type: 'encrypted',
        metadata: { user: 'user1' },
      };

      const item2: VaultItem = {
        id: 'item2',
        content: 'content2',
        createdAt: Date.now(),
        type: 'encrypted',
      };

      // Store items
      await adapter.storeItem(item1, 'user1.secrets.password');
      await adapter.storeItem(item2, 'user1.secrets.api_key');

      // Retrieve items
      const retrieved1 = await adapter.getItem('user1.secrets.password');
      const retrieved2 = await adapter.getItem('user1.secrets.api_key');

      expect(retrieved1).toEqual(item1);
      expect(retrieved2).toEqual(item2);

      // List items
      const allItems = await adapter.listItems();
      expect(allItems).toHaveLength(2);

      const userItems = await adapter.listItems('user1');
      expect(userItems).toHaveLength(2);

      const secretsItems = await adapter.listItems('user1.secrets');
      expect(secretsItems).toHaveLength(2);

      // Delete one item
      await adapter.deleteItem('user1.secrets.password');

      const remainingItems = await adapter.listItems();
      expect(remainingItems).toHaveLength(1);
      expect(remainingItems[0].id).toBe('user1.secrets.api_key');

      // Verify deleted item is gone
      const deletedItem = await adapter.getItem('user1.secrets.password');
      expect(deletedItem).toBeNull();
    });

    it('should handle concurrent operations', async () => {
      const items = Array(10).fill(null).map((_, i) => ({
        id: `item${i}`,
        content: `content${i}`,
        createdAt: Date.now(),
        type: 'encrypted' as const,
      }));

      // Store items concurrently
      await Promise.all(
        items.map((item, i) => adapter.storeItem(item, `concurrent.item${i}`))
      );

      // Retrieve items concurrently
      const retrieved = await Promise.all(
        items.map((_, i) => adapter.getItem(`concurrent.item${i}`))
      );

      expect(retrieved).toHaveLength(10);
      retrieved.forEach((item, i) => {
        expect(item?.id).toBe(`item${i}`);
      });

      // List all items
      const allItems = await adapter.listItems('concurrent');
      expect(allItems).toHaveLength(10);
    });

    it('should handle vault reset operations', async () => {
      // Add some data
      const item: VaultItem = {
        id: 'test-item',
        content: 'test-content',
        createdAt: Date.now(),
        type: 'encrypted',
      };

      await adapter.storeItem(item, 'test.item');

      // Verify data exists
      const retrieved = await adapter.getItem('test.item');
      expect(retrieved).toEqual(item);

      // Reset vault
      await adapter.resetVaultData();

      // Verify vault is reset (should create new empty vault)
      const vaultData = await adapter.getVaultData();
      expect(vaultData.items).toEqual({});
      expect(vaultData.users).toEqual({});
      expect(vaultData.sessions).toEqual({});
      expect(vaultData.server_state.record).toBe('new-server-setup');
    });
  });

  describe('Error Handling', () => {
    it('should handle file system errors during operations', async () => {
      mockFs.readFileSync.mockImplementation(() => {
        throw new Error('Disk full');
      });

      await expect(adapter.getItem('test')).rejects.toThrow('Disk full');
    });

    it('should handle corrupted vault data', async () => {
      mockFs.readFileSync.mockReturnValueOnce('corrupted json data');

      await expect(adapter.getVaultData()).rejects.toThrow();
    });

    it('should handle write errors during save', async () => {
      mockFs.writeFileSync.mockImplementation(() => {
        throw new Error('Permission denied');
      });

      const item: VaultItem = {
        id: 'test',
        content: 'content',
        createdAt: Date.now(),
        type: 'encrypted',
      };

      await expect(adapter.storeItem(item, 'test')).rejects.toThrow('Permission denied');
    });
  });

  describe('Edge Cases', () => {
    it('should handle empty key paths', async () => {
      const item: VaultItem = {
        id: 'empty-key',
        content: 'content',
        createdAt: Date.now(),
        type: 'encrypted',
      };

      await adapter.storeItem(item, '');

      const retrieved = await adapter.getItem('');
      expect(retrieved).toEqual(item);
    });

    it('should handle keys with special characters', async () => {
      const item: VaultItem = {
        id: 'special-chars',
        content: 'content',
        createdAt: Date.now(),
        type: 'encrypted',
      };

      const specialKey = 'special.chars-with-dashes.and.dots';

      await adapter.storeItem(item, specialKey);

      const retrieved = await adapter.getItem(specialKey);
      expect(retrieved).toEqual(item);
    });

    it('should handle very deep nesting', async () => {
      const item: VaultItem = {
        id: 'deep-item',
        content: 'deep-content',
        createdAt: Date.now(),
        type: 'encrypted',
      };

      const deepKey = 'level1.level2.level3.level4.level5.item';

      await adapter.storeItem(item, deepKey);

      const retrieved = await adapter.getItem(deepKey);
      expect(retrieved).toEqual(item);

      const listed = await adapter.listItems('level1.level2.level3');
      expect(listed).toHaveLength(1);
      expect(listed[0].id).toBe('level1.level2.level3.level4.level5.item');
    });

    it('should handle large number of items', async () => {
      const largeNumber = 100;
      const items: VaultItem[] = [];

      for (let i = 0; i < largeNumber; i++) {
        items.push({
          id: `large-item-${i}`,
          content: `large-content-${i}`,
          createdAt: Date.now(),
          type: 'encrypted',
        });
      }

      // Store all items
      await Promise.all(
        items.map((item, i) => adapter.storeItem(item, `large.item${i}`))
      );

      // List all items
      const listed = await adapter.listItems('large');
      expect(listed).toHaveLength(largeNumber);

      // Verify a few random items
      const randomIndex = Math.floor(Math.random() * largeNumber);
      const retrieved = await adapter.getItem(`large.item${randomIndex}`);
      expect(retrieved?.id).toBe(`large-item-${randomIndex}`);
    });
  });
});

  describe('Edge Cases', () => {
    it('should handle empty key paths', async () => {
      const item: VaultItem = {
        id: 'empty-key',
        content: 'content',
        createdAt: Date.now(),
        type: 'encrypted',
      };

      await adapter.storeItem(item, '');

      const retrieved = await adapter.getItem('');
      expect(retrieved).toEqual(item);
    });

    it('should handle keys with special characters', async () => {
      const item: VaultItem = {
        id: 'special-chars',
        content: 'content',
        createdAt: Date.now(),
        type: 'encrypted',
      };

      const specialKey = 'special.chars-with-dashes.and.dots';

      await adapter.storeItem(item, specialKey);

      const retrieved = await adapter.getItem(specialKey);
      expect(retrieved).toEqual(item);
    });

    it('should handle very deep nesting', async () => {
      const item: VaultItem = {
        id: 'deep-item',
        content: 'deep-content',
        createdAt: Date.now(),
        type: 'encrypted',
      };

      const deepKey = 'level1.level2.level3.level4.level5.item';

      await adapter.storeItem(item, deepKey);

      const retrieved = await adapter.getItem(deepKey);
      expect(retrieved).toEqual(item);

      const listed = await adapter.listItems('level1.level2.level3');
      expect(listed).toHaveLength(1);
      expect(listed[0].id).toBe('level1.level2.level3.level4.level5.item');
    });

    it('should handle large number of items', async () => {
      const largeNumber = 100;
      const items: VaultItem[] = [];

      for (let i = 0; i < largeNumber; i++) {
        items.push({
          id: `large-item-${i}`,
          content: `large-content-${i}`,
          createdAt: Date.now(),
          type: 'encrypted',
        });
      }

      // Store all items
      await Promise.all(
        items.map((item, i) => adapter.storeItem(item, `large.item${i}`))
      );

      // List all items
      const listed = await adapter.listItems('large');
      expect(listed).toHaveLength(largeNumber);

      // Verify a few random items
      const randomIndex = Math.floor(Math.random() * largeNumber);
      const retrieved = await adapter.getItem(`large.item${randomIndex}`);
      expect(retrieved?.id).toBe(`large-item-${randomIndex}`);
    });
  });
});