// Public interface of the Auth module (ADR 0004): the other modules ask it who is signed in and
// for the credentials of a user's services; they never read its tables nor Better Auth.

import type { IncomingHttpHeaders } from "node:http";
import { fromNodeHeaders } from "better-auth/node";
import type { AuthConfig } from "./auth-config.ts";
import type { BetterAuthInstance } from "./create-better-auth.ts";
import { assertEncryptedToken } from "./oauth-token.ts";
import type { SecretBox } from "./secret-box.ts";
import type { ServiceSecretStore } from "./service-secret-store.ts";
import {
  grants,
  isDiscordWebhook,
  type OAuthAccount,
  SERVICE_IDS,
  SERVICES,
  scopesWithout,
  type ServiceId,
} from "./services.ts";

export type Connection = {
  readonly service: ServiceId;
  readonly method: "oauth" | "webhook";
  /** False when the server has no OAuth client for this service: it cannot be connected. */
  readonly available: boolean;
  readonly connected: boolean;
  readonly connectedAt?: Date;
};

/** A refusal the user can fix, with a sentence that can be shown to them. */
export class ConnectionError extends Error {
  readonly code: "UNAVAILABLE_SERVICE" | "WRONG_METHOD" | "INVALID_WEBHOOK" | "INVALID_RETURN_PATH";

  constructor(code: ConnectionError["code"], message: string) {
    super(message);
    this.code = code;
  }
}

type Account = OAuthAccount & {
  readonly id: string;
  readonly createdAt: Date;
  readonly accessToken?: string | null;
  readonly refreshToken?: string | null;
};

export class Auth {
  readonly #betterAuth: BetterAuthInstance;
  readonly #secrets: ServiceSecretStore;
  readonly #box: SecretBox;
  readonly #config: AuthConfig;

  constructor(betterAuth: BetterAuthInstance, secrets: ServiceSecretStore, box: SecretBox, config: AuthConfig) {
    this.#betterAuth = betterAuth;
    this.#secrets = secrets;
    this.#box = box;
    this.#config = config;
  }

  /** Better Auth's own routes (sign-up, sign-in, sign-out, session, OAuth callbacks). */
  get betterAuth(): BetterAuthInstance {
    return this.#betterAuth;
  }

  /** The signed-in user of a request, from its session cookie. */
  async userIdOf(headers: IncomingHttpHeaders): Promise<string | undefined> {
    const session = await this.#betterAuth.api.getSession({ headers: fromNodeHeaders(headers) });
    return session?.user.id;
  }

  async connections(userId: string): Promise<Connection[]> {
    const accounts = await this.#accounts(userId);
    const secrets = new Map((await this.#secrets.servicesOf(userId)).map((entry) => [entry.service, entry.createdAt]));
    return SERVICE_IDS.map((service) => {
      const definition = SERVICES[service];
      if (definition.method === "webhook") {
        const connectedAt = secrets.get(service);
        return { service, method: "webhook", available: true, connected: connectedAt !== undefined, ...(connectedAt && { connectedAt }) };
      }
      const account = latest(accounts.filter((candidate) => grants(candidate, definition)));
      return {
        service,
        method: "oauth",
        available: this.#hasClient(definition.provider),
        connected: account !== undefined,
        ...(account && { connectedAt: account.createdAt }),
      };
    });
  }

  /**
   * Starts the OAuth authorization of a service: the client sends the user to the returned URL,
   * and the provider sends them back to returnTo, a path of the web client. The cookies must reach
   * the browser with the URL: Better Auth checks its signed state cookie on the callback, and
   * refuses the connection without it (state_mismatch).
   */
  async authorizationUrl(
    headers: IncomingHttpHeaders,
    service: ServiceId,
    returnTo: string,
  ): Promise<{ readonly url: string; readonly cookies: readonly string[] }> {
    const definition = SERVICES[service];
    if (definition.method !== "oauth") {
      throw new ConnectionError("WRONG_METHOD", `${service} is connected with a webhook URL, not OAuth`);
    }
    if (!this.#hasClient(definition.provider)) {
      throw new ConnectionError("UNAVAILABLE_SERVICE", `The server has no OAuth client for ${service}`);
    }
    const callback = this.#returnUrl(returnTo);
    const errorCallback = new URL(callback);
    errorCallback.searchParams.set("connection_error", service);
    const result = await this.#betterAuth.api.linkSocialAccount({
      headers: fromNodeHeaders(headers),
      returnHeaders: true,
      body: {
        provider: definition.provider,
        scopes: [...definition.scopes],
        callbackURL: callback.href,
        errorCallbackURL: errorCallback.href,
        disableRedirect: true,
      },
    });
    return { url: result.response.url, cookies: result.headers.getSetCookie() };
  }

  async saveWebhook(userId: string, service: ServiceId, url: string): Promise<void> {
    if (SERVICES[service].method !== "webhook") {
      throw new ConnectionError("WRONG_METHOD", `${service} is connected with OAuth, not a webhook URL`);
    }
    if (!isDiscordWebhook(url)) {
      throw new ConnectionError(
        "INVALID_WEBHOOK",
        "The URL must be a Discord channel webhook: https://discord.com/api/webhooks/<id>/<token>",
      );
    }
    await this.#secrets.put(userId, service, this.#box.seal(url, { userId, service }));
  }

  /** True when the service was connected. */
  async disconnect(userId: string, service: ServiceId): Promise<boolean> {
    const definition = SERVICES[service];
    if (definition.method === "webhook") {
      return this.#secrets.delete(userId, service);
    }
    const context = await this.#betterAuth.$context;
    const accounts = (await this.#accounts(userId)).filter((account) => grants(account, definition));
    for (const account of accounts) {
      const scope = scopesWithout(account, definition);
      if (scope === undefined) {
        await context.internalAdapter.deleteAccount(account.id);
      } else {
        // Another service still uses this account: Gmail and Google Calendar can share one.
        await context.internalAdapter.updateAccount(account.id, { scope });
      }
    }
    return accounts.length > 0;
  }

  /**
   * The credential a node of this service uses for this user: an OAuth access token (refreshed
   * when it expires) or a webhook URL. Undefined when the service is not connected. Throws when the
   * stored value was altered, or encrypted with a secret the server no longer has.
   */
  async credentialFor(userId: string, service: ServiceId): Promise<string | undefined> {
    const definition = SERVICES[service];
    if (definition.method === "webhook") {
      const sealed = await this.#secrets.get(userId, service);
      return sealed === undefined ? undefined : this.#box.open(sealed, { userId, service });
    }
    const account = latest((await this.#accounts(userId)).filter((candidate) => grants(candidate, definition)));
    if (!account) {
      return undefined;
    }
    assertEncryptedToken(account.accessToken);
    assertEncryptedToken(account.refreshToken);
    const tokens = await this.#betterAuth.api.getAccessToken({ body: { accountId: account.id, userId } });
    return tokens.accessToken;
  }

  async #accounts(userId: string): Promise<Account[]> {
    const context = await this.#betterAuth.$context;
    return context.internalAdapter.findAccounts(userId);
  }

  #hasClient(provider: "github" | "google"): boolean {
    return this.#config[provider] !== undefined;
  }

  /** Only a path of the web client: an absolute URL would let anyone redirect the user elsewhere. */
  #returnUrl(returnTo: string): URL {
    if (!returnTo.startsWith("/") || returnTo.startsWith("//") || returnTo.includes("\\")) {
      throw new ConnectionError("INVALID_RETURN_PATH", "returnTo must be a path of the web client, such as /fr/services");
    }
    const url = new URL(returnTo, this.#config.publicUrl);
    if (url.origin !== new URL(this.#config.publicUrl).origin) {
      throw new ConnectionError("INVALID_RETURN_PATH", "returnTo must be a path of the web client, such as /fr/services");
    }
    return url;
  }
}

function latest(accounts: readonly Account[]): Account | undefined {
  return accounts.toSorted((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
}
