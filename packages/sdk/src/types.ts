import { CryptoEngine } from "./core/crypto";
import { StorageAdapter } from "./core/storage";

export type VaultMode = "client" | "server";

export type VaultConfig = VaultClientConfig | VaultServerConfig;

export interface VaultClientConfig {
  mode: "client";
  serverUrl?: string;
}

export interface VaultServerConfig {
  mode: "server";
  cryptoEngine?: CryptoEngine; // Placeholder for future crypto engine options
  serverSetup?: string; // OPAQUE server setup
  storagePath?: string; // For server mode
  storageAdapter?: StorageAdapter;
  authConfig?: Partial<AuthConfig>;
}

export interface AuthConfig {
  sessionTimeout: number; // Default: 24 hours
}

export interface User {
  username: string;
  opaque_record: string;
  createdAt: number;
}

export interface ActiveSession {
  sessionKey: string; // Base64-encoded session key
  user: User; // User object from vault data
  createdAt: number; // Timestamp when session was created
  expiresAt: number; // Session expiration timestamp
  lastActivity: number; // Last activity timestamp for idle timeout
}

export interface RegistrationResponse {
  username: string;
}

export interface StartRegistrationRequest {
  userIdentifier: string;
  registrationRequest: string;
}

export interface StartRegistrationResponse {
  registrationResponse: string;
}

export interface FinishRegistrationRequest {
  userIdentifier: string;
  registrationRecord: string;
}

export interface FinishRegistrationResponse {
  userIdentifier: string;
}

export interface LoginResponse {
  sessionToken: string;
  user: any;
}

export interface StartLoginRequest {
  userIdentifier: string;
  startLoginRequest: string;
}

export interface StartLoginResponse {
  loginResponse: string;
}

export interface FinishLoginRequest {
  userIdentifier: string;
  sessionKey: string;
  finishLoginRequest: string;
}

export interface FinishLoginResponse {
  sessionToken: string;
  user: any;
}

export interface StoreRequest {
  key: string;
  serializedPayload: string;
}

export interface GetRequest {
  key: string;
}

export interface GetResponse {
  data: string | null;
}

export interface ListResponse {
  items: any[];
}

export interface VaultData {
  version: string;
  items: Record<string, VaultItem>;
  users: Record<string, User>;
  sessions: Record<string, any>; // Simplified for SDK
  server_state: OpaqueServerState;
  createdAt: string;
}

export interface EncryptedFactor {
  id: string;
  content: string;
  createdAt: number;
  type: string; // Type of factor (password, recovery_code, etc.)
}

export interface OpaqueServerState {
  record: string;
}

export interface VaultItemMetadata {
  factors?: EncryptedFactor[];
  encryptionVersion?: number; // 1 = legacy, 2 = KEK/DEK
  user?: string; // Username of the user who stored the item
}

export type VaultItem = {
  id: string;
  content: string;
  createdAt: number;
  metadata?: VaultItemMetadata;
  type: "encrypted";
};
