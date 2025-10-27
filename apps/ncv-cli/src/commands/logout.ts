import { Command } from "commander";
import { Logger } from "../utils/logger";
import { SessionManager } from "../utils/sessionManager";

export const logoutCommand = new Command("logout")
  .description("Logout from your account")
  .action(async () => {
    try {
      // Check if user is logged in using SessionManager
      const isLoggedIn = await SessionManager.isLoggedIn();
      if (!isLoggedIn) {
        Logger.client.info("No user is currently logged in.");
        return;
      }

      // Clear session
      await SessionManager.clearSession();

      Logger.client.success("Session cleared successfully.");
    } catch (error) {
      Logger.client.error(`Failed to logout: ${error}`);
      process.exit(1);
    }
  });
