// Settings of the Auth module, read from the environment (server/.env.example lists them).

import { randomBytes } from "node:crypto";

export type OAuthClient = { readonly clientId: string; readonly clientSecret: string };

/** A secret of BETTER_AUTH_SECRETS. What it encrypts carries its version, so it can be replaced. */
export type VersionedSecret = { readonly version: number; readonly value: string };

/**
 * The secrets of the server, at least 32 characters each. They sign the sessions and encrypt the
 * stored credentials. The first one of `versioned` does both; without any, `unversioned` does.
 * The others only decrypt what they encrypted earlier (docs/security/SEC-CRYPTO.md, "Key rotation").
 */
export type Secrets = {
  /** BETTER_AUTH_SECRETS, the current one first. */
  readonly versioned: readonly VersionedSecret[];
  /** BETTER_AUTH_SECRET. */
  readonly unversioned?: string;
};

export type AuthConfig = {
  readonly secrets: Secrets;
  /** Origin the browser uses to reach the web client and /api, e.g. http://localhost:8081. */
  readonly publicUrl: string;
  /** Origins allowed to call /auth and to be redirected to after a connection. */
  readonly trustedOrigins: readonly string[];
  readonly google?: OAuthClient;
  readonly github?: OAuthClient;
};

const MIN_SECRET_LENGTH = 32;

/**
 * Origin the Android client sends with its requests. Better Auth refuses a request that carries
 * the session cookie without a trusted Origin (CSRF protection), and an app has no web origin of
 * its own. A browser never sends this origin for a web page, so trusting it opens nothing to a
 * malicious site.
 */
export const MOBILE_APP_ORIGIN = "area://app";

export class AuthConfigError extends Error {}

/**
 * Without a secret in the environment, one is drawn at each start (warn is told): the server still
 * starts, but every restart signs the users out and makes the stored credentials unreadable, so
 * they connect their services again. There is no default secret in the source: anyone could then
 * decrypt a database that used it.
 */
export function authConfigFromEnv(
  env: NodeJS.ProcessEnv = process.env,
  warn: (message: string) => void = () => {},
): AuthConfig {
  let secrets = secretsFromEnv(env);
  if (secrets === undefined) {
    warn("BETTER_AUTH_SECRET is not set: sessions and service connections will not survive a restart");
    secrets = { versioned: [], unversioned: randomBytes(32).toString("base64") };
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
    secrets,
    publicUrl,
    trustedOrigins: [...new Set([publicUrl, MOBILE_APP_ORIGIN, ...extra])],
    ...(google && { google }),
    ...(github && { github }),
  };
}

/** The secrets of the environment, or undefined when it has none. The errors never quote a value. */
export function secretsFromEnv(env: NodeJS.ProcessEnv): Secrets | undefined {
  const versioned = versionedSecrets(env["BETTER_AUTH_SECRETS"] ?? "");
  const unversioned = env["BETTER_AUTH_SECRET"] ?? "";
  if (unversioned === "") {
    return versioned.length === 0 ? undefined : { versioned };
  }
  if (unversioned.length < MIN_SECRET_LENGTH) {
    throw new AuthConfigError(`BETTER_AUTH_SECRET must have at least ${MIN_SECRET_LENGTH} characters`);
  }
  return { versioned, unversioned };
}

function versionedSecrets(list: string): VersionedSecret[] {
  if (list.trim() === "") {
    return [];
  }
  const secrets = list.split(",").map((entry, index) => {
    const [, version, value] = /^(0|[1-9]\d{0,8}):(.+)$/.exec(entry.trim()) ?? [];
    if (version === undefined || value === undefined) {
      throw new AuthConfigError(`BETTER_AUTH_SECRETS: entry ${index + 1} must be written <version>:<secret>, such as 2:...`);
    }
    if (value.length < MIN_SECRET_LENGTH) {
      throw new AuthConfigError(`BETTER_AUTH_SECRETS: the secret of version ${version} must have at least ${MIN_SECRET_LENGTH} characters`);
    }
    return { version: Number(version), value };
  });
  if (new Set(secrets.map(({ version }) => version)).size !== secrets.length) {
    throw new AuthConfigError("BETTER_AUTH_SECRETS: each version must appear once");
  }
  return secrets;
}

function client(env: NodeJS.ProcessEnv, prefix: string): OAuthClient | undefined {
  const clientId = env[`${prefix}_CLIENT_ID`];
  const clientSecret = env[`${prefix}_CLIENT_SECRET`];
  return clientId && clientSecret ? { clientId, clientSecret } : undefined;
}
