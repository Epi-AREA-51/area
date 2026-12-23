// Runs only when TEST_DATABASE_URL is set.
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { describe, expect, test, vi } from "vitest";
import { createPool } from "./pool.ts";

const url = process.env["TEST_DATABASE_URL"] ?? "";

describe.skipIf(url === "")("The PostgreSQL pool", () => {
  test("survives the loss of an idle connection, logs it without the URL, and reconnects", async () => {
    const name = `pool-test-${randomUUID()}`;
    const named = new URL(url);
    named.searchParams.set("application_name", name);
    const error = vi.fn<(message: string) => void>();
    const pool = createPool(named.href, { error });
    const admin = new Client({ connectionString: url });
    await admin.connect();
    try {
      await pool.query("select 1");
      expect(pool.idleCount).toBe(1);

      await admin.query("select pg_terminate_backend(pid) from pg_stat_activity where application_name = $1", [name]);

      await vi.waitFor(() => expect(error).toHaveBeenCalledOnce());
      expect(error).toHaveBeenCalledWith("Lost an idle PostgreSQL connection (57P01)");
      expect(pool.totalCount).toBe(0);
      expect((await pool.query("select 1 as alive")).rows).toEqual([{ alive: 1 }]);
    } finally {
      await admin.end();
      await pool.end();
    }
  });
});
