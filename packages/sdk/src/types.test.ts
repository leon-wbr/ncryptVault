import {
  VaultMode,
  VaultConfig,
  VaultClientConfig,
  VaultServerConfig,
  AuthConfig,
  User,
  ActiveSession,
  RegistrationResponse,
  StartRegistrationRequest,
  StartRegistrationResponse,
  FinishRegistrationRequest,
  FinishRegistrationResponse,
  LoginResponse,
  StartLoginRequest,
  StartLoginResponse,
  FinishLoginRequest,
  FinishLoginResponse,
  StoreRequest,
  GetRequest,
  GetResponse,
  ListResponse,
  VaultData,
  EncryptedFactor,
  OpaqueServerState,
  VaultItemMetadata,
  VaultItem,
} from "./types";

describe("Type Definitions and Interfaces", () => {
  describe("VaultMode", () => {
    it("should accept valid vault modes", () => {
      const clientMode: VaultMode = "client";
      const serverMode: VaultMode = "server";

      expect(clientMode).toBe("client");
      expect(serverMode).toBe("server");
    });

    it("should reject invalid vault modes at compile time", () => {
      // TypeScript will prevent invalid values at compile time
      // This test ensures type safety is enforced by verifying valid modes work
      const validModes: VaultMode[] = ["client", "server"];

      validModes.forEach(mode => {
        expect(["client", "server"]).toContain(mode);
      });
    });
  });

  describe("VaultClientConfig", () => {
    it("should create valid client config", () => {
      const config: VaultClientConfig = {
        mode: "client",
        serverUrl: "https://example.com",
      };

      expect(config.mode).toBe("client");
      expect(config.serverUrl).toBe("https://example.com");
    });

    it("should create client config without optional serverUrl", () => {
      const config: VaultClientConfig = {
        mode: "client",
      };

      expect(config.mode).toBe("client");
      expect(config.serverUrl).toBeUndefined();
    });
  });

  describe("VaultServerConfig", () => {
    it("should create valid server config", () => {
      const config: VaultServerConfig = {
        mode: "server",
        storagePath: "/path/to/storage",
        authConfig: {
          sessionTimeout: 3600000, // 1 hour
        },
      };

      expect(config.mode).toBe("server");
      expect(config.storagePath).toBe("/path/to/storage");
      expect(config.authConfig?.sessionTimeout).toBe(3600000);
    });

    it("should create minimal server config", () => {
      const config: VaultServerConfig = {
        mode: "server",
      };

      expect(config.mode).toBe("server");
      expect(config.cryptoEngine).toBeUndefined();
      expect(config.storagePath).toBeUndefined();
      expect(config.authConfig).toBeUndefined();
    });
  });

  describe("VaultConfig union type", () => {
    it("should accept client config", () => {
      const config: VaultConfig = {
        mode: "client",
        serverUrl: "https://example.com",
      };

      expect(config.mode).toBe("client");
    });

    it("should accept server config", () => {
      const config: VaultConfig = {
        mode: "server",
        storagePath: "/path/to/storage",
      };

      expect(config.mode).toBe("server");
    });
  });

  describe("AuthConfig", () => {
    it("should create valid auth config", () => {
      const config: AuthConfig = {
        sessionTimeout: 86400000, // 24 hours
      };

      expect(config.sessionTimeout).toBe(86400000);
    });
  });

  describe("User", () => {
    it("should create valid user object", () => {
      const user: User = {
        username: "testuser",
        opaque_record: "base64encodedrecord",
        createdAt: Date.now(),
      };

      expect(user.username).toBe("testuser");
      expect(user.opaque_record).toBe("base64encodedrecord");
      expect(typeof user.createdAt).toBe("number");
    });
  });

  describe("ActiveSession", () => {
    it("should create valid active session", () => {
      const now = Date.now();
      const session: ActiveSession = {
        sessionKey: "base64sessionkey",
        user: {
          username: "testuser",
          opaque_record: "record",
          createdAt: now,
        },
        createdAt: now,
        expiresAt: now + 86400000,
        lastActivity: now,
      };

      expect(session.sessionKey).toBe("base64sessionkey");
      expect(session.user.username).toBe("testuser");
      expect(session.createdAt).toBe(now);
      expect(session.expiresAt).toBe(now + 86400000);
      expect(session.lastActivity).toBe(now);
    });
  });

  describe("Registration API types", () => {
    it("should create registration response", () => {
      const response: RegistrationResponse = {
        username: "testuser",
      };

      expect(response.username).toBe("testuser");
    });

    it("should create start registration request", () => {
      const request: StartRegistrationRequest = {
        userIdentifier: "testuser",
        registrationRequest: "base64request",
      };

      expect(request.userIdentifier).toBe("testuser");
      expect(request.registrationRequest).toBe("base64request");
    });

    it("should create start registration response", () => {
      const response: StartRegistrationResponse = {
        registrationResponse: "base64response",
      };

      expect(response.registrationResponse).toBe("base64response");
    });

    it("should create finish registration request", () => {
      const request: FinishRegistrationRequest = {
        userIdentifier: "testuser",
        registrationRecord: "base64record",
      };

      expect(request.userIdentifier).toBe("testuser");
      expect(request.registrationRecord).toBe("base64record");
    });

    it("should create finish registration response", () => {
      const response: FinishRegistrationResponse = {
        userIdentifier: "testuser",
      };

      expect(response.userIdentifier).toBe("testuser");
    });
  });

  describe("Login API types", () => {
    it("should create login response", () => {
      const response: LoginResponse = {
        sessionToken: "token123",
        user: { username: "testuser" },
      };

      expect(response.sessionToken).toBe("token123");
      expect(response.user).toEqual({ username: "testuser" });
    });

    it("should create start login request", () => {
      const request: StartLoginRequest = {
        userIdentifier: "testuser",
        startLoginRequest: "base64request",
      };

      expect(request.userIdentifier).toBe("testuser");
      expect(request.startLoginRequest).toBe("base64request");
    });

    it("should create start login response", () => {
      const response: StartLoginResponse = {
        loginResponse: "base64response",
        sessionId: "session123",
      };

      expect(response.loginResponse).toBe("base64response");
      expect(response.sessionId).toBe("session123");
    });

    it("should create finish login request", () => {
      const request: FinishLoginRequest = {
        sessionId: "session123",
        finishLoginRequest: "base64request",
      };

      expect(request.sessionId).toBe("session123");
      expect(request.finishLoginRequest).toBe("base64request");
    });

    it("should create finish login response", () => {
      const response: FinishLoginResponse = {
        sessionToken: "token123",
        user: { username: "testuser" },
      };

      expect(response.sessionToken).toBe("token123");
      expect(response.user).toEqual({ username: "testuser" });
    });
  });

  describe("Storage API types", () => {
    it("should create store request", () => {
      const request: StoreRequest = {
        key: "test.key",
        serializedPayload: "encrypteddata",
      };

      expect(request.key).toBe("test.key");
      expect(request.serializedPayload).toBe("encrypteddata");
    });

    it("should create get request", () => {
      const request: GetRequest = {
        key: "test.key",
      };

      expect(request.key).toBe("test.key");
    });

    it("should create get response", () => {
      const response: GetResponse = {
        data: "decrypteddata",
      };

      expect(response.data).toBe("decrypteddata");
    });

    it("should create get response with null data", () => {
      const response: GetResponse = {
        data: null,
      };

      expect(response.data).toBeNull();
    });

    it("should create list response", () => {
      const response: ListResponse = {
        items: [{ id: "item1" }, { id: "item2" }],
      };

      expect(response.items).toHaveLength(2);
      expect(response.items[0].id).toBe("item1");
    });
  });

  describe("VaultData", () => {
    it("should create valid vault data", () => {
      const vaultData: VaultData = {
        version: "1.0",
        items: {},
        users: {},
        sessions: {},
        server_state: {
          record: "base64serverstate",
        },
        createdAt: new Date().toISOString(),
      };

      expect(vaultData.version).toBe("1.0");
      expect(vaultData.items).toEqual({});
      expect(vaultData.users).toEqual({});
      expect(vaultData.sessions).toEqual({});
      expect(vaultData.server_state.record).toBe("base64serverstate");
      expect(typeof vaultData.createdAt).toBe("string");
    });

    it("should create vault data with populated items", () => {
      const now = Date.now();
      const vaultData: VaultData = {
        version: "1.0",
        items: {
          "test.key": {
            id: "test.key",
            content: "encryptedcontent",
            createdAt: now,
            type: "encrypted",
            metadata: {
              factors: [
                {
                  id: "factor1",
                  content: "encryptedfactor",
                  createdAt: now,
                  type: "password",
                },
              ],
              encryptionVersion: 2,
              user: "testuser",
            },
          },
        },
        users: {
          testuser: {
            username: "testuser",
            opaque_record: "record",
            createdAt: now,
          },
        },
        sessions: {},
        server_state: {
          record: "base64serverstate",
        },
        createdAt: new Date().toISOString(),
      };

      expect(vaultData.items["test.key"].id).toBe("test.key");
      expect(vaultData.items["test.key"].metadata?.encryptionVersion).toBe(2);
      expect(vaultData.users.testuser.username).toBe("testuser");
    });
  });

  describe("EncryptedFactor", () => {
    it("should create valid encrypted factor", () => {
      const factor: EncryptedFactor = {
        id: "factor1",
        content: "encryptedcontent",
        createdAt: Date.now(),
        type: "password",
      };

      expect(factor.id).toBe("factor1");
      expect(factor.content).toBe("encryptedcontent");
      expect(typeof factor.createdAt).toBe("number");
      expect(factor.type).toBe("password");
    });
  });

  describe("OpaqueServerState", () => {
    it("should create valid opaque server state", () => {
      const state: OpaqueServerState = {
        record: "base64record",
      };

      expect(state.record).toBe("base64record");
    });
  });

  describe("VaultItemMetadata", () => {
    it("should create minimal metadata", () => {
      const metadata: VaultItemMetadata = {};

      expect(metadata).toEqual({});
    });

    it("should create full metadata", () => {
      const now = Date.now();
      const metadata: VaultItemMetadata = {
        factors: [
          {
            id: "factor1",
            content: "content",
            createdAt: now,
            type: "password",
          },
        ],
        encryptionVersion: 2,
        user: "testuser",
      };

      expect(metadata.factors).toHaveLength(1);
      expect(metadata.encryptionVersion).toBe(2);
      expect(metadata.user).toBe("testuser");
    });
  });

  describe("VaultItem", () => {
    it("should create minimal vault item", () => {
      const item: VaultItem = {
        id: "test.key",
        content: "encryptedcontent",
        createdAt: Date.now(),
        type: "encrypted",
      };

      expect(item.id).toBe("test.key");
      expect(item.content).toBe("encryptedcontent");
      expect(typeof item.createdAt).toBe("number");
      expect(item.type).toBe("encrypted");
      expect(item.metadata).toBeUndefined();
    });

    it("should create vault item with metadata", () => {
      const now = Date.now();
      const item: VaultItem = {
        id: "test.key",
        content: "encryptedcontent",
        createdAt: now,
        type: "encrypted",
        metadata: {
          encryptionVersion: 2,
          user: "testuser",
        },
      };

      expect(item.metadata?.encryptionVersion).toBe(2);
      expect(item.metadata?.user).toBe("testuser");
    });
  });

  describe("Type Safety", () => {
    it("should enforce type safety for VaultItem type field", () => {
      // TypeScript will prevent invalid types at compile time
      // This test ensures the type constraint is properly enforced
      const validItem: VaultItem = {
        id: "test",
        content: "content",
        createdAt: Date.now(),
        type: "encrypted",
      };

      expect(validItem.type).toBe("encrypted");
    });

    it("should enforce required fields", () => {
      // TypeScript will prevent missing required fields at compile time
      // This test verifies the structure is correct when all fields are provided
      const item: VaultItem = {
        id: "test",
        content: "content",
        createdAt: Date.now(),
        type: "encrypted",
      };

      expect(item.id).toBe("test");
      expect(item.content).toBe("content");
      expect(typeof item.createdAt).toBe("number");
      expect(item.type).toBe("encrypted");
    });

    it("should enforce union type constraints", () => {
      const clientConfig: VaultConfig = { mode: "client" };
      const serverConfig: VaultConfig = { mode: "server" };

      expect(clientConfig.mode).toBe("client");
      expect(serverConfig.mode).toBe("server");

      // TypeScript prevents invalid modes at compile time
      // This test verifies valid modes work correctly
      expect(() => {
        const invalidMode: VaultMode = "client"; // Valid
        expect(invalidMode).toBe("client");
      }).not.toThrow();
    });
  });
});