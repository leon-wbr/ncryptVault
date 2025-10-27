import * as fs from 'fs';
import * as path from 'path';
import { Logger } from './logger';
import { StorageService } from '../core/storage';

export interface SessionData {
  sessionKey: string;
  username: string;
  createdAt: number;
  expiresAt?: number;
}

export class SessionManager {
  private static readonly SESSION_FILE = '.session';

  /**
   * Create a new session (login)
   */
  static async createSession(username: string, sessionKey: string): Promise<void> {
    try {
      // Store session in vault under 'sessions' key with format sessions.${username}_${sessionKey}
      const sessionData: SessionData = {
        sessionKey,
        username,
        createdAt: Date.now()
      };
      const vault = await StorageService.getVaultData();
      vault.sessions[`${username}_${sessionKey}`] = sessionData;
      await StorageService.saveVaultData(vault);
      Logger.server.success(`Session stored in vault for user: ${username}`);

      // Also store in .session file for client-side access
      const sessionPath = path.resolve(this.SESSION_FILE);
      fs.writeFileSync(sessionPath, JSON.stringify(sessionData, null, 2));

      Logger.client.success(`Session created for user: ${username}`);
    } catch (error) {
      Logger.client.error(`Failed to create session: ${error}`);
      throw error;
    }
  }

  /**
   * Get current session
   */
  static async getCurrentSession(): Promise<SessionData | null> {
    try {
      // First try to get session from vault (server-side)
      const sessionPath = path.resolve(this.SESSION_FILE);
      if (fs.existsSync(sessionPath)) {
        const data = fs.readFileSync(sessionPath, 'utf8');
        const sessionData: SessionData = JSON.parse(data);

        // Verify session exists in vault under sessions object with format sessions.${username}_${sessionKey}
        const vault = await StorageService.getVaultData();
        const vaultSessionKey = `${sessionData.username}_${sessionData.sessionKey}`;
        const vaultSessionData = vault.sessions[vaultSessionKey];
        if (vaultSessionData) {
          Logger.client.info(`Retrieved session for user: ${vaultSessionData.username}`);
          return vaultSessionData;
        }
      }
      return null;
    } catch (error) {
      Logger.client.error(`Failed to get current session: ${error}`);
      return null;
    }
  }

  /**
   * Clear session (logout)
   */
  static async clearSession(): Promise<void> {
    try {
      // Get current session to know which vault session to delete
      const currentSession = await this.getCurrentSession();
      if (currentSession) {
        // Delete from vault sessions object with format sessions.${username}_${sessionKey}
        const vault = await StorageService.getVaultData();
        const vaultSessionKey = `${currentSession.username}_${currentSession.sessionKey}`;
        delete vault.sessions[vaultSessionKey];
        await StorageService.saveVaultData(vault);
        Logger.server.success(`Session deleted from vault for user: ${currentSession.username}`);
      }

      // Clear session file
      const sessionPath = path.resolve(this.SESSION_FILE);
      if (fs.existsSync(sessionPath)) {
        fs.unlinkSync(sessionPath);
      }

      Logger.client.success('Session cleared');
    } catch (error) {
      Logger.client.error(`Failed to clear session: ${error}`);
      throw error;
    }
  }

  /**
   * Check if user is logged in
   */
  static async isLoggedIn(): Promise<boolean> {
    try {
      const session = await this.getCurrentSession();
      if (!session) return false;

      // Check if session is expired (if expiresAt is set)
      if (session.expiresAt && Date.now() > session.expiresAt) {
        await this.clearSession();
        return false;
      }

      return true;
    } catch (error) {
      Logger.client.error(`Failed to check login status: ${error}`);
      return false;
    }
  }

  /**
   * Get current user from session
   */
  static async getCurrentUser(): Promise<string | null> {
    const session = await this.getCurrentSession();
    return session ? session.username : null;
  }
}