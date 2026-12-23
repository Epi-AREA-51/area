// Without an "error" listener, a database stop ends the process (#197).
import type { Logger } from "@nestjs/common";
import { Pool } from "pg";

const CONNECTION_TIMEOUT_MS = 5_000;

export function createPool(connectionString: string, logger: Pick<Logger, "error">): Pool {
  const pool = new Pool({ connectionString, connectionTimeoutMillis: CONNECTION_TIMEOUT_MS });
  // Code only: the message may name the host or the user.
  pool.on("error", (error: Error & { code?: string }) => {
    logger.error(`Lost an idle PostgreSQL connection (${error.code ?? "no code"})`);
  });
  return pool;
}
