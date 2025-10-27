import { CryptoEngine, KEKFactorType } from "./core/crypto";
import { OpaqueClient } from "./core/opaque";
import {
  FinishLoginRequest,
  FinishRegistrationRequest,
  GetResponse,
  ListResponse,
  LoginResponse,
  RegistrationResponse,
  StartLoginResponse,
  StartRegistrationRequest,
  StartRegistrationResponse,
  VaultClientConfig,
} from "./types";

export class VaultClient {
  private serverUrl?: string;
  private cryptoEngine: CryptoEngine;
  private sessionToken?: string;

  constructor(opts: VaultClientConfig) {
    this.serverUrl = opts.serverUrl;
    this.cryptoEngine = new CryptoEngine();
  }

  setSessionToken(token: string) {
    this.sessionToken = token;
  }

  private async fetch(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<any> {
    if (!this.serverUrl) {
      throw new Error("Server URL not configured");
    }

    const url = `${this.serverUrl}${endpoint}`;
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };

    if (options.headers) {
      Object.assign(headers, options.headers);
    }

    if (this.sessionToken) {
      headers["Authorization"] = `Bearer ${this.sessionToken}`;
    }

    const response = await fetch(url, {
      headers,
      ...options,
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Request failed: ${error}`);
    }

    return response.json();
  }

  async register({
    username,
    password,
  }: {
    username: string;
    password: string;
  }): Promise<RegistrationResponse> {
    // Step 1: Use opaque.client.startRegistration to get clientRegistrationState and registrationRequest
    const { clientRegistrationState, registrationRequest } =
      await OpaqueClient.startRegistration(password);

    // Step 2: Send registrationRequest (along with userIdentifier like username) to server
    const { registrationResponse } = (await this.fetch("/auth/register/start", {
      method: "POST",
      body: JSON.stringify({
        userIdentifier: username,
        registrationRequest,
      } as StartRegistrationRequest),
    })) as StartRegistrationResponse;

    // Step 3: Use opaque.client.finishRegistration with clientRegistrationState, registrationResponse, and password to get registrationRecord
    const { registrationRecord } = await OpaqueClient.finishRegistration(
      password,
      registrationResponse,
      clientRegistrationState
    );

    // Step 4: Send registrationRecord to server for storage
    const finishResult = (await this.fetch("/auth/register/finish", {
      method: "POST",
      body: JSON.stringify({
        userIdentifier: username,
        registrationRecord,
      } as FinishRegistrationRequest),
    })) as RegistrationResponse;

    return {
      username: finishResult.username,
    };
  }

  async login({
    username,
    password,
  }: {
    username: string;
    password: string;
  }): Promise<LoginResponse> {
    // Step 1: Client starts login
    const { clientLoginState, startLoginRequest } =
      await OpaqueClient.startLogin(password);

    // Step 2: Send startLogin request to server
    const { loginResponse } = (await this.fetch("/auth/login/start", {
      method: "POST",
      body: JSON.stringify({
        userIdentifier: username,
        startLoginRequest,
      }),
    })) as StartLoginResponse;

    // Step 3: Client finishes login
    const { finishLoginRequest, sessionKey } =
      (await OpaqueClient.finishLogin(
        clientLoginState,
        loginResponse,
        password
      )) ?? {};

    if (!finishLoginRequest || !sessionKey) {
      throw new Error("Invalid username or password");
    }

    // Step 4: Send finishLogin request to server
    const finishResult = (await this.fetch("/auth/login/finish", {
      method: "POST",
      body: JSON.stringify({
        sessionKey,
        finishLoginRequest,
        userIdentifier: username,
      } satisfies FinishLoginRequest),
    })) as LoginResponse;

    return {
      sessionToken: finishResult.sessionToken,
      user: finishResult.user,
    };
  }

  async store(key: string, data: string, password: string): Promise<void> {
    // Create DEK payload with password as KEK factor
    const kekFactors = [
      {
        factorSecret: password,
        factorType: KEKFactorType.PASSWORD,
        factorId: "user-password",
        options: {
          kdfAlgorithm: "scrypt",
          kdfParams: { log_n: 16, r: 8, p: 1 },
        },
      },
    ];

    const payload = await this.cryptoEngine.createDEKPayload(data, kekFactors);
    const serializedPayload = await this.cryptoEngine.serializeDEKPayload(
      payload,
      password
    );

    await this.fetch("/vault/store", {
      method: "POST",
      body: JSON.stringify({
        key,
        serializedPayload,
      }),
    });
  }

  async get(key: string, password: string): Promise<string | null> {
    const response = (await this.fetch("/vault/get", {
      method: "POST",
      body: JSON.stringify({ key }),
    })) as GetResponse;

    if (!response.data) {
      return null;
    }

    // Deserialize and decrypt the payload
    const payload = await this.cryptoEngine.deserializeDEKPayload(
      response.data as `${string}1${string}`,
      password
    );

    console.log("DEK Payload:", payload);
    
    return await this.cryptoEngine.decryptDEKPayload(payload, password);
  }

  async list(): Promise<ListResponse> {
    return (await this.fetch("/vault/list", {
      method: "GET",
    })) as ListResponse;
  }

  async delete(key: string): Promise<void> {
    await this.fetch("/vault/delete", {
      method: "DELETE",
      body: JSON.stringify({ key }),
    });
  }
}
