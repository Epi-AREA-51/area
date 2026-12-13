// The PostgreSQL adapter against the EventStore contract, on a real database.
// Runs only when TEST_DATABASE_URL is set: every test empties trigger_events,
import { afterAll, beforeAll, beforeEach, describe } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import { eventStoreContract } from "../../outbound/event-store.contract.ts";
import { PostgresEventStore } from "./postgres-event-store.ts";
import { triggerEvents } from "./schema.ts";

const url = process.env["TEST_DATABASE_URL"];

describe.skipIf(url === undefined || url === "")("PostgreSQL", () => {
  const pool = new Pool({ connectionString: url });
  const db = drizzle(pool);

  beforeAll(async () => {
    await migrate(db, { migrationsFolder: new URL("../../../../drizzle", import.meta.url).pathname });
  });

  beforeEach(async () => {
    await db.delete(triggerEvents);
  });

  afterAll(async () => {
    await pool.end();
  });

  eventStoreContract("PostgresEventStore", () => new PostgresEventStore(db));
});
