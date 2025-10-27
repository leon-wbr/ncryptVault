import { OpaqueServer } from "./core/opaque";
import { SessionManager } from "./core/sessions";
import { StorageService } from "./core/storage";
import {
  AuthConfig,
  FinishLoginRequest,
  FinishRegistrationRequest,
  FinishRegistrationResponse,
  GetRequest,
  GetResponse,
  ListResponse,
  LoginResponse,
  StartLoginRequest,
  StartLoginResponse,
  StartRegistrationRequest,
  StartRegistrationResponse,
  StoreRequest,
  User,
  VaultServerConfig,
} from "./types";

export class VaultServer {
  private serverSetup?: string;
  private loginStates: Map<string, any> = new Map();
  private sessionManager: SessionManager;
  private authConfig: AuthConfig = {
    sessionTimeout: 24 * 60 * 60 * 1000, // 24 hours
  };
  private storageService: StorageService;

  constructor(opts: VaultServerConfig) {
    this.serverSetup = opts.serverSetup;
    this.storageService = new StorageService(opts.storageAdapter);
    this.sessionManager = new SessionManager({
      ...this.authConfig,
      ...(opts.authConfig || {}),
    });
  }

  async startRegistration({
    userIdentifier,
    registrationRequest,
  }: StartRegistrationRequest): Promise<StartRegistrationResponse> {
    const vaultData = await StorageService.getVaultData();

    // Check if user already exists
    if (vaultData.users && vaultData.users[userIdentifier]) {
      throw new Error("User already exists");
    }

    // Server-side: Create registration response
    const serverSetup = this.serverSetup || vaultData.server_state.record;
    const { registrationResponse } =
      await OpaqueServer.createRegistrationResponse(
        serverSetup,
        registrationRequest,
        userIdentifier
      );

    return { registrationResponse };
  }

  async finishRegistration({
    userIdentifier,
    registrationRecord,
  }: FinishRegistrationRequest): Promise<FinishRegistrationResponse> {
    const vaultData = await StorageService.getVaultData();

    // Check if user already exists
    if (vaultData.users && vaultData.users[userIdentifier]) {
      throw new Error("User already exists");
    }

    // Initialize users section if not exists
    if (!vaultData.users) {
      vaultData.users = {};
    }

    // Store user with OPAQUE registration record
    vaultData.users[userIdentifier] = {
      username: userIdentifier,
      opaque_record: registrationRecord,
      createdAt: Date.now(),
    };

    await StorageService.saveVaultData(vaultData);

    return {
      userIdentifier,
    };
  }

  async startLogin({
    userIdentifier,
    startLoginRequest,
  }: StartLoginRequest): Promise<StartLoginResponse> {
    const vaultData = await StorageService.getVaultData();

    // Check if user exists
    const user = vaultData.users[userIdentifier];
    if (!user) {
      throw new Error("Invalid username");
    }

    // Server-side: Create login response
    const serverSetup = this.serverSetup || vaultData.server_state.record;
    const { serverLoginState, loginResponse } = await OpaqueServer.startLogin(
      serverSetup,
      user.opaque_record,
      startLoginRequest,
      userIdentifier
    );

    // Store server login state for this session
    this.loginStates.set(user.username, serverLoginState);

    return { loginResponse };
  }

  async finishLogin({
    userIdentifier,
    sessionKey: clientSessionKey,
    finishLoginRequest,
  }: FinishLoginRequest): Promise<LoginResponse> {
    const serverLoginState = this.loginStates.get(userIdentifier);
    if (!serverLoginState) {
      throw new Error("Invalid session");
    }

    // Server-side: Complete login to get session key
    const { sessionKey } = await OpaqueServer.finishLogin(
      serverLoginState,
      finishLoginRequest
    );

    if (sessionKey !== clientSessionKey) {
      throw new Error("Session key mismatch");
    }

    this.loginStates.delete(userIdentifier);

    const vaultData = await StorageService.getVaultData();
    const user = vaultData.users[userIdentifier];

    if (!user) {
      throw new Error("Invalid username");
    }

    // Create authenticated session
    const sessionToken = this.sessionManager.createSession({
      sessionKey,
      user: user,
    });

    return { sessionToken, user };
  }

  async storeData(request: StoreRequest, user?: User): Promise<void> {
    // Validate that the serialized payload is properly formatted
    if (
      !request.serializedPayload ||
      typeof request.serializedPayload !== "string"
    ) {
      throw new Error("Invalid serialized payload: must be a non-empty string");
    }

    // Basic validation - check if it looks like a Bech32-encoded string (starts with ncryptsec)
    if (!request.serializedPayload.startsWith("ncryptsec")) {
      throw new Error(
        "Invalid serialized payload: must be a valid ncryptsec Bech32-encoded string"
      );
    }

    console.log(
      `Storing item with key: ${request.key} for user: ${user?.username}`
    );

    // Store the pre-encrypted serialized payload directly (encryption handled client-side)
    await StorageService.storeItem(
      {
        id: crypto.randomUUID(),
        content: request.serializedPayload,
        createdAt: Date.now(),
        type: "encrypted",
        metadata: {
          encryptionVersion: 2,
          user: user?.username, // Associate with authenticated user
        },
      },
      request.key
    );
  }

  async getData(request: GetRequest, user?: User): Promise<GetResponse> {
    const item = await StorageService.getItem(request.key);
    if (!item) {
      return { data: null };
    }

    // Check if item belongs to the authenticated user
    if (user && item.metadata?.user && item.metadata.user !== user.username) {
      return { data: null }; // User can only access their own items
    }

    // Return encrypted data directly (decryption handled client-side)
    return { data: item.content as string };
  }

  async listData(user?: User): Promise<ListResponse> {
    const items = await StorageService.listItems();
    // Filter items to only show those belonging to the authenticated user
    const filteredItems = user
      ? items.filter((item) => item.metadata?.user === user.username)
      : items;
    return { items: filteredItems };
  }

  async deleteData(key: string, user?: User): Promise<void> {
    const item = await StorageService.getItem(key);
    if (!item) {
      throw new Error("Item not found");
    }

    // Check if item belongs to the authenticated user
    if (user && item.metadata?.user && item.metadata.user !== user.username) {
      throw new Error("Access denied: item belongs to another user");
    }

    await StorageService.deleteItem(key);
  }

  private authenticate(handler: Function) {
    return async (req: any, res: any) => {
      try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith("Bearer ")) {
          return res
            .status(401)
            .json({ error: "Missing or invalid authorization header" });
        }

        const sessionToken = authHeader.substring(7); // Remove 'Bearer '
        const validation = this.sessionManager.validateSession(sessionToken);

        if (!validation.isValid) {
          return res.status(401).json({ error: "Invalid or expired session" });
        }

        req.user = validation.user;
        return handler(req, res);
      } catch (error) {
        return res.status(500).json({ error: "Authentication error" });
      }
    };
  }

  // Handlers for HTTP requests
  handlers() {
    return async (req: any, res: any) => {
      // Handle OPTIONS requests for CORS preflight
      if (req.method === "OPTIONS") {
        res.status(200).end();
        return;
      }

      const url = new URL(req.url, `http://${req.headers.host}`);
      const path = url.pathname.replace(/^\/api\/?/, ""); // Remove /api prefix

      try {
        // Handle auth routes
        if (path.startsWith("auth/")) {
          const authPath = path.replace("auth/", "");
          switch (`${req.method} ${authPath}`) {
            case "POST register/start":
              const startRegResult = await this.startRegistration(req.body);
              res.json(startRegResult);
              break;

            case "POST register/finish":
              await this.finishRegistration(req.body);
              res.json({ success: true });
              break;

            case "POST login/start":
              const startLoginResult = await this.startLogin(req.body);
              res.json(startLoginResult);
              break;

            case "POST login/finish":
              const finishLoginResult = await this.finishLogin(req.body);
              res.json({
                sessionToken: finishLoginResult.sessionToken,
                user: finishLoginResult.user,
              });
              break;

            default:
              res.status(404).json({ error: "Auth route not found" });
          }
        }

        // Handle vault routes (protected)
        else if (path.startsWith("vault/")) {
          const vaultPath = path.replace("vault/", "");
          switch (`${req.method} ${vaultPath}`) {
            case "POST store":
              // Authenticate
              const authHeader = req.headers.authorization;
              if (!authHeader || !authHeader.startsWith("Bearer ")) {
                return res
                  .status(401)
                  .json({ error: "Missing or invalid authorization header" });
              }
              const sessionToken = authHeader.substring(7);
              const validation =
                this.sessionManager.validateSession(sessionToken);
              if (!validation.isValid) {
                return res
                  .status(401)
                  .json({ error: "Invalid or expired session" });
              }
              req.user = validation.user;

              await this.storeData(req.body, req.user);
              res.json({ success: true });
              break;

            case "POST get":
              // Authenticate
              const getAuthHeader = req.headers.authorization;
              if (!getAuthHeader || !getAuthHeader.startsWith("Bearer ")) {
                return res
                  .status(401)
                  .json({ error: "Missing or invalid authorization header" });
              }
              const getSessionToken = getAuthHeader.substring(7);
              const getValidation =
                this.sessionManager.validateSession(getSessionToken);
              if (!getValidation.isValid) {
                return res
                  .status(401)
                  .json({ error: "Invalid or expired session" });
              }
              req.user = getValidation.user;

              const getResult = await this.getData(req.body, req.user);
              res.json(getResult);
              break;

            case "GET list":
              // Authenticate
              const listAuthHeader = req.headers.authorization;
              if (!listAuthHeader || !listAuthHeader.startsWith("Bearer ")) {
                return res
                  .status(401)
                  .json({ error: "Missing or invalid authorization header" });
              }
              const listSessionToken = listAuthHeader.substring(7);
              const listValidation =
                this.sessionManager.validateSession(listSessionToken);
              if (!listValidation.isValid) {
                return res
                  .status(401)
                  .json({ error: "Invalid or expired session" });
              }
              req.user = listValidation.user;

              const listResult = await this.listData(req.user);
              res.json(listResult);
              break;

            case "DELETE delete":
              // Authenticate
              const deleteAuthHeader = req.headers.authorization;
              if (
                !deleteAuthHeader ||
                !deleteAuthHeader.startsWith("Bearer ")
              ) {
                return res
                  .status(401)
                  .json({ error: "Missing or invalid authorization header" });
              }
              const deleteSessionToken = deleteAuthHeader.substring(7);
              const deleteValidation =
                this.sessionManager.validateSession(deleteSessionToken);
              if (!deleteValidation.isValid) {
                return res
                  .status(401)
                  .json({ error: "Invalid or expired session" });
              }
              req.user = deleteValidation.user;

              await this.deleteData(req.body.key, req.user);
              res.json({ success: true });
              break;

            default:
              res.status(404).json({ error: "Vault route not found" });
          }
        } else {
          res.status(404).json({ error: "Route not found" });
        }
      } catch (error: any) {
        const statusCode =
          error.message.includes("Invalid username") ||
          error.message.includes("Invalid session") ||
          error.message.includes("Invalid or expired session")
            ? 401
            : 400;
        res.status(statusCode).json({ error: error.message });
      }
    };
  }
}
