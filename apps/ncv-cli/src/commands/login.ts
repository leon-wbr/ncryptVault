import { input, password } from "@inquirer/prompts";
import { client, ready, server } from "@serenity-kit/opaque";
import { Command } from "commander";
import { StorageService } from "../core/storage";
import { Logger } from "../utils/logger";
import { SessionManager } from "../utils/sessionManager";

export const loginCommand = new Command("login")
  .description("Login to your account")
  .option("--username <username>", "Username for login")
  .option("--password <password>", "Password for login")
  .action(async (options) => {
    try {
      // Get vault data
      const vaultData = await StorageService.getVaultData();

      if (!vaultData.users || Object.keys(vaultData.users).length === 0) {
        Logger.server.error('No users registered. Run "ncv register" first.');
        process.exit(1);
      }

      const username =
        options.username ??
        (await input({
          message: "Enter your username:",
          validate: (input: string) =>
            input.length > 0 || "Username is required",
        }));

      const loginPassword =
        options.password ??
        (await password({
          message: "Enter your password:",
          validate: (input: string) =>
            input.length >= 8 || "Password must be at least 8 characters",
        }));

      // Check if user exists
      const user = vaultData.users[username];
      if (!user) {
        Logger.server.error("Invalid username or password.");
        process.exit(1);
      }

      // Wait for OPAQUE to be ready
      await ready;

      // Client-side: Generate login request
      Logger.client.info(
        "Starting OPAQUE login process and sending login request..."
      );
      const { clientLoginState, startLoginRequest } = client.startLogin({
        password: loginPassword,
      });

      // Server-side: Create login response using stored registration record
      Logger.server.info("Processing login request on server side...");
      const serverSetup = vaultData.server_state.record;
      const { serverLoginState, loginResponse } = server.startLogin({
        serverSetup,
        registrationRecord: user.opaque_record,
        startLoginRequest,
        userIdentifier: username,
      });

      // Client-side: Complete login and get session key
      Logger.client.info("Received login response, completing login...");
      const loginResult = client.finishLogin({
        clientLoginState,
        loginResponse,
        password: loginPassword,
      });

      if (!loginResult) {
        Logger.client.error("Invalid username or password.");
        process.exit(1);
      }

      // Server-side: Complete login to get session key
      Logger.server.info("Completing login on server side...");
      const { sessionKey: serverSessionKey } = server.finishLogin({
        serverLoginState,
        finishLoginRequest: loginResult.finishLoginRequest,
      });

      // Convert session key to base64 string for storage
      const sessionKeyBase64 = Buffer.from(serverSessionKey).toString("base64");

      // Create session
      Logger.client.info("Creating session...");
      await SessionManager.createSession(username, sessionKeyBase64);

      Logger.client.success(`Session created for user: ${username}`);
    } catch (error) {
      Logger.client.error(`Failed to login: ${error}`);
      process.exit(1);
    }
  });
