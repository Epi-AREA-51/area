// The Better Auth instance: accounts with email and password (#12), and the OAuth connections of
// the services (#14), whose tokens it stores encrypted and refreshes
// (docs/tech-selection/backend.md, "Authentication and delegated access").

import { Logger } from "@nestjs/common";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { memoryAdapter } from "better-auth/adapters/memory";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { redactError } from "../shared/logging/redact.ts";
import { authSchema } from "./adapters/postgres/schema.ts";
import type { AuthConfig } from "./auth-config.ts";

/**
 * Better Auth answers under /api/auth, the path the browser uses: it builds the OAuth callback
 * URLs from it. nginx and the Vite dev server strip /api, so the server mounts it on /auth and
 * puts the prefix back (mount-better-auth.ts).
 */
export const BETTER_AUTH_BASE_PATH = "/api/auth";

export function createBetterAuth(config: AuthConfig, db: NodePgDatabase | undefined) {
  const logger = new Logger("BetterAuth");
  const { versioned, unversioned } = config.secrets;
  return betterAuth({
    appName: "AREA",
    // Encrypts and signs with the first of secrets; secret alone, or for what it encrypted before.
    ...(unversioned !== undefined && { secret: unversioned }),
    ...(versioned.length > 0 && { secrets: versioned.map((secret) => ({ ...secret })) }),
    baseURL: config.publicUrl,
    basePath: BETTER_AUTH_BASE_PATH,
    trustedOrigins: [...config.trustedOrigins],
    database: db
      ? drizzleAdapter(db, { provider: "pg", schema: authSchema })
      : memoryAdapter({ user: [], session: [], account: [], verification: [] }),
    emailAndPassword: { enabled: true, minPasswordLength: 8, maxPasswordLength: 128 },
    socialProviders: {
      ...(config.google && {
        // offline + consent: Google gives a refresh token, so the worker can act without the user.
        google: { ...config.google, accessType: "offline", prompt: "consent" },
      }),
      ...(config.github && { github: config.github }),
    },
    account: {
      encryptOAuthTokens: true,
      accountLinking: {
        enabled: true,
        // A service is linked only by a signed-in user who asks for it (POST /connections/...),
        // never on a sign-in that happens to share an email.
        disableImplicitLinking: true,
        // The GitHub or Google account of a service rarely has the AREA account's email.
        allowDifferentEmails: true,
      },
    },
    databaseHooks: {
      account: {
        // Google also gives an ID token, a signed proof of who the user is. Better Auth would store
        // it in clear (encryptOAuthTokens leaves it out) and nothing here reads it: not kept.
        create: { before: async () => ({ data: { idToken: null } }) },
        update: { before: async () => ({ data: { idToken: null } }) },
      },
    },
    disabledPaths: [
      // Service tokens never leave the server: the engine reads them through Auth.
      "/get-access-token",
      "/refresh-token",
      "/account-info",
      // Signing in with GitHub or Google is #13 (M3): for now they only connect services.
      "/sign-in/social",
    ],
    // Better Auth skips its Origin check when NODE_ENV is "test": keep it on, so the tests see
    // what production does.
    advanced: { disableOriginCheck: false },
    telemetry: { enabled: false },
    logger: {
      // Only the message and the error: the other details may be a whole answer of a provider.
      log: (level, message, ...details: unknown[]) => {
        const error = details.find((detail) => detail instanceof Error);
        logger[level === "info" ? "log" : level](error === undefined ? message : `${message} ${error.name}: ${error.message}`);
      },
    },
    onAPIError: {
      // Better Auth prints an unexpected error itself, right after this.
      onError: (error) => {
        redactError(error);
      },
    },
  });
}

export type BetterAuthInstance = ReturnType<typeof createBetterAuth>;
