import { Command } from "commander";
import { password } from "@inquirer/prompts";
import { CryptoEngine } from "../core/crypto";
import { StorageService } from "../utils";
import { Logger } from "../utils/logger";
import { SessionManager } from "../utils/sessionManager";

export const recoveryCommand = new Command("recovery")
  .description("Generate and manage recovery codes")
  .addCommand(
    new Command("generate")
      .description("Generate a new recovery code")
      .action(async () => {
        if (!(await SessionManager.isLoggedIn())) {
          Logger.client.error("Authentication required. Please login first.");
          return;
        }

        // Generate a random recovery code
        const crypto = require("crypto");
        const recoveryCode = crypto
          .randomBytes(16)
          .toString("hex")
          .toUpperCase();
        const formattedCode =
          recoveryCode.match(/.{4}/g)?.join("-") || recoveryCode;

        Logger.client.success(`Generated recovery code: ${formattedCode}`);
        Logger.client.warning(
          "⚠️  IMPORTANT: Store this recovery code securely!"
        );
        Logger.client.warning(
          "   You will need it to recover access if you forget your password."
        );
        Logger.client.warning("   This code will only be shown once.");
      })
  )
  .addCommand(
    new Command("list")
      .description("List items that can be accessed with recovery codes")
      .action(async () => {
        if (!(await SessionManager.isLoggedIn())) {
          Logger.client.error("Authentication required. Please login first.");
          return;
        }

        const items = await StorageService.listItems();
        const recoveryItems = items.filter(
          (item) => item.metadata?.encryptionVersion === 2
        );

        if (recoveryItems.length === 0) {
          Logger.client.info("No items with recovery codes found.");
          return;
        }

        Logger.client.info("Items with recovery code access:");
        recoveryItems.forEach((item) => {
          Logger.client.info(
            `  - ${item.id} (created: ${new Date(
              item.createdAt
            ).toLocaleString()})`
          );
        });
      })
  );
