// Auth on a real PostgreSQL database: accounts, sessions and connections survive a restart, and the
// webhook URL is stored encrypted. Runs only when TEST_DATABASE_URL is set; it empties the Auth
// tables, so never point it at a database whose data matters.

import "reflect-metadata";
import type { INestApplication } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { AppModule } from "../../../app.module.ts";
import { configureApp } from "../../../configure-app.ts";
import { Auth } from "../../auth.ts";
import { serviceSecret, user } from "./schema.ts";

const url = process.env["TEST_DATABASE_URL"];
const PUBLIC_URL = "http://localhost:8081";
const WEBHOOK = "https://discord.com/api/webhooks/123456789/abc_DEF-123";

describe.skipIf(url === undefined || url === "")("Auth on PostgreSQL", () => {
  const previous = { DATABASE_URL: process.env["DATABASE_URL"], BETTER_AUTH_SECRET: process.env["BETTER_AUTH_SECRET"] };
  const pool = new Pool({ connectionString: url });
  const db = drizzle(pool);

  async function start(): Promise<{ app: INestApplication; base: string }> {
    const app = configureApp(await NestFactory.create(AppModule, { logger: false }));
    await app.listen(0, "127.0.0.1");
    return { app, base: await app.getUrl() };
  }

  beforeAll(() => {
    process.env["DATABASE_URL"] = url;
    process.env["BETTER_AUTH_SECRET"] = "a-test-secret-of-at-least-thirty-two-characters";
  });

  afterAll(async () => {
    await pool.end();
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  test("keeps the account, the session and the encrypted webhook across a restart", async () => {
    const first = await start();
    await db.delete(user);
    const headers = { origin: PUBLIC_URL, "content-type": "application/json" };
    const signUp = await fetch(`${first.base}/auth/sign-up/email`, {
      method: "POST",
      headers,
      body: JSON.stringify({ name: "Ada", email: "ada@example.com", password: "correct horse battery" }),
    });
    expect(signUp.status).toBe(200);
    const cookie = signUp.headers.getSetCookie().map((value) => value.split(";")[0]).join("; ");
    const saved = await fetch(`${first.base}/connections/discord`, {
      method: "PUT",
      headers: { ...headers, cookie },
      body: JSON.stringify({ webhookUrl: WEBHOOK }),
    });
    expect(saved.status).toBe(200);
    await first.app.close();

    const [row] = await db.select().from(serviceSecret);
    expect(row?.secret).toBeDefined();
    expect(row?.secret).not.toContain("discord.com");

    const second = await start();
    try {
      const list = await fetch(`${second.base}/connections`, { headers: { cookie } });
      expect(list.status).toBe(200);
      expect(await list.json()).toMatchObject({ items: [{}, {}, {}, { service: "discord", connected: true }] });
      expect(await second.app.get(Auth).credentialFor(row?.userId ?? "", "discord")).toBe(WEBHOOK);
    } finally {
      await second.app.close();
    }
  });
});
