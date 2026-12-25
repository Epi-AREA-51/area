// Gmail and Google Calendar share the google provider: one Google account can serve both, or each
// can have its own. In memory, and Google is never called.
import { symmetricEncrypt } from "better-auth/crypto";
import { beforeEach, describe, expect, test } from "vitest";
import { InMemoryServiceSecretStore } from "./adapters/in-memory/in-memory-service-secret-store.ts";
import { Auth } from "./auth.ts";
import { authConfigFromEnv } from "./auth-config.ts";
import { createBetterAuth } from "./create-better-auth.ts";
import { SecretBox } from "./secret-box.ts";

const GMAIL = "https://www.googleapis.com/auth/gmail.send";
const CALENDAR = "https://www.googleapis.com/auth/calendar.events.owned";

describe("Gmail and Google Calendar connections", () => {
  let auth: Auth;
  let userId: string;
  let cookie: string;

  beforeEach(async () => {
    const config = authConfigFromEnv({ GOOGLE_CLIENT_ID: "google-client", GOOGLE_CLIENT_SECRET: "google-secret" });
    auth = new Auth(createBetterAuth(config, undefined), new InMemoryServiceSecretStore(), new SecretBox(config.secrets), config);
    const { headers, response } = await auth.betterAuth.api.signUpEmail({
      body: { name: "Ada", email: "ada@example.com", password: "correct horse battery" },
      returnHeaders: true,
    });
    userId = response.user.id;
    cookie = headers.getSetCookie().map((value) => value.split(";")[0]).join("; ");
  });

  async function linkGoogle(token: string, scopes: readonly string[]): Promise<void> {
    const { internalAdapter, secretConfig } = await auth.betterAuth.$context;
    await internalAdapter.createAccount({
      userId,
      providerId: "google",
      accountId: token,
      accessToken: await symmetricEncrypt({ key: secretConfig, data: token }),
      scope: ["openid", ...scopes].join(","),
    });
  }

  async function connected(): Promise<string[]> {
    return (await auth.connections(userId)).filter((connection) => connection.connected).map(({ service }) => service);
  }

  test("asks Google for the calendar, and to keep what the user already granted", async () => {
    const { url } = await auth.authorizationUrl({ cookie }, "google_calendar", "/fr/services");

    const query = new URL(url).searchParams;
    expect(query.get("scope")?.split(" ")).toContain(CALENDAR);
    expect(query.get("scope")).not.toContain(GMAIL);
    // Both services use the token of the last connection: without this, it would lose the first one.
    expect(query.get("include_granted_scopes")).toBe("true");
  });

  test("connects only the service whose scope was granted", async () => {
    await linkGoogle("mail", [GMAIL]);

    expect(await connected()).toEqual(["gmail"]);
    expect(await auth.credentialFor(userId, "gmail")).toBe("mail");
    expect(await auth.credentialFor(userId, "google_calendar")).toBeUndefined();
    expect(await auth.disconnect(userId, "google_calendar")).toBe(false);
  });

  test("disconnects one without the other when they share an account", async () => {
    await linkGoogle("both", [GMAIL, CALENDAR]);
    expect(await connected()).toEqual(["gmail", "google_calendar"]);

    expect(await auth.disconnect(userId, "gmail")).toBe(true);
    expect(await connected()).toEqual(["google_calendar"]);
    expect(await auth.credentialFor(userId, "google_calendar")).toBe("both");

    expect(await auth.disconnect(userId, "google_calendar")).toBe(true);
    const { internalAdapter } = await auth.betterAuth.$context;
    const accounts = await internalAdapter.findAccounts(userId);
    expect(accounts.filter(({ providerId }) => providerId === "google")).toEqual([]);
  });

  test("gives each service its own token when they use two Google accounts", async () => {
    await linkGoogle("work", [CALENDAR]);
    await linkGoogle("home", [GMAIL]);

    expect(await auth.credentialFor(userId, "google_calendar")).toBe("work");
    expect(await auth.credentialFor(userId, "gmail")).toBe("home");
  });
});
