// Command: encrypts the stored service credentials again with the current secret, and checks that
// all of them can be read. Run it with the environment of the server, for example
// `docker compose exec api node dist/reencrypt-secrets.js`. Exits with 1 when something is left to do.

import { Logger } from "@nestjs/common";
import { drizzle } from "drizzle-orm/node-postgres";
import { reencryptSecrets } from "./auth/adapters/postgres/reencrypt-secrets.ts";
import { authConfigFromEnv, secretsFromEnv } from "./auth/auth-config.ts";
import { createBetterAuth } from "./auth/create-better-auth.ts";
import { SecretBox } from "./auth/secret-box.ts";
import { createPool } from "./shared/database/pool.ts";
import { redactError } from "./shared/logging/redact.ts";
import { SafeLogger } from "./shared/logging/safe-logger.ts";

Logger.overrideLogger(new SafeLogger());

const url = process.env["DATABASE_URL"] ?? "";
if (url === "" || secretsFromEnv(process.env) === undefined) {
  console.error("Set DATABASE_URL, and BETTER_AUTH_SECRETS or BETTER_AUTH_SECRET: the values the server uses.");
  process.exit(1);
}

const pool = createPool(url, new Logger("Database"));
try {
  const db = drizzle(pool);
  const config = authConfigFromEnv();
  const report = await reencryptSecrets(db, createBetterAuth(config, db), new SecretBox(config.secrets));
  console.log(`${report.checked} secrets checked, ${report.reencrypted} encrypted again with the current secret`);
  if (report.changed > 0) {
    console.error(`${report.changed} changed in the meantime: run this command again`);
  }
  for (const name of report.unreadable) {
    console.error(`Cannot be decrypted (altered, or its secret is missing): ${name}`);
  }
  if (report.changed > 0 || report.unreadable.length > 0) {
    process.exitCode = 1;
  } else {
    console.log("Every secret uses the current one: the older ones can be removed from the configuration");
  }
} catch (error) {
  redactError(error);
  console.error("Stopped before the end, run this command again:", error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
