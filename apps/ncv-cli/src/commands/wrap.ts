import { password } from "@inquirer/prompts";
import { Command } from "commander";
import { CryptoEngine } from "../core/crypto";
import { KEKFactorType } from "../core/crypto/types";
import { StorageService } from "../core/storage";
import { Logger } from "../utils/logger";
import { SessionManager } from "../utils/sessionManager";

export const wrapCommand = new Command("wrap")
  .description(
    "Add a factor to an existing item (NIP-49 style password-based encryption)"
  )
  .argument("<itemId>", "The ID of the item")
  .argument("<factor>", "The factor to add")
  .option("-p, --password <password>", "Password for encrypting the factor")
  .option(
    "--kdf <algorithm>",
    "KDF algorithm for factor encryption (scrypt, argon2id, hkdf)",
    "scrypt"
  )
  .option("--kdf-params <json>", "KDF parameters as JSON string")
  .option(
    "--aead <algorithm>",
    "AEAD algorithm for factor encryption (xchacha20-poly1305)",
    "xchacha20-poly1305"
  )
  .action(async (itemId: string, factor: string, options) => {
    if (!(await SessionManager.isLoggedIn())) {
      Logger.client.error("Authentication required. Please login first.");
      return;
    }
    try {
      const itemKey = `items.${itemId}-primary`;
      Logger.client.info(`Trying to find factor: ${itemKey}`);

      const item = await StorageService.getItem(itemKey);
      if (!item) {
        Logger.client.info(
          `Primary factor not found for item ${itemKey}, cannot add new factor.`
        );
        return;
      }

      // Prompt for master password to unlock the DEK
      const masterPassword = await password({
        message: "Enter your master password to unlock the item:",
      });

      const cryptoEngine = new CryptoEngine();

      // Decrypt and deserialize the DEK payload
      const dekPayload = await cryptoEngine.deserializeDEKPayload(
        item.content as `${string}1${string}`,
        masterPassword
      );

      // Prompt for password to derive KEK for the new factor
      const encryptionPassword = await password({
        message: "Enter password for encrypting the new factor:",
      });

      // Parse KDF parameters
      let kdfParams: any = {};
      if (options.kdfParams) {
        try {
          kdfParams = JSON.parse(options.kdfParams);
        } catch (error) {
          Logger.client.error("Invalid KDF parameters JSON");
          return;
        }
      }

      // Set KDF algorithm
      const kdfAlgorithm = options.kdf;
      kdfParams.algorithm = kdfAlgorithm;

      // Derive KEK from the password (factor secret)
      const {
        kek,
        salt,
        kdfParams: finalKdfParams,
      } = await cryptoEngine.deriveKEK(
        encryptionPassword,
        KEKFactorType.PASSWORD, // or KEKFactorType.PASSWORD if you have an enum
        { kdfParams }
      );

      // Wrap the DEK with the derived KEK
      const wrappedKEK = await cryptoEngine.wrapDEK(
        { key: dekPayload.encryptedData }, // assuming dekPayload.dek is the raw DEK
        kek,
        salt,
        {
          factorType: KEKFactorType.PASSWORD,
          factorId: factor,
          kdfAlgorithm,
          kdfParams: finalKdfParams,
        }
      );

      // Append new KEK to the payload
      dekPayload.keks.push(wrappedKEK);

      // Serialize and save updated payload
      const serialized = await cryptoEngine.serializeDEKPayload(
        dekPayload,
        masterPassword
      );

      // Instead of updating the existing item, create a new item with the updated content
      const newItem = {
        id: item.id.replace(/[^/]+$/, factor),
        content: serialized,
        createdAt: Date.now(),
        type: "encrypted" as const,
      };
      await StorageService.storeItem(newItem, `items.${itemId}-${factor}`);

      Logger.client.success(
        `Factor "${factor}" added to item ${itemId} successfully.`
      );
    } catch (error) {
      Logger.client.error(`Failed to add factor to item: ${error}`);
    }
  });
