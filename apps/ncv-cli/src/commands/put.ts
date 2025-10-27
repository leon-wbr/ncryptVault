import { Command } from "commander";
import { input, password, confirm } from "@inquirer/prompts";
import * as dotenv from "dotenv";
import { CryptoEngine } from "../core/crypto";
import { KEKFactorType } from "../core/crypto/types";
import { StorageService } from "../utils";
import { Logger } from "../utils/logger";
import { SessionManager } from "../utils/sessionManager";

dotenv.config();

export const putCommand = new Command("put")
  .description("Store a secret in the vault")
  .option("-i, --interactive", "Use interactive mode")
  .option("-f, --file <path>", "Read content from file")
  .option("-p, --password <password>", "Password for encryption")
  .option("--recovery-code <code>", "Recovery code for additional KEK")
  .option(
    "--kdf <algorithm>",
    "KDF algorithm (scrypt, argon2id, hkdf)",
    "scrypt"
  )
  .option("--kdf-params <json>", "KDF parameters as JSON string")
  .option(
    "--aead <algorithm>",
    "AEAD algorithm (xchacha20-poly1305)",
    "xchacha20-poly1305"
  )
  .action(async (options) => {
    if (!(await SessionManager.isLoggedIn())) {
      Logger.client.error("Authentication required. Please login first.");
      return;
    }
    const currentSession = await SessionManager.getCurrentSession();
    if (!currentSession) {
      Logger.client.error("No active session found.");
      return;
    }
    let content: string;

    if (options.file) {
      const fs = require("fs");
      content = fs.readFileSync(options.file, "utf8");
    } else if (options.interactive) {
      content = await input({
        message: "Enter the secret to store:",
      });
    } else {
      Logger.client.error("Please provide content via --file or --interactive");
      return;
    }

    // Use KEK/DEK architecture exclusively
    const cryptoEngine = new CryptoEngine();
    const itemId = cryptoEngine.generateItemId();

    // Get password for primary KEK
    const encryptionPassword =
      options.password ??
      (await password({
        message: "Enter password for encryption:",
      }));

    // Prepare KEK factors
    const kekFactors = [
      {
        factorSecret: encryptionPassword,
        factorType: KEKFactorType.PASSWORD,
        factorId: "primary",
      },
    ];

    // Add recovery code if provided
    let recoveryCode = options.recoveryCode;
    if (
      recoveryCode ??
      (await confirm({
        message: "Would you like to add a recovery code for additional access?",
        default: false,
      }))
    ) {
      if (!recoveryCode) {
        recoveryCode = await input({
          message: "Enter recovery code:",
        });
      }
      kekFactors.push({
        factorSecret: recoveryCode,
        factorType: KEKFactorType.RECOVERY_CODE,
        factorId: "recovery-1",
      });
    }

    Logger.client.info(`Total KEK factors prepared: ${kekFactors.length}`);
    Logger.client.info(`KEK factors: ${kekFactors.map(f => `${f.factorType}:${f.factorId}`).join(', ')}`);

    // Create DEK payload with multiple KEKs
    const dekPayload = await cryptoEngine.createDEKPayload(content, kekFactors);

    Logger.client.info(`DEK payload created with ${dekPayload.keks.length} KEKs`);

    // Serialize and encrypt the payload for storage
    // Each KEK factor has its own secret; serialize for each and store all
    const serializedPayloads = await Promise.all(
      kekFactors.map(async (factor) => {
        Logger.client.info(`Serializing payload for factor: ${factor.factorType}:${factor.factorId}`);
        return {
          factor,
          payload: await cryptoEngine.serializeDEKPayload(
            dekPayload,
            factor.factorSecret
          ),
        };
      })
    );

    Logger.client.info(`Total serialized payloads: ${serializedPayloads.length}`);

    // Store each serialized payload separately (one per KEK), sequentially
    Logger.client.info("Storing encrypted payloads on server...");
    Logger.client.info(`Total serialized payloads to store: ${serializedPayloads.length}`);
    for (let i = 0; i < serializedPayloads.length; i++) {
      const payload = serializedPayloads[i];
      if (!payload) {
        Logger.client.error(`Payload at index ${i} is undefined!`);
        continue;
      }
      
      Logger.client.info(`Processing payload ${i + 1}/${serializedPayloads.length} with factorId: ${payload.factor.factorId}, factorType: ${payload.factor.factorType}`);
      
      const itemId_key = `${currentSession.username}/${itemId}/${payload.factor.factorId}`;
      const storageKey = `items.${itemId}-${payload.factor.factorId}`;
      
      Logger.client.info(`Storing item with ID: ${itemId_key} using storage key: ${storageKey}`);
      
      await StorageService.storeItem(
        {
          id: itemId_key,
          content: payload.payload,
          createdAt: Date.now(),
          type: "encrypted",
        },
        storageKey
      );
      Logger.server.success(
        `Stored payload for factor type: ${payload.factor.factorId}`
      );
    }

    Logger.client.success(
      `Secret stored with KEK/DEK encryption. Item ID: ${itemId}`
    );
    if (options.recoveryCode) {
      Logger.client.info(`Recovery code added for additional access method.`);
    }
  });
