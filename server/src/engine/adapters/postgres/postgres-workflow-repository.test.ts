// The PostgreSQL adapter against the WorkflowRepository contract, on a real database.
// Runs only when TEST_DATABASE_URL is set: every test empties workflows, so use a throwaway database.
import { afterAll, beforeAll, beforeEach, describe } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import { workflowRepositoryContract } from "../../outbound/workflow-repository.contract.ts";
import { PostgresWorkflowRepository } from "./postgres-workflow-repository.ts";
import { workflows } from "./schema.ts";

const url = process.env["TEST_DATABASE_URL"];

describe.skipIf(url === undefined || url === "")("PostgreSQL", () => {
  const pool = new Pool({ connectionString: url });
  const db = drizzle(pool);

  beforeAll(async () => {
    await migrate(db, { migrationsFolder: new URL("../../../../drizzle", import.meta.url).pathname });
  });

  beforeEach(async () => {
    await db.delete(workflows);
  });

  afterAll(async () => {
    await pool.end();
  });

  workflowRepositoryContract("PostgresWorkflowRepository", () => new PostgresWorkflowRepository(db));
});
