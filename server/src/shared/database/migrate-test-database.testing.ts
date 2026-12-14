// Vitest globalSetup (vitest.config.ts): applies the migrations of server/drizzle to the test
// database once, before the test files start. Without TEST_DATABASE_URL it does nothing, and the
// PostgreSQL tests are skipped.
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

const MIGRATIONS = new URL("../../../drizzle", import.meta.url).pathname;

export default async function migrateTestDatabase(): Promise<void> {
  const url = process.env["TEST_DATABASE_URL"];
  if (url === undefined || url === "") {
    return;
  }
  const pool = new Pool({ connectionString: url });
  try {
    await migrate(drizzle(pool), { migrationsFolder: MIGRATIONS });
  } finally {
    await pool.end();
  }
}
