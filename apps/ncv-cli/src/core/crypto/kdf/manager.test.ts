import {
  CryptoError,
  CryptoErrorCode,
  KDFParameters,
  KDFProvider,
} from "../types";
import { Argon2idProvider } from "./argon2id";
import { HKDFProvider } from "./hkdf";
import { KDFManager } from "./manager";
import { ScryptProvider } from "./scrypt";

jest.mock("./scrypt");
jest.mock("./argon2id");
jest.mock("./hkdf");

const mockProvider = (algorithm: string): KDFProvider => ({
  algorithm,
  deriveKey: jest.fn(async () => new Uint8Array([1, 2, 3])),
  validateParams: jest.fn(() => true),
});

describe("KDFManager", () => {
  let manager: KDFManager;

  beforeEach(() => {
    (ScryptProvider as jest.Mock).mockImplementation(() =>
      mockProvider("scrypt")
    );
    (Argon2idProvider as jest.Mock).mockImplementation(() =>
      mockProvider("argon2id")
    );
    (HKDFProvider as jest.Mock).mockImplementation(() => mockProvider("hkdf"));
    manager = new KDFManager();
  });

  it("should register default providers on construction", () => {
    const algorithms = manager.getSupportedAlgorithms();
    expect(algorithms).toEqual(
      expect.arrayContaining(["scrypt", "argon2id", "hkdf"])
    );
  });

  it("should register a new provider", () => {
    const customProvider = mockProvider("custom");
    manager.registerProvider(customProvider);
    expect(manager.getProvider("custom")).toBe(customProvider);
  });

  it("should derive key using the correct provider", async () => {
    const params: KDFParameters = {};
    const password = new Uint8Array([1, 2]);
    const salt = new Uint8Array([3, 4]);
    const result = await manager.deriveKey("scrypt", password, salt, params);
    expect(result).toEqual(new Uint8Array([1, 2, 3]));
    const provider = manager.getProvider("scrypt")!;
    expect(provider.deriveKey).toHaveBeenCalledWith(password, salt, params);
  });

  it("should throw CryptoError for unsupported algorithm", async () => {
    const params: KDFParameters = {};
    await expect(
      manager.deriveKey("unknown", new Uint8Array(), new Uint8Array(), params)
    ).rejects.toThrow(CryptoError);
    await expect(
      manager.deriveKey("unknown", new Uint8Array(), new Uint8Array(), params)
    ).rejects.toMatchObject({ code: CryptoErrorCode.UNSUPPORTED_ALGORITHM });
  });

  it("should validate params using the correct provider", () => {
    const params: KDFParameters = {};
    expect(manager.validateParams("scrypt", params)).toBe(true);
    const provider = manager.getProvider("scrypt")!;
    expect(provider.validateParams).toHaveBeenCalledWith(params);
  });

  it("should return false for validateParams if provider not found", () => {
    const params: KDFParameters = {};
    expect(manager.validateParams("unknown", params)).toBe(false);
  });

  it("getProvider should return undefined for unknown algorithm", () => {
    expect(manager.getProvider("not-exist")).toBeUndefined();
  });

  it("getSupportedAlgorithms should return all registered algorithms", () => {
    manager.registerProvider(mockProvider("foo"));
    expect(manager.getSupportedAlgorithms()).toEqual(
      expect.arrayContaining(["scrypt", "argon2id", "hkdf", "foo"])
    );
  });
});
