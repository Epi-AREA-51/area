import { createServer, type Server, type Socket } from "node:net";
import { DatabaseError } from "pg";
import { afterEach, describe, expect, test, vi } from "vitest";
import { createPool } from "../shared/database/pool.ts";
import { CHECK_TIMEOUT_MS, CheckHealth } from "./check-health.ts";
import { databaseProbe, hooksProbe, oauthProviderProbe } from "./probes.ts";

const silent = { log: () => {}, warn: () => {}, error: () => {} };

describe("databaseProbe", () => {
  let server: Server | undefined;
  const sockets = new Set<Socket>();

  afterEach(async () => {
    for (const socket of sockets) socket.destroy();
    sockets.clear();
    await new Promise<void>((resolve) => {
      if (server) server.close(() => resolve());
      else resolve();
    });
    server = undefined;
  });

  /** Accepts the connections and never answers, like a frozen database. */
  async function frozenServer(): Promise<number> {
    const frozen = createServer((socket) => sockets.add(socket));
    server = frozen;
    await new Promise<void>((resolve) => frozen.listen(0, "127.0.0.1", resolve));
    const address = frozen.address();
    return typeof address === "object" && address !== null ? address.port : 0;
  }

  test("a database that accepts the connection but never answers gives an answer within a second", async () => {
    const pool = createPool(`postgres://area:secret@127.0.0.1:${await frozenServer()}/area`, silent);
    const health = new CheckHealth([databaseProbe(pool)], silent);
    const start = performance.now();
    const answer = await health.execute();
    expect(performance.now() - start).toBeLessThan(1000);
    expect(answer).toMatchObject({ status: "error", dependencies: [{ name: "database", reason: "TIMEOUT" }] });
    expect(JSON.stringify(answer)).not.toContain("secret");
  });

  test("a refused connection is UNREACHABLE", async () => {
    const port = await frozenServer();
    await new Promise<void>((resolve) => server?.close(() => resolve()));
    server = undefined;
    const pool = createPool(`postgres://area:secret@127.0.0.1:${port}/area`, silent);
    expect(await databaseProbe(pool).run()).toEqual({ status: "down", reason: "UNREACHABLE" });
    await pool.end();
  });

  test("an error PostgreSQL answers is an ERROR, without its message", async () => {
    const error = new DatabaseError('password authentication failed for user "area"', 0, "error");
    const pool = { query: vi.fn<() => Promise<never>>().mockRejectedValue(error) };
    expect(await databaseProbe(pool as never).run()).toEqual({ status: "down", reason: "ERROR" });
  });

  test("without DATABASE_URL, there is no database to check", async () => {
    expect(await databaseProbe(undefined).run()).toEqual({ status: "disabled" });
  });

  const url = process.env["TEST_DATABASE_URL"] ?? "";
  test.skipIf(url === "")("PostgreSQL is up", async () => {
    const pool = createPool(url, silent);
    try {
      expect(await databaseProbe(pool).run()).toEqual({ status: "up" });
    } finally {
      await pool.end();
    }
  });
});

test("hooksProbe gives the state of the scheduler", async () => {
  expect(await hooksProbe({ state: "running" }).run()).toEqual({ status: "up" });
  expect(await hooksProbe({ state: "off" }).run()).toEqual({ status: "disabled" });
  expect(await hooksProbe({ state: "failed" }).run()).toEqual({ status: "down", reason: "ROUND_FAILED" });
  expect(await hooksProbe({ state: "stalled" }).run()).toEqual({ status: "down", reason: "STALLED" });
});

describe("oauthProviderProbe", () => {
  const configured = { hasClient: () => true };

  test("asks the provider without following its redirection nor sending the client", async () => {
    const http = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 302 }));
    expect(await oauthProviderProbe("github", configured, http).run()).toEqual({ status: "up" });
    expect(http).toHaveBeenCalledExactlyOnceWith("https://github.com/login/oauth/authorize", {
      method: "HEAD",
      redirect: "manual",
      signal: expect.any(AbortSignal),
    });
  });

  test("a provider without an OAuth client is disabled, and not called", async () => {
    const http = vi.fn<typeof fetch>();
    expect(await oauthProviderProbe("google", { hasClient: () => false }, http).run()).toEqual({ status: "disabled" });
    expect(http).not.toHaveBeenCalled();
  });

  test("tells an error of the provider, a failed connection and a timeout apart", async () => {
    const http = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockRejectedValueOnce(new TypeError("fetch failed"))
      .mockImplementationOnce(
        (_url, init) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => reject(init.signal?.reason as Error));
          }),
      );
    const probe = oauthProviderProbe("github", configured, http);
    expect(await probe.run()).toEqual({ status: "down", reason: "ERROR" });
    expect(await probe.run()).toEqual({ status: "down", reason: "UNREACHABLE" });
    const start = performance.now();
    expect(await probe.run()).toEqual({ status: "down", reason: "TIMEOUT" });
    expect(performance.now() - start).toBeLessThan(CHECK_TIMEOUT_MS + 300);
  });
});
