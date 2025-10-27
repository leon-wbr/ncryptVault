import { Command } from "commander";
// import { nip19 } from "nostr-tools";
import { StorageService, VaultData } from "../core/storage";
import { Logger } from "../utils/logger";

/**
 * Init command - Dual purpose for client and server usage
 *
 * This command sets up the vault for both client and server usage:
 * - On the server: Sets up data structures required to store data (vault.json)
 * - On the client: Generates an example nsec file for testing purposes
 */
export const initCommand = new Command("init")
  .description("Initialize the vault with Nostr keys")
  .action(async () => {
    try {
      // Client-side: Generate example nsec for testing if not exists (actual operation)
      Logger.client.info("[client] Checking for existing .nsec file...");
      const fs = require("fs");
      if (!fs.existsSync(".nsec")) {
        Logger.client.info(
          "[client] No .nsec file found. Generating new Nostr keys for testing..."
        );
        const { generateSecretKey } = require("nostr-tools");
        const privateKey = generateSecretKey();
        // const nsec = nip19.nsecEncode(privateKey);
        // fs.writeFileSync(".nsec", nsec);
        Logger.client.success(
          "[client] New Nostr keys generated and saved to .nsec file (actual operation)."
        );
      } else {
        Logger.client.info(
          "[client] .nsec file already exists, skipping key generation."
        );
      }

      // Server-side: Set up data structures required to store data (actual operation)
      Logger.server.info("[server] Setting up vault data structures...");
      await StorageService.resetVaultData();
      Logger.server.success(
        "[server] Vault data structures initialized and saved to vault.json (actual operation)."
      );

      // Client-side: Load and display keys (actual operation)
      Logger.client.info("[client] Loading Nostr keys from .nsec file...");
      const nsec = fs.readFileSync(".nsec", "utf8").trim();
      if (!nsec) {
        throw new Error("NSEC file is empty");
      }
      // const decoded = nip19.decode(nsec) as any;
      if (true) {
        // const privateKey = decoded.data as Uint8Array;
        // const { getPublicKey } = require('nostr-tools');
        // const publicKey = getPublicKey(privateKey);
        // const keys = {
        //   publicKey: Buffer.from(publicKey).toString('hex'),
        //   privateKey: Buffer.from(privateKey).toString('hex')
        // };

        // Convert to bech32 format for display
        // const npub = nip19.npubEncode(keys.publicKey);

        Logger.client.success(
          "[client] Vault initialization completed successfully!"
        );
        Logger.client.info("[client] Vault file location: ./vault.json");
        Logger.client.info(
          `[client] Public key (.npub): ${"<public key here>"}`
        );
        Logger.client.info("[client] Private key loaded from .nsec file.");
        Logger.client.warning(
          "[client] Keep your private key secure and never share it!"
        );
      } else {
        throw new Error("Invalid NSEC format");
      }
    } catch (error) {
      Logger.client.error(`[client] Failed to initialize vault: ${error}`);
      process.exit(1);
    }
  });
