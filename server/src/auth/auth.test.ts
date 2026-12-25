import "reflect-metadata";
import type { INestApplication } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { symmetricEncrypt } from "better-auth/crypto";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { AppModule } from "../app.module.ts";
import { configureApp } from "../configure-app.ts";
import { ErrorResponse } from "../shared/contract/index.ts";
import { Auth } from "./auth.ts";
import { MOBILE_APP_ORIGIN } from "./auth-config.ts";

const PUBLIC_URL = "http://localhost:8081";
const WEBHOOK = "https://discord.com/api/webhooks/123456789/abc_DEF-123";
const ENV = {
  AUTH_PUBLIC_URL: PUBLIC_URL,
  GITHUB_CLIENT_ID: "github-client",
  GITHUB_CLIENT_SECRET: "github-secret",
  GOOGLE_CLIENT_ID: undefined,
  GOOGLE_CLIENT_SECRET: undefined,
  DATABASE_URL: undefined,
};

describe("Auth over HTTP (in memory)", () => {
  let app: INestApplication;
  let url: string;
  let cookie: string;
  const previous: Record<string, string | undefined> = {};

  async function call(path: string, init: RequestInit = {}, withCookie = true): Promise<Response> {
    const headers = new Headers(init.headers);
    headers.set("origin", PUBLIC_URL);
    if (init.body !== undefined) headers.set("content-type", "application/json");
    if (withCookie) headers.set("cookie", cookie);
    return fetch(`${url}${path}`, { ...init, headers });
  }

  async function signUp(email: string): Promise<{ cookie: string; userId: string }> {
    const response = await call(
      "/auth/sign-up/email",
      { method: "POST", body: JSON.stringify({ name: "Ada", email, password: "correct horse battery" }) },
      false,
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as { user: { id: string } };
    const session = response.headers.getSetCookie().map((value) => value.split(";")[0]).join("; ");
    return { cookie: session, userId: body.user.id };
  }

  beforeAll(async () => {
    for (const [key, value] of Object.entries(ENV)) {
      previous[key] = process.env[key];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    app = configureApp(await NestFactory.create(AppModule, { logger: false }));
    await app.listen(0, "127.0.0.1");
    url = await app.getUrl();
    ({ cookie } = await signUp("ada@example.com"));
  });

  afterAll(async () => {
    await app.close();
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  test("signs up, then reads the session under /auth", async () => {
    const response = await call("/auth/get-session");
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ user: { email: "ada@example.com" } });
  });

  test("signs the Android client in and out with its own Origin, and refuses others", async () => {
    const signIn = await fetch(`${url}/auth/sign-in/email`, {
      method: "POST",
      headers: { origin: MOBILE_APP_ORIGIN, "content-type": "application/json" },
      body: JSON.stringify({ email: "ada@example.com", password: "correct horse battery" }),
    });
    expect(signIn.status).toBe(200);
    const session = signIn.headers.getSetCookie().map((value) => value.split(";")[0]).join("; ");
    const signOut = (origin: string) =>
      fetch(`${url}/auth/sign-out`, {
        method: "POST",
        headers: { cookie: session, origin, "content-type": "application/json" },
        body: "{}",
      });

    expect((await signOut("https://evil.example")).status).toBe(403);
    expect((await signOut(MOBILE_APP_ORIGIN)).status).toBe(200);
    const after = await fetch(`${url}/auth/get-session`, { headers: { cookie: session } });
    expect(await after.json()).toBeNull();
  });

  test("refuses the connections without a session, with a JSON ErrorResponse", async () => {
    const response = await call("/connections", {}, false);
    expect(response.status).toBe(401);
    expect(ErrorResponse.parse(await response.json())).toMatchObject({ statusCode: 401 });
  });

  test("lists every service, available when the server has its OAuth client", async () => {
    const response = await call("/connections");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      items: [
        { service: "github", method: "oauth", available: true, connected: false },
        { service: "gmail", method: "oauth", available: false, connected: false },
        { service: "google_calendar", method: "oauth", available: false, connected: false },
        { service: "discord", method: "webhook", available: true, connected: false },
      ],
    });
  });

  test("connects Discord with a webhook URL, keeps it encrypted, and disconnects it", async () => {
    const refused = await call("/connections/discord", {
      method: "PUT",
      body: JSON.stringify({ webhookUrl: "https://evil.example/api/webhooks/1/a" }),
    });
    expect(refused.status).toBe(400);
    expect(await refused.json()).toMatchObject({ issues: [{ path: "webhookUrl", code: "INVALID_WEBHOOK" }] });

    const saved = await call("/connections/discord", { method: "PUT", body: JSON.stringify({ webhookUrl: WEBHOOK }) });
    expect(saved.status).toBe(200);
    expect(await saved.json()).toMatchObject({ service: "discord", connected: true, connectedAt: expect.any(String) });

    const userId = await app.get(Auth).userIdOf({ cookie });
    expect(userId).toBeDefined();
    expect(await app.get(Auth).credentialFor(userId ?? "", "discord")).toBe(WEBHOOK);

    expect((await call("/connections/discord", { method: "DELETE" })).status).toBe(204);
    expect((await call("/connections/discord", { method: "DELETE" })).status).toBe(404);
    expect(await app.get(Auth).credentialFor(userId ?? "", "discord")).toBeUndefined();
  });

  test("starts the GitHub authorization with the callback the browser can reach", async () => {
    const response = await call("/connections/github/authorize", {
      method: "POST",
      body: JSON.stringify({ returnTo: "/fr/services" }),
    });
    expect(response.status).toBe(200);
    const authorize = new URL(((await response.json()) as { url: string }).url);
    expect(authorize.origin + authorize.pathname).toBe("https://github.com/login/oauth/authorize");
    expect(authorize.searchParams.get("redirect_uri")).toBe(`${PUBLIC_URL}/api/auth/callback/github`);
    expect(authorize.searchParams.get("scope")?.split(" ")).toContain("repo");
  });

  test("gives the browser the state cookie the callback checks", async () => {
    const response = await call("/connections/github/authorize", {
      method: "POST",
      body: JSON.stringify({ returnTo: "/fr/services" }),
    });
    const state = new URL(((await response.json()) as { url: string }).url).searchParams.get("state");
    const stateCookie = response.headers.getSetCookie().find((value) => /^[^=]*state=/.test(value));

    expect(stateCookie).toBeDefined();
    expect(stateCookie).toMatch(/; HttpOnly/i);
    expect(decodeURIComponent(stateCookie?.split(";")[0]?.split("=")[1] ?? "")).toMatch(new RegExp(`^${state}\\.`));
  });

  test("refuses the callback of an authorization started in another browser", async () => {
    const response = await call("/connections/github/authorize", {
      method: "POST",
      body: JSON.stringify({ returnTo: "/fr/services" }),
    });
    const state = new URL(((await response.json()) as { url: string }).url).searchParams.get("state") ?? "";

    const callback = await call(`/auth/callback/github?code=anything&state=${state}`, { redirect: "manual" });

    expect(callback.status).toBe(302);
    expect(callback.headers.get("location")).toContain("connection_error=github");
  });

  test("refuses a return path outside the web client, and a service without its client", async () => {
    const outside = await call("/connections/github/authorize", {
      method: "POST",
      body: JSON.stringify({ returnTo: "//evil.example/steal" }),
    });
    expect(outside.status).toBe(400);
    expect(await outside.json()).toMatchObject({ issues: [{ path: "returnTo", code: "INVALID_RETURN_PATH" }] });

    const gmail = await call("/connections/gmail/authorize", {
      method: "POST",
      body: JSON.stringify({ returnTo: "/fr/services" }),
    });
    expect(gmail.status).toBe(400);
    expect(await gmail.json()).toMatchObject({ issues: [{ code: "UNAVAILABLE_SERVICE" }] });

    expect((await call("/connections/slack", { method: "DELETE" })).status).toBe(404);
  });

  test("gives the engine the token of a connected OAuth service, never the client", async () => {
    const auth = app.get(Auth);
    const { cookie: other, userId } = await signUp("grace@example.com");
    const context = await auth.betterAuth.$context;
    await context.internalAdapter.createAccount({
      userId,
      providerId: "github",
      accountId: "42",
      accessToken: await symmetricEncrypt({ key: context.secretConfig, data: "gho_token" }),
    });

    expect(await auth.credentialFor(userId, "github")).toBe("gho_token");
    const list = await fetch(`${url}/connections`, { headers: { cookie: other } });
    expect(await list.json()).toMatchObject({ items: [{ service: "github", connected: true }, {}, {}, {}] });

    // Better Auth's own route to read a token is closed: tokens never leave the server.
    const leak = await fetch(`${url}/auth/get-access-token`, {
      method: "POST",
      headers: { cookie: other, origin: PUBLIC_URL, "content-type": "application/json" },
      body: JSON.stringify({ providerId: "github" }),
    });
    expect(leak.status).toBe(404);

    expect(await auth.disconnect(userId, "github")).toBe(true);
    expect(await auth.credentialFor(userId, "github")).toBeUndefined();
  });

  test("keeps each user's connections apart", async () => {
    const { userId } = await signUp("linus@example.com");
    await app.get(Auth).saveWebhook(userId, "discord", WEBHOOK);
    const mine = await call("/connections");
    expect(await mine.json()).toMatchObject({ items: [{}, {}, {}, { service: "discord", connected: false }] });
  });
});
