import { VaultClientConfig, VaultConfig, VaultServerConfig } from "./types";
import { VaultClient } from "./vault-client";
import { VaultServer } from "./vault-server";

function createVault(cfg: VaultServerConfig): VaultServer;
function createVault(cfg: VaultClientConfig): VaultClient;
function createVault(cfg: VaultConfig): VaultServer | VaultClient {
  return cfg.mode === "server" ? new VaultServer(cfg) : new VaultClient(cfg);
}

export { createVault };
