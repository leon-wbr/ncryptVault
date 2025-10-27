import { password, select } from "@inquirer/prompts";
import { Command } from "commander";
import { CryptoEngine } from "../core/crypto";
import { KEKFactorType } from "../core/crypto/types";
import { StorageService } from "../utils";
import { Logger } from "../utils/logger";
import { SessionManager } from "../utils/sessionManager";

export const getCommand = new Command("get")
  .description("Retrieve a secret from the vault")
  .argument("<itemId>", "The ID of the item to retrieve")
  .option("-p, --password <password>", "Password for decryption")
  .option("--factor <type>", "Specify factor type (password, recovery_code)")
  .action(async (itemId, options) => {
    if (!(await SessionManager.isLoggedIn())) {
      Logger.client.error("Authentication required. Please login first.");
      return;
    }
    const currentSession = await SessionManager.getCurrentSession();
    if (!currentSession) {
      Logger.client.error("No active session found.");
      return;
    }
    // Get password for decryption
    const decryptionPassword =
      options.password ??
      (await password({
        message: "Enter password for decryption:",
      }));

    Logger.client.info(`Looking for item: ${itemId}`);
    
    // Try to find and decrypt the item using any available factor
    // In the new storage pattern, each factor is stored separately
    const cryptoEngine = new CryptoEngine();
    
    // Common factor patterns to try
    const factorPatterns = ['primary', 'recovery-1', 'recovery_code'];
    let foundAnyFactor = false;
    let lastError: Error | null = null;

    for (const factorPattern of factorPatterns) {
      try {
        const itemKey = `items.${itemId}-${factorPattern}`;
        Logger.client.info(`Trying to find factor: ${itemKey}`);
        
        const item = await StorageService.getItem(itemKey);
        if (!item) {
          Logger.client.info(`Factor ${factorPattern} not found, skipping...`);
          continue;
        }

        foundAnyFactor = true;
        
        // Check if the item belongs to the current user by splitting item.id
        const [ownerFromId] = item.id.split("/");
        if (ownerFromId && ownerFromId !== currentSession.username) {
          Logger.client.error(
            `Access denied: You do not have permission to access this item's ${factorPattern} factor.`
          );
          continue;
        }

        // Determine encryption version from metadata (if it exists)
        const encryptionVersion = item.metadata?.encryptionVersion || 1;

        // For KEK/DEK architecture, try to deserialize and decrypt
        // Since we store each factor separately, we need to handle the individual factors
        try {
          // Try to deserialize the individual factor payload
          const dekPayload = await cryptoEngine.deserializeDEKPayload(
            item.content as `${string}1${string}`,
            decryptionPassword
          );
          
          Logger.client.info(`Successfully deserialized ${factorPattern} factor, attempting decryption...`);
          
          // Try to decrypt using this factor
          const decryptedContent = await cryptoEngine.decryptDEKPayload(
            dekPayload,
            decryptionPassword,
            factorPattern === 'primary' ? KEKFactorType.PASSWORD : 
            factorPattern === 'recovery-1' ? KEKFactorType.RECOVERY_CODE :
            factorPattern === 'recovery_code' ? KEKFactorType.RECOVERY_CODE : undefined
          );
          
          Logger.client.info(`Retrieved secret: ${decryptedContent}`);
          return;
        } catch (factorError) {
          Logger.client.info(`Factor ${factorPattern} failed to decrypt: ${factorError}`);
          lastError = factorError as Error;
          continue; // Try next factor
        }
      } catch (itemError) {
        Logger.client.info(`Error accessing factor ${factorPattern}: ${itemError}`);
        continue;
      }
    }

    if (!foundAnyFactor) {
      Logger.client.error("Item not found.");
      return;
    }

    // If we found factors but none worked with the provided password
    Logger.client.error(
      "Decryption failed with all available factors. This could be due to an incorrect password/recovery code."
    );
    if (lastError) {
      Logger.client.info(`Last error: ${lastError.message}`);
    }
  });
