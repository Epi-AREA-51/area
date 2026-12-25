// The evidence of SEC-CRYPTO (docs/security/SEC-CRYPTO.md), on a real PostgreSQL database: what a
// stolen database shows, what the logs of a full run show, an altered token, a new secret.
// GitHub and Discord are simulated, everything else is the real application. Runs only when
// TEST_DATABASE_URL is set, in a database of its own that it creates there and drops at the end.

import "reflect-metadata";
import { randomBytes } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { betterAuth } from "better-auth";
import { eq } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { AppModule } from "../../../app.module.ts";
import { configureApp } from "../../../configure-app.ts";
import { TriggerScheduler } from "../../../engine/adapters/scheduler/trigger-scheduler.ts";
import { SafeLogger } from "../../../shared/logging/safe-logger.ts";
import { Auth } from "../../auth.ts";
import { authConfigFromEnv } from "../../auth-config.ts";
import { createBetterAuth } from "../../create-better-auth.ts";
import { SecretBox } from "../../secret-box.ts";
import { reencryptSecrets } from "./reencrypt-secrets.ts";
import { account, serviceSecret } from "./schema.ts";

const server = process.env["TEST_DATABASE_URL"] ?? "";
const name = `area_crypto_${randomBytes(4).toString("hex")}`;
const PUBLIC_URL = "http://localhost:8081";
const WEBHOOK = "https://discord.com/api/webhooks/123456789/clear-webhook-token";
const GITHUB_TOKEN = "gho_clear-github-token";
const ID_TOKEN = "header.clear-id-token.signature";
const FIRST = "the-first-secret-of-at-least-32-characters";
const SECOND = "the-second-secret-of-at-least-32-characters";
const CLEAR = [WEBHOOK, "clear-webhook-token", GITHUB_TOKEN, ID_TOKEN];

function urlOf(database: string): string {
  const url = new URL(server);
  url.pathname = `/${database}`;
  return url.href;
}

/** GitHub and Discord, as far as a full run needs them; the requests to the server go through. */
function simulateServices(discord: string[]): void {
  const real = globalThis.fetch;
  vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input);
    const authorization = new Headers(init?.headers).get("authorization");
    if (url.href.startsWith("https://github.com/login/oauth/access_token")) {
      return Response.json({ access_token: GITHUB_TOKEN, token_type: "bearer", scope: "repo,read:user,user:email" });
    }
    if (url.hostname === "api.github.com" && authorization !== `Bearer ${GITHUB_TOKEN}`) {
      return new Response(null, { status: 401 });
    }
    if (url.pathname === "/user") {
      return Response.json({ id: 42, login: "ada", name: "Ada", email: "ada@github.example" });
    }
    if (url.pathname === "/user/emails") {
      return Response.json([{ email: "ada@github.example", primary: true, verified: true }]);
    }
    if (url.pathname === "/repos/ada/app/pulls") {
      const createdAt = new Date(Date.now() + 1000).toISOString();
      return Response.json([
        { id: 7, number: 7, title: "Fix login", html_url: "https://github.com/ada/app/pull/7", created_at: createdAt, base: { ref: "main" }, user: { login: "ada" } },
      ]);
    }
    if (url.hostname === "discord.com") {
      discord.push(url.origin + url.pathname);
      return Response.json({ id: "1" });
    }
    return real(input, init);
  });
}

describe.skipIf(server === "")("Encryption at rest, on PostgreSQL", () => {
  const admin = new Pool({ connectionString: server });
  const discord: string[] = [];
  const env = {
    DATABASE_URL: server === "" ? "" : urlOf(name),
    BETTER_AUTH_SECRET: FIRST,
    BETTER_AUTH_SECRETS: undefined as string | undefined,
    AUTH_PUBLIC_URL: PUBLIC_URL,
    GITHUB_CLIENT_ID: "github-client",
    GITHUB_CLIENT_SECRET: "github-secret",
    TRIGGER_POLL_SECONDS: "0",
  };
  const previous = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
  let pool: Pool;
  let db: NodePgDatabase;
  let app: INestApplication;
  let url: string;
  let cookie: string;
  let userId: string;
  let logs = "";

  function setEnv(values: Record<string, string | undefined>): void {
    for (const [key, value] of Object.entries(values)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }

  async function start(): Promise<void> {
    app = configureApp(await NestFactory.create(AppModule, { logger: new SafeLogger() }));
    await app.listen(0, "127.0.0.1");
    url = await app.getUrl();
  }

  function call(path: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers({ origin: PUBLIC_URL, cookie });
    if (init.body !== undefined) headers.set("content-type", "application/json");
    return fetch(`${url}${path}`, { ...init, headers, redirect: "manual" });
  }

  /** Every row of every table, as an attacker with a dump reads them. */
  async function dump(): Promise<string> {
    const tables = await pool.query<{ name: string }>(
      "SELECT quote_ident(table_name) AS name FROM information_schema.tables WHERE table_schema = 'public'",
    );
    const rows = await Promise.all(
      tables.rows.map((table) => pool.query<{ row: string }>(`SELECT row_to_json(t)::text AS row FROM ${table.name} t`)),
    );
    return rows.flatMap((result) => result.rows.map(({ row }) => row)).join("\n");
  }

  async function storedTokens(): Promise<{ github: string; discord: string }> {
    const [github] = await db.select().from(account).where(eq(account.providerId, "github"));
    const [secret] = await db.select().from(serviceSecret);
    return { github: github?.accessToken ?? "", discord: secret?.secret ?? "" };
  }

  /** What `node dist/reencrypt-secrets.js` does, with the current environment. */
  function reencrypt() {
    const config = authConfigFromEnv();
    return reencryptSecrets(db, createBetterAuth(config, db), new SecretBox(config.secrets));
  }

  beforeAll(async () => {
    await admin.query(`CREATE DATABASE ${name}`);
    pool = new Pool({ connectionString: urlOf(name) });
    db = drizzle(pool);
    await migrate(db, { migrationsFolder: new URL("../../../../drizzle", import.meta.url).pathname });
    simulateServices(discord);
    setEnv(env);
    const keep = (chunk: unknown) => {
      logs += String(chunk);
      return true;
    };
    vi.spyOn(process.stdout, "write").mockImplementation(keep);
    vi.spyOn(process.stderr, "write").mockImplementation(keep);
    vi.spyOn(console, "error").mockImplementation((...values: unknown[]) => {
      logs += values.map((value) => (value instanceof Error ? `${value.stack} ${JSON.stringify(value)}` : String(value))).join(" ");
    });
    cookie = "";
    await start();
    const signUp = await call("/auth/sign-up/email", {
      method: "POST",
      body: JSON.stringify({ name: "Ada", email: "ada@example.com", password: "correct horse battery" }),
    });
    cookie = signUp.headers.getSetCookie().map((value) => value.split(";")[0]).join("; ");
    userId = ((await signUp.json()) as { user: { id: string } }).user.id;
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    setEnv(previous);
    await app.close();
    await pool.end();
    await admin.query(`DROP DATABASE ${name}`);
    await admin.end();
  });

  test("before: without encryption, a dump gives the tokens", async () => {
    const { options } = app.get(Auth).betterAuth;
    const unprotected = betterAuth({ ...options, databaseHooks: {}, account: { ...options.account, encryptOAuthTokens: false } });
    const { internalAdapter } = await unprotected.$context;
    const row = await internalAdapter.createAccount({
      userId, providerId: "google", accountId: "before", accessToken: GITHUB_TOKEN, idToken: ID_TOKEN,
    });
    await db.insert(serviceSecret).values({ userId, service: "discord", secret: WEBHOOK });

    const stolen = await dump();
    for (const secret of CLEAR) {
      expect(stolen).toContain(secret);
    }

    await internalAdapter.deleteAccount(row.id);
    await db.delete(serviceSecret);
  });

  test("after: the same connections leave only ciphertext in a dump", async () => {
    const authorize = await call("/connections/github/authorize", { method: "POST", body: JSON.stringify({ returnTo: "/fr/services" }) });
    const state = new URL(((await authorize.json()) as { url: string }).url).searchParams.get("state") ?? "";
    cookie += `; ${authorize.headers.getSetCookie().map((value) => value.split(";")[0]).join("; ")}`;
    const callback = await call(`/auth/callback/github?code=one-time-code&state=${state}`);
    expect(callback.headers.get("location")).toBe(`${PUBLIC_URL}/fr/services`);
    const discordSaved = await call("/connections/discord", { method: "PUT", body: JSON.stringify({ webhookUrl: WEBHOOK }) });
    expect(discordSaved.status).toBe(200);
    // Google's ID token, on a first connection and on a refresh.
    const { internalAdapter } = await app.get(Auth).betterAuth.$context;
    const google = await internalAdapter.createAccount({ userId, providerId: "google", accountId: "after", idToken: ID_TOKEN });
    await internalAdapter.updateAccount(google.id, { idToken: ID_TOKEN });

    const stolen = await dump();
    for (const secret of [...CLEAR, FIRST]) {
      expect(stolen).not.toContain(secret);
    }
    const stored = await storedTokens();
    expect(stored.github).toMatch(/^[0-9a-f]{80,}$/);
    expect(stored.discord).toMatch(/^v2:-:/);
  });

  test("a full run uses the tokens, and logs none of them, in clear or encrypted", async () => {
    const created = await call("/workflows", {
      method: "POST",
      body: JSON.stringify({
        name: "PR to Discord",
        nodes: [
          { name: "trigger", type: "github.pr_opened", params: { repository: "ada/app" } },
          { name: "notify", type: "discord.send_message", params: { content: "New PR: {{ trigger.title }}" } },
        ],
        links: [{ from: "trigger", to: "notify" }],
      }),
    });
    const { id } = (await created.json()) as { id: string };
    expect((await call(`/workflows/${id}`, { method: "PATCH", body: '{"enabled":true}' })).status).toBe(200);

    await app.get(TriggerScheduler).runRound();

    expect(discord).toEqual([WEBHOOK]);
    expect(logs).toContain(`Workflow ${id} ran for event 7: success`);
    for (const secret of [...CLEAR, ...Object.values(await storedTokens())]) {
      expect(logs).not.toContain(secret);
    }
  });

  test("an altered byte is refused: the run stops, and nothing is sent", async () => {
    const stored = await storedTokens();
    const auth = app.get(Auth);
    const alter = (value: string, character: string) => value.slice(0, 30) + (value[30] === character ? "0" : character) + value.slice(31);
    const sentBefore = discord.length;

    // "z" is not hexadecimal: Better Auth alone would take the value for a token in clear.
    for (const character of ["a", "z"]) {
      await db.update(account).set({ accessToken: alter(stored.github, character) }).where(eq(account.providerId, "github"));
      await expect(auth.credentialFor(userId, "github")).rejects.toThrow(/Failed to get a valid access token|not in its encrypted form/);
    }
    await db.update(serviceSecret).set({ secret: alter(stored.discord, "A") });
    await expect(auth.credentialFor(userId, "discord")).rejects.toThrow("unable to authenticate data");
    await app.get(TriggerScheduler).runRound();
    expect(logs).toContain("The github connection could not be read: connect github again on the Services page");
    expect(discord).toHaveLength(sentBefore);
    expect(await reencrypt()).toMatchObject({
      checked: 2,
      reencrypted: 0,
      unreadable: [`github accessToken of user ${userId}`, `discord secret of user ${userId}`],
    });

    await db.update(account).set({ accessToken: stored.github }).where(eq(account.providerId, "github"));
    await db.update(serviceSecret).set({ secret: stored.discord });
    expect(await auth.credentialFor(userId, "github")).toBe(GITHUB_TOKEN);
  });

  test("a new secret: the old values still open, are encrypted again, then the old secret can go", async () => {
    const before = await storedTokens();
    const connectedAt = await db.select({ at: serviceSecret.createdAt }).from(serviceSecret);
    await app.close();
    setEnv({ BETTER_AUTH_SECRETS: `2:${SECOND}` });
    await start();
    expect(await app.get(Auth).credentialFor(userId, "github")).toBe(GITHUB_TOKEN);
    expect(await app.get(Auth).credentialFor(userId, "discord")).toBe(WEBHOOK);
    expect((await call("/connections")).status).toBe(401); // Everyone signs in again.

    expect(await reencrypt()).toEqual({ checked: 2, reencrypted: 2, changed: 0, unreadable: [] });
    expect(await reencrypt()).toEqual({ checked: 2, reencrypted: 0, changed: 0, unreadable: [] });
    const after = await storedTokens();
    expect(after.github).toMatch(/^\$ba\$2\$[0-9a-f]+$/);
    expect(after.discord).toMatch(/^v2:2:/);
    expect(await db.select({ at: serviceSecret.createdAt }).from(serviceSecret)).toEqual(connectedAt);

    await app.close();
    setEnv({ BETTER_AUTH_SECRET: undefined });
    await start();
    expect(await app.get(Auth).credentialFor(userId, "github")).toBe(GITHUB_TOKEN);
    expect(await app.get(Auth).credentialFor(userId, "discord")).toBe(WEBHOOK);

    // A backup taken before is only readable with the first secret, which the server forgot.
    await db.update(account).set({ accessToken: before.github }).where(eq(account.providerId, "github"));
    await expect(app.get(Auth).credentialFor(userId, "github")).rejects.toThrow(/Failed to get a valid access token|not in its encrypted form/);
    await db.update(account).set({ accessToken: after.github }).where(eq(account.providerId, "github"));
  });

  test("a failed query does not log its values", async () => {
    const signIn = await call("/auth/sign-in/email", {
      method: "POST",
      body: JSON.stringify({ email: "ada@example.com", password: "correct horse battery" }),
    });
    cookie = signIn.headers.getSetCookie().map((value) => value.split(";")[0]).join("; ");
    const { token } = (await signIn.json()) as { token: string };
    logs = "";

    // A session token, through Better Auth's logger.
    await pool.query("ALTER TABLE session RENAME TO session_gone");
    expect((await call("/connections")).status).toBe(500);
    await pool.query("ALTER TABLE session_gone RENAME TO session");
    // An encrypted webhook, through the error filter of the application.
    await pool.query("ALTER TABLE service_secret RENAME TO service_secret_gone");
    expect((await call("/connections/discord", { method: "PUT", body: JSON.stringify({ webhookUrl: WEBHOOK }) })).status).toBe(500);
    await pool.query("ALTER TABLE service_secret_gone RENAME TO service_secret");
    // An email address, printed by Better Auth's router without any logger.
    await pool.query('ALTER TABLE "user" RENAME TO user_gone');
    const refused = await call("/auth/sign-in/email", { method: "POST", body: JSON.stringify({ email: "ada@example.com", password: "x" }) });
    expect(refused.status).toBe(500);
    await pool.query('ALTER TABLE user_gone RENAME TO "user"');

    expect(logs).toContain('from "session"');
    expect(logs).toContain('insert into "service_secret"');
    expect(logs).toContain("SERVER_ERROR");
    for (const value of [token, "v2:2:", WEBHOOK, "ada@example.com"]) {
      expect(logs).not.toContain(value);
    }
  });
});
