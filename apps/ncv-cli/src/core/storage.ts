import { ready, server } from "@serenity-kit/opaque";
import * as fs from "fs";
import { Logger } from "../utils/logger";
import { SessionData } from "../utils/sessionManager";

export interface EncryptedFactor {
  id: string;
  content: string;
  createdAt: number;
  type: string; // Type of factor (password, recovery_code, etc.)
}

export interface OpaqueServerState {
  record: string;
}

export interface User {
  username: string;
  opaque_record: string;
  createdAt: number;
}

export interface VaultItemMetadata {
  factors?: EncryptedFactor[];
  encryptionVersion?: number; // 1 = legacy, 2 = KEK/DEK
}

export type VaultItem = {
  id: string;
  content: string;
  createdAt: number;
  metadata?: VaultItemMetadata;
  type: "encrypted";
};

export interface VaultData {
  version: string;
  items: Record<string, VaultItem>;
  users: Record<string, User>;
  sessions: Record<string, SessionData>;
  server_state: OpaqueServerState;
  createdAt: string;
}

const DEFAULT_VAULT_DATA: Omit<VaultData, "server_state"> = {
  version: "1.0",
  items: {},
  users: {},
  sessions: {},
  createdAt: new Date().toISOString(),
};

/**
 * Abstract class representing a storage adapter for vault items.
 *
 * Implementations of this class provide methods to store, retrieve, list, and delete
 * vault items, as well as to get and save vault metadata.
 */
export abstract class StorageAdapter {
  abstract storeItem(
    item: VaultItem,
    key: string,
    username?: string
  ): Promise<void>;
  abstract getItem(key: string, username?: string): Promise<VaultItem | null>;
  abstract listItems(path?: string, username?: string): Promise<VaultItem[]>;
  abstract deleteItem(key: string, username?: string): Promise<void>;
  abstract getVaultData(): Promise<VaultData>;
  abstract saveVaultData(data: VaultData): Promise<void>;
  abstract resetVaultData(): Promise<void>;
}

export class JsonStorageAdapter extends StorageAdapter {
  private filePath: string;

  constructor(filePath: string = "./vault.json") {
    super();
    this.filePath = filePath;
  }

  private async loadVault(): Promise<VaultData> {
    try {
      if (!fs.existsSync(this.filePath)) {
        Logger.server.info(
          "[server] Vault file not found. Creating new vault..."
        );
        Logger.server.info("[server] Generating OPAQUE server setup...");
        await ready;
        const setup = server.createSetup();

        const vault = {
          ...DEFAULT_VAULT_DATA,
          server_state: { record: setup.toString() },
        };

        await this.saveVault(vault);

        Logger.server.success("[server] OPAQUE server setup generated.");
        Logger.server.success("[server] New vault created.");

        return vault;
      }

      const data = fs.readFileSync(this.filePath, "utf8");
      return JSON.parse(data);
    } catch (error) {
      Logger.client.error(`Error loading vault: ${error}`);
      // Return a new default vault if loading fails
      throw error;
    }
  }

  private async saveVault(vault: VaultData): Promise<void> {
    try {
      fs.writeFileSync(this.filePath, JSON.stringify(vault, null, 2));
    } catch (error) {
      Logger.client.error(`Error saving vault: ${error}`);
      throw error;
    }
  }

  async resetVaultData(): Promise<void> {
    if (fs.existsSync(this.filePath)) {
      fs.rmSync(this.filePath);
    }
    await this.loadVault(); // This will create and save a new vault file
  }

  async getVaultData(): Promise<VaultData> {
    return this.loadVault();
  }

  async saveVaultData(data: VaultData): Promise<void> {
    await this.saveVault(data);
  }
  /**
   * Sets a value in a nested object using dot-separated key path.
   * Example: setNestedKey(obj, "a.b.c", value) sets obj.a.b.c = value
   */
  private setNestedKey(
    obj: Record<string, any>,
    key: string,
    value: any
  ): void {
    const keyParts = key.split(".");
    let current = obj;
    for (let i = 0; i < keyParts.length - 1; i++) {
      const part = keyParts[i];
      if (typeof part !== "string") continue;
      if (
        !Object.prototype.hasOwnProperty.call(current, part) ||
        typeof current[part] !== "object"
      ) {
        current[part] = {};
      }
      current = current[part];
    }
    const lastKey = keyParts[keyParts.length - 1];
    if (typeof lastKey === "string" && lastKey !== undefined) {
      current[lastKey] = value;
    }
  }

  /**
   * Gets a value from a nested object using dot-separated key path.
   * Example: getNestedKey(obj, "a.b.c") returns obj.a.b.c
   */
  private getNestedKey(obj: Record<string, any>, key: string): any {
    const keyParts = key.split(".");
    let current = obj;
    for (let i = 0; i < keyParts.length; i++) {
      const part = keyParts[i];
      if (current == null || typeof part !== "string" || !part)
        return undefined;
      current = current[part];
    }
    return current;
  }

  /**
   * Deletes a value from a nested object using dot-separated key path.
   * Example: deleteNestedKey(obj, "a.b.c") deletes obj.a.b.c
   */
  private deleteNestedKey(obj: Record<string, any>, key: string): void {
    const keyParts = key.split(".");
    let current = obj;
    for (let i = 0; i < keyParts.length - 1; i++) {
      if (current == null) return;
      const key = keyParts[i];
      if (typeof key === "undefined") return;
      current = current[key];
    }
    const lastKey = keyParts[keyParts.length - 1];
    if (typeof lastKey === "undefined") return;
    if (current && Object.prototype.hasOwnProperty.call(current, lastKey)) {
      delete current[lastKey];
    }
  }

  async storeItem(item: VaultItem, key: string): Promise<void> {
    const vault = await this.loadVault();
    this.setNestedKey(vault.items, key, item);
    await this.saveVault(vault);
  }

  async getItem(key: string): Promise<VaultItem | null> {
    const vault = await this.loadVault();
    const item = this.getNestedKey(vault.items, key);
    return item || null;
  }

  async listItems(path?: string): Promise<VaultItem[]> {
    const vault = await this.loadVault();
    const items: VaultItem[] = [];

    function collectItems(obj: any, prefix: string) {
      for (const k in obj) {
        if (!Object.prototype.hasOwnProperty.call(obj, k)) continue;
        const value = obj[k];
        const id = prefix ? `${prefix}.${k}` : k;
        if (value && typeof value === "object" && value.type === "encrypted") {
          items.push({ ...value, id });
        } else if (typeof value === "object") {
          collectItems(value, id);
        }
      }
    }

    if (path) {
      const subTree = this.getNestedKey(vault.items, path);
      if (subTree && typeof subTree === "object") {
        collectItems(subTree, path);
      }
    } else {
      collectItems(vault.items, "");
    }

    return items;
  }

  async deleteItem(key: string): Promise<void> {
    const vault = await this.loadVault();
    this.deleteNestedKey(vault.items, key);
    await this.saveVault(vault);
  }
}

/**
 * Service class for managing storage operations in the vault.
 *
 * Provides static methods to interact with the underlying storage adapter,
 * including storing, retrieving, listing, and deleting vault items, as well as
 * managing the entire vault data.
 *
 * The storage adapter is lazily initialized and reused for all operations.
 */
export class StorageService {
  private static adapter: StorageAdapter | null = null;

  private static getAdapter(): StorageAdapter {
    if (!this.adapter) {
      this.adapter = new JsonStorageAdapter();
    }
    return this.adapter;
  }

  static async storeItem(
    item: VaultItem,
    key: string | { template: string; variables: Record<string, string> }
  ): Promise<void> {
    const adapter = this.getAdapter();
    await adapter.storeItem(item, key as any);
  }

  static async getItem(
    key: string | { template: string; variables: Record<string, string> }
  ): Promise<VaultItem | null> {
    const adapter = this.getAdapter();
    return adapter.getItem(key as any);
  }

  static async listItems(
    path?: string | { template: string; variables: Record<string, string> }
  ): Promise<VaultItem[]> {
    const adapter = this.getAdapter();
    return adapter.listItems(path as any);
  }

  static async deleteItem(
    key: string | { template: string; variables: Record<string, string> }
  ): Promise<void> {
    const adapter = this.getAdapter();
    await adapter.deleteItem(key as any);
  }

  static async resetVaultData(): Promise<void> {
    const adapter = this.getAdapter();
    await adapter.resetVaultData();
  }

  static async getVaultData(): Promise<VaultData> {
    const adapter = this.getAdapter();
    return adapter.getVaultData();
  }

  static async saveVaultData(data: VaultData): Promise<void> {
    const adapter = this.getAdapter();
    await adapter.saveVaultData(data);
  }
}
