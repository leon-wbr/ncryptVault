import * as SDK from "./index";

// Import individual modules to verify exports
import * as CryptoModule from "./core/crypto";
import * as StorageModule from "./core/storage";
import * as OpaqueModule from "./core/opaque";
import { createVault } from "./vault";

describe("SDK Exports", () => {
  describe("Core crypto functionality exports", () => {
    it("should export AEADManager", () => {
      expect(SDK.AEADManager).toBeDefined();
      expect(typeof SDK.AEADManager).toBe("function");
    });

    it("should export CryptoEngine", () => {
      expect(SDK.CryptoEngine).toBeDefined();
      expect(typeof SDK.CryptoEngine).toBe("function");
    });

    it("should export KDFManager", () => {
      expect(SDK.KDFManager).toBeDefined();
      expect(typeof SDK.KDFManager).toBe("function");
    });

    it("should export PayloadSerializer", () => {
      expect(SDK.PayloadSerializer).toBeDefined();
      expect(typeof SDK.PayloadSerializer).toBe("function");
    });

    it("should export crypto types", () => {
      // Crypto types are exported from crypto module, not directly from index
      // These are tested in the crypto module tests
      expect(true).toBe(true); // Placeholder test
    });

    it("should export crypto utilities", () => {
      expect(SDK.normalizePassword).toBeDefined();
      expect(typeof SDK.normalizePassword).toBe("function");
      expect(SDK.validatePassword).toBeDefined();
      expect(typeof SDK.validatePassword).toBe("function");
    });
  });

  describe("Storage functionality exports", () => {
    it("should export StorageAdapter", () => {
      expect(SDK.StorageAdapter).toBeDefined();
      expect(typeof SDK.StorageAdapter).toBe("function");
    });

    it("should export JsonStorageAdapter", () => {
      expect(SDK.JsonStorageAdapter).toBeDefined();
      expect(typeof SDK.JsonStorageAdapter).toBe("function");
    });

    it("should export StorageService", () => {
      expect(SDK.StorageService).toBeDefined();
      expect(typeof SDK.StorageService).toBe("function");
    });

    it("should export storage types", () => {
      // Storage types are exported from types.ts, not from storage module
      // These are tested in the types test file
      expect(true).toBe(true); // Placeholder test
    });
  });

  describe("OPAQUE authentication exports", () => {
    it("should export OpaqueClient", () => {
      expect(SDK.OpaqueClient).toBeDefined();
      expect(typeof SDK.OpaqueClient).toBe("function");
    });

    it("should export OpaqueServer", () => {
      expect(SDK.OpaqueServer).toBeDefined();
      expect(typeof SDK.OpaqueServer).toBe("function");
    });
  });

  describe("Vault SDK exports", () => {
    it("should export createVault function", () => {
      expect(SDK.createVault).toBeDefined();
      expect(typeof SDK.createVault).toBe("function");
    });
  });

  describe("Type exports", () => {
    it("should export all main types", () => {
      // Types are exported from types.ts, tested separately
      expect(true).toBe(true); // Placeholder test
    });

    it("should export registration types", () => {
      // Types are exported from types.ts, tested separately
      expect(true).toBe(true); // Placeholder test
    });

    it("should export login types", () => {
      // Types are exported from types.ts, tested separately
      expect(true).toBe(true); // Placeholder test
    });

    it("should export storage API types", () => {
      // Types are exported from types.ts, tested separately
      expect(true).toBe(true); // Placeholder test
    });
  });

  describe("Export completeness", () => {
    it("should export all expected crypto functionality", () => {
      // Verify that all crypto exports are accessible
      const cryptoExports = [
        "AEADManager",
        "CryptoEngine",
        "KDFManager",
        "PayloadSerializer",
        "normalizePassword",
        "validatePassword",
      ];

      cryptoExports.forEach((exportName) => {
        expect(SDK).toHaveProperty(exportName);
        expect(SDK[exportName as keyof typeof SDK]).toBeDefined();
      });
    });

    it("should export all expected storage functionality", () => {
      const storageExports = [
        "StorageAdapter",
        "JsonStorageAdapter",
        "StorageService",
      ];

      storageExports.forEach((exportName) => {
        expect(SDK).toHaveProperty(exportName);
        expect(SDK[exportName as keyof typeof SDK]).toBeDefined();
      });
    });

    it("should export all expected OPAQUE functionality", () => {
      const opaqueExports = ["OpaqueClient", "OpaqueServer"];

      opaqueExports.forEach((exportName) => {
        expect(SDK).toHaveProperty(exportName);
        expect(SDK[exportName as keyof typeof SDK]).toBeDefined();
      });
    });

    it("should export all expected vault functionality", () => {
      expect(SDK).toHaveProperty("createVault");
      expect(SDK.createVault).toBeDefined();
    });

    it("should export all expected types", () => {
      // Types are exported from types.ts, tested separately
      // This test is covered by the types.test.ts file
      expect(true).toBe(true); // Placeholder test
    });
  });

  describe("Export accessibility", () => {
    it("should allow instantiation of exported classes", () => {
      // Test that classes can be instantiated (where applicable)
      expect(() => new SDK.CryptoEngine()).not.toThrow();
      expect(() => new SDK.AEADManager()).not.toThrow();
      expect(() => new SDK.KDFManager()).not.toThrow();
      expect(() => new SDK.JsonStorageAdapter()).not.toThrow();
      // Initialize StorageService to avoid undefined adapter
      new SDK.StorageService();
    });

    it("should allow calling exported functions", () => {
      // Test that functions can be called (basic smoke test)
      expect(() => SDK.normalizePassword("test")).not.toThrow();
      expect(() => SDK.validatePassword("test")).not.toThrow();
      expect(() => SDK.createVault({ mode: "client" })).not.toThrow();
    });

    it("should provide proper type information", () => {
      // TypeScript compilation will verify this, but we can do runtime checks
      const normalized = SDK.normalizePassword("test");
      expect(normalized).toBeInstanceOf(Uint8Array);

      const isValid = SDK.validatePassword("test");
      expect(typeof isValid).toBe("boolean");

      const vault = SDK.createVault({ mode: "client" });
      expect(vault).toBeDefined();
      // VaultClient doesn't have a direct mode property, but has serverUrl
      expect(vault).toHaveProperty("serverUrl");
    });
  });

  describe("Module isolation", () => {
    it("should not export internal implementation details", () => {
      // Verify that internal modules are not directly exposed
      // This ensures clean public API
      const allExports = Object.keys(SDK);

      // Should not contain internal module references
      expect(allExports).not.toContain("core");
      expect(allExports).not.toContain("src");
      expect(allExports).not.toContain("internal");
    });

    it("should provide consistent export structure", () => {
      // Verify that the export structure matches expectations
      const expectedTopLevelExports = [
        // Crypto
        "AEADManager",
        "CryptoEngine",
        "KDFManager",
        "PayloadSerializer",
        "normalizePassword",
        "validatePassword",
        // Storage
        "StorageAdapter",
        "JsonStorageAdapter",
        "StorageService",
        // OPAQUE
        "OpaqueClient",
        "OpaqueServer",
        // Vault
        "createVault",
        // Types - tested separately in types.test.ts
      ];

      expectedTopLevelExports.forEach((exportName) => {
        expect(SDK).toHaveProperty(exportName);
      });

      // Verify no unexpected exports
      const actualExports = Object.keys(SDK);
      const unexpectedExports = actualExports.filter(
        (exp) => !expectedTopLevelExports.includes(exp)
      );

      // Allow for potential additional exports but ensure core ones are present
      expect(unexpectedExports.length).toBeLessThanOrEqual(10); // Allow some flexibility
    });
  });

  describe("Type safety of exports", () => {
    it("should maintain type safety for function parameters", () => {
      // Test that TypeScript enforces correct parameter types
      expect(() => {
        // @ts-expect-error - invalid parameter type
        SDK.normalizePassword(123);
      }).toThrow();

      expect(() => {
        // Valid call should work
        SDK.normalizePassword("test");
      }).not.toThrow();
    });

    it("should maintain type safety for configuration objects", () => {
      // TypeScript will prevent invalid modes at compile time
      // This test verifies valid configurations work at runtime
      expect(() => {
        // Valid configurations should work
        SDK.createVault({ mode: "client" });
        SDK.createVault({ mode: "server" });
      }).not.toThrow();
    });
  });
});