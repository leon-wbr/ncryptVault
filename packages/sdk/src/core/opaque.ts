import { client, ready, server } from "@serenity-kit/opaque";

// Client-side OPAQUE functions
export class OpaqueClient {
  private static async ensureReady(): Promise<void> {
    await ready;
  }

  /**
   * Start OPAQUE registration
   */
  static async startRegistration(password: string) {
    await this.ensureReady();
    return client.startRegistration({ password });
  }

  /**
   * Finish OPAQUE registration
   */
  static async finishRegistration(
    password: string,
    registrationResponse: any,
    clientRegistrationState: any
  ) {
    await this.ensureReady();
    return client.finishRegistration({
      password,
      registrationResponse,
      clientRegistrationState,
    });
  }

  /**
   * Start OPAQUE login
   */
  static async startLogin(password: string) {
    await this.ensureReady();
    return client.startLogin({ password });
  }

  /**
   * Finish OPAQUE login
   */
  static async finishLogin(
    clientLoginState: any,
    loginResponse: any,
    password: string
  ) {
    await this.ensureReady();
    return client.finishLogin({
      clientLoginState,
      loginResponse,
      password,
    });
  }
}

// Server-side OPAQUE functions
export class OpaqueServer {
  private static async ensureReady(): Promise<void> {
    await ready;
  }

  /**
   * Create server setup (one-time operation)
   */
  static async createServerSetup() {
    await this.ensureReady();
    return server.createSetup();
  }

  /**
   * Create registration response
   */
  static async createRegistrationResponse(
    serverSetup: string,
    registrationRequest: any,
    userIdentifier: string
  ) {
    await this.ensureReady();
    return server.createRegistrationResponse({
      serverSetup,
      registrationRequest,
      userIdentifier,
    });
  }

  /**
   * Start login
   */
  static async startLogin(
    serverSetup: string,
    registrationRecord: string,
    startLoginRequest: any,
    userIdentifier: string
  ) {
    await this.ensureReady();
    return server.startLogin({
      serverSetup,
      registrationRecord,
      startLoginRequest,
      userIdentifier,
    });
  }

  /**
   * Finish login
   */
  static async finishLogin(
    serverLoginState: any,
    finishLoginRequest: any
  ) {
    await this.ensureReady();
    return server.finishLogin({
      serverLoginState,
      finishLoginRequest,
    });
  }
}