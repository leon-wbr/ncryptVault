import { ActiveSession, AuthConfig, User } from "../types";

export class SessionManager {
  private activeSessions: Map<string, ActiveSession> = new Map();
  private config: AuthConfig;

  constructor(config: AuthConfig) {
    this.config = config;
  }

  createSession(params: {
    sessionKey: string;
    user: User;
    timeout?: number;
  }): string {
    const now = Date.now();
    const timeout = params.timeout || this.config.sessionTimeout;
    const session: ActiveSession = {
      sessionKey: Buffer.from(params.sessionKey).toString("base64"),
      user: params.user,
      createdAt: now,
      expiresAt: timeout === 0 ? now : now + timeout,
      lastActivity: now,
    };

    console.log("Creating session:", params.sessionKey, session);

    this.activeSessions.set(params.sessionKey, session);
    return params.sessionKey;
  }

  validateSession(sessionToken: string): { isValid: boolean; user?: User } {
    const session = this.activeSessions.get(sessionToken);
    if (!session) return { isValid: false };

    if (Date.now() > session.expiresAt) {
      this.activeSessions.delete(sessionToken);
      return { isValid: false };
    }

    // Update last activity
    session.lastActivity = Date.now();
    return { isValid: true, user: session.user };
  }

  invalidateSession(sessionToken: string): void {
    this.activeSessions.delete(sessionToken);
  }

  cleanupExpired(): void {
    const now = Date.now();
    for (const [token, session] of this.activeSessions) {
      if (now > session.expiresAt) {
        this.activeSessions.delete(token);
      }
    }
  }
}
