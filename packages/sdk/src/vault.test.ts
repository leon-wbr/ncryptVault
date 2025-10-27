import { jest } from '@jest/globals';
import { createVault } from './vault';
import { VaultClient } from './vault-client';
import { VaultServer } from './vault-server';
import { VaultClientConfig, VaultServerConfig } from './types';

// Mock the classes
jest.mock('./vault-client');
jest.mock('./vault-server');

describe('createVault', () => {
  const mockVaultClient = VaultClient as jest.MockedClass<typeof VaultClient>;
  const mockVaultServer = VaultServer as jest.MockedClass<typeof VaultServer>;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('client mode', () => {
    it('should create VaultClient instance for client config', () => {
      const config: VaultClientConfig = {
        mode: 'client',
        serverUrl: 'http://localhost:3000'
      };

      const mockClientInstance = { client: true };
      mockVaultClient.mockImplementation(() => mockClientInstance as any);

      const result = createVault(config);

      expect(mockVaultClient).toHaveBeenCalledWith(config);
      expect(result).toBe(mockClientInstance);
    });

    it('should create VaultClient instance without serverUrl', () => {
      const config: VaultClientConfig = {
        mode: 'client'
      };

      const mockClientInstance = { client: true };
      mockVaultClient.mockImplementation(() => mockClientInstance as any);

      const result = createVault(config);

      expect(mockVaultClient).toHaveBeenCalledWith(config);
      expect(result).toBe(mockClientInstance);
    });
  });

  describe('server mode', () => {
    it('should create VaultServer instance for server config', () => {
      const config: VaultServerConfig = {
        mode: 'server',
        serverSetup: 'mock-server-setup'
      };

      const mockServerInstance = { server: true };
      mockVaultServer.mockImplementation(() => mockServerInstance as any);

      const result = createVault(config);

      expect(mockVaultServer).toHaveBeenCalledWith(config);
      expect(result).toBe(mockServerInstance);
    });

    it('should create VaultServer instance with auth config', () => {
      const config: VaultServerConfig = {
        mode: 'server',
        serverSetup: 'mock-server-setup',
        authConfig: {
          sessionTimeout: 3600000 // 1 hour
        }
      };

      const mockServerInstance = { server: true };
      mockVaultServer.mockImplementation(() => mockServerInstance as any);

      const result = createVault(config);

      expect(mockVaultServer).toHaveBeenCalledWith(config);
      expect(result).toBe(mockServerInstance);
    });
  });

  describe('edge cases', () => {
    it('should handle empty config objects', () => {
      const clientConfig = { mode: 'client' as const };
      const serverConfig = { mode: 'server' as const };

      mockVaultClient.mockImplementation(() => ({}) as any);
      mockVaultServer.mockImplementation(() => ({}) as any);

      expect(() => createVault(clientConfig)).not.toThrow();
      expect(() => createVault(serverConfig)).not.toThrow();
    });

    it('should pass through all config properties', () => {
      const complexConfig: VaultServerConfig = {
        mode: 'server',
        serverSetup: 'setup',
        storagePath: '/tmp/vault',
        authConfig: {
          sessionTimeout: 7200000
        }
      };

      mockVaultServer.mockImplementation(() => ({}) as any);

      createVault(complexConfig);

      expect(mockVaultServer).toHaveBeenCalledWith(complexConfig);
    });
  });
});