import { client, ready, server } from "@serenity-kit/opaque";
import { Command } from "commander";
import { input, password } from "@inquirer/prompts";
import { StorageService } from "../core/storage";
import { Logger } from "../utils/logger";

export const registerCommand = new Command("register")
  .description("Register a new user account")
  .option("--username <username>", "Username for registration")
  .option("--password <password>", "Password for registration")
  .action(async (options) => {
    try {
      // Get vault data
      const vaultData = await StorageService.getVaultData();

      const username =
        options.username ??
        (await input({
          message: "Enter your username:",
          validate: (input: string) =>
            input.length > 0 || "Username is required",
        }));

      const registerPassword =
        options.password ??
        (await password({
          message: "Enter your password:",
          validate: (input: string) =>
            input.length >= 8 || "Password must be at least 8 characters",
        }));

      if (!options.password) {
        await password({
          message: "Confirm your password:",
          validate: (input: string) =>
            input === registerPassword || "Passwords do not match",
        });
      }

      // Check if user already exists
      if (vaultData.users && vaultData.users[username]) {
        Logger.client.error("User already exists.");
        process.exit(1);
      }

      // Initialize users section if not exists
      if (!vaultData.users) {
        vaultData.users = {};
      }

      // Wait for OPAQUE to be ready
      await ready;

      // Client-side: Generate registration request
      Logger.client.info(
        "Starting OPAQUE registration process and requesting registration..."
      );
      const { clientRegistrationState, registrationRequest } =
        client.startRegistration({ password: registerPassword });

      // Server-side: Create registration response using server state
      Logger.server.info("Processing registration request on server side...");
      const serverSetup = vaultData.server_state!.record;
      const { registrationResponse } = server.createRegistrationResponse({
        serverSetup,
        registrationRequest,
        userIdentifier: username,
      });

      // Client-side: Complete registration and get the record
      Logger.client.info(
        "Received registration response, completing registration..."
      );
      const { registrationRecord } = client.finishRegistration({
        password: registerPassword,
        registrationResponse,
        clientRegistrationState,
      });

      // Store user with OPAQUE registration record
      Logger.server.info(
        "Storing new user in vault with OPAQUE registration record..."
      );
      vaultData.users[username] = {
        username,
        opaque_record: registrationRecord.toString(),
        createdAt: Date.now(),
      };

      // Save vault
      await StorageService.saveVaultData(vaultData);

      Logger.server.success(`User "${username}" registered successfully!`);
    } catch (error) {
      Logger.server.error(`Failed to register user: ${error}`);
      process.exit(1);
    }
  });
