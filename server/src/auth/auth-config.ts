// Settings of the Auth module, read from the environment (server/.env.example lists them).

import { randomBytes } from "node:crypto";

export type OAuthClient = { readonly clientId: string; readonly clientSecret: string };

export type AuthConfig = {
  /** Signs the sessions and encrypts the stored credentials. At least 32 characters. */
  readonly secret: string;
  /** Origin the browser uses to reach the web client and /api, e.g. http://localhost:8081. */
  readonly publicUrl: string;
  /** Origins allowed to call /auth and to be redirected to after a connection. */
  readonly trustedOrigins: readonly string[];
  readonly google?: OAuthClient;
  readonly github?: OAuthClient;
};

const DEV_SECRET = "area-development-secret-do-not-use-in-production";

export class AuthConfigError extends Error {}

/**
 * Without BETTER_AUTH_SECRET, development uses a fixed secret, and production a random one, drawn
 * at each start (warn is told): the stack still starts, but every restart signs the users out and
 * makes the stored credentials unreadable, so they connect their services again.
 */
export function authConfigFromEnv(
  env: NodeJS.ProcessEnv = process.env,
  warn: (message: string) => void = () => {},
): AuthConfig {
  let secret = env["BETTER_AUTH_SECRET"];
  if (secret === undefined || secret === "") {
    if (env["NODE_ENV"] === "production") {
      warn("BETTER_AUTH_SECRET is not set: sessions and service connections will not survive a restart");
      secret = randomBytes(32).toString("base64");
    } else {
      secret = DEV_SECRET;
    }
  }
  if (secret.length < 32) {
    throw new AuthConfigError("BETTER_AUTH_SECRET must have at least 32 characters");
  }
  const publicUrl = new URL(env["AUTH_PUBLIC_URL"] ?? "http://localhost:8081").origin;
  const extra = (env["AUTH_TRUSTED_ORIGINS"] ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter((origin) => origin !== "")
    .map((origin) => new URL(origin).origin);
  const google = client(env, "GOOGLE");
  const github = client(env, "GITHUB");
  return {
    secret,
    publicUrl,
    trustedOrigins: [...new Set([publicUrl, ...extra])],
    ...(google && { google }),
    ...(github && { github }),
  };
}

function client(env: NodeJS.ProcessEnv, prefix: string): OAuthClient | undefined {
  const clientId = env[`${prefix}_CLIENT_ID`];
  const clientSecret = env[`${prefix}_CLIENT_SECRET`];
  return clientId && clientSecret ? { clientId, clientSecret } : undefined;
}
