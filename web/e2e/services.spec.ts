import { AxeBuilder } from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { settled, signedIn } from "./session";

const WCAG_AA = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const WEBHOOK = "https://discord.com/api/webhooks/123456789/abc_DEF-123";
const GITHUB_AUTHORIZE = "https://github.com/login/oauth/authorize?client_id=test";

type Connection = {
  service: "github" | "gmail" | "google_calendar" | "discord";
  method: "oauth" | "webhook";
  available: boolean;
  connected: boolean;
  connectedAt?: string;
};

/** Answers /api/connections like the server (contract in server/openapi.json). */
async function mockConnections(page: Page) {
  const items: Connection[] = [
    { service: "github", method: "oauth", available: true, connected: false },
    { service: "gmail", method: "oauth", available: false, connected: false },
    { service: "google_calendar", method: "oauth", available: true, connected: false },
    { service: "discord", method: "webhook", available: true, connected: false },
  ];
  const sent: { method: string; path: string; body?: unknown }[] = [];

  await page.route("**/api/connections", (route) => route.fulfill({ json: { items } }));
  await page.route("**/api/connections/*/authorize", async (route) => {
    sent.push({ method: "POST", path: "authorize", body: route.request().postDataJSON() });
    await route.fulfill({ json: { url: GITHUB_AUTHORIZE } });
  });
  await page.route("**/api/connections/discord", async (route) => {
    const method = route.request().method();
    if (method === "PUT") {
      const body: { webhookUrl: string } = route.request().postDataJSON();
      sent.push({ method, path: "discord", body });
      const saved: Connection = {
        ...items[3]!,
        connected: true,
        connectedAt: "2026-12-14T10:00:00.000Z",
      };
      items[3] = saved;
      await route.fulfill({ json: saved });
      return;
    }
    sent.push({ method, path: "discord" });
    items[3] = { service: "discord", method: "webhook", available: true, connected: false };
    await route.fulfill({ status: 204 });
  });
  return { sent, items };
}

test.beforeEach(async ({ page }) => {
  await signedIn(page);
});

test("connects Discord with its webhook, then disconnects it", async ({ page }) => {
  const { sent } = await mockConnections(page);
  await page.goto("/en/services");

  const discord = page
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { name: "Discord" }) });
  await expect(discord.getByText("Not connected")).toBeVisible();
  await discord.getByRole("button", { name: "Connect Discord" }).click();

  const dialog = page.getByRole("dialog", { name: "Connect Discord" });
  const field = dialog.getByRole("textbox", { name: "Webhook URL" });
  await field.fill("https://evil.example/hook");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(field).toHaveAccessibleDescription(/Paste a Discord webhook URL/);
  expect(sent).toEqual([]);

  await field.fill(WEBHOOK);
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Discord is connected.")).toBeVisible();
  await expect(discord.getByText("Connected", { exact: true })).toBeVisible();
  expect(sent).toContainEqual({ method: "PUT", path: "discord", body: { webhookUrl: WEBHOOK } });

  await discord.getByRole("button", { name: "Disconnect" }).click();
  await page
    .getByRole("dialog", { name: "Disconnect Discord?" })
    .getByRole("button", { name: "Disconnect" })
    .click();
  await expect(discord.getByText("Not connected")).toBeVisible();
  expect(sent.at(-1)).toEqual({ method: "DELETE", path: "discord" });
});

test("sends the user to GitHub, and back to the services page", async ({ page }) => {
  const { sent, items } = await mockConnections(page);
  await page.route(GITHUB_AUTHORIZE, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<title>GitHub</title><h1>Authorize AREA</h1>",
    }),
  );
  await page.goto("/fr/services");

  const gmail = page
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { name: "Gmail" }) });
  await expect(gmail.getByText(/clés OAuth/)).toBeVisible();
  await expect(gmail.getByRole("button")).toHaveCount(0);
  await page.getByRole("button", { name: "Connecter GitHub" }).click();
  await expect(page).toHaveURL(GITHUB_AUTHORIZE);
  expect(sent).toEqual([
    { method: "POST", path: "authorize", body: { returnTo: "/fr/services?connected=github" } },
  ]);

  items[0]!.connected = true;
  await page.goto("/fr/services?connected=github");
  await expect(page.getByText("GitHub est connecté.")).toBeVisible();
  await expect(page).toHaveURL(/\/fr\/services$/);

  await page.goto("/fr/services?connection_error=github");
  await expect(page.getByText("La connexion à GitHub n'a pas abouti.")).toBeVisible();
});

test("says the connection failed when the user came back without granting the access", async ({
  page,
}) => {
  await mockConnections(page);
  await page.goto("/en/services?connected=google_calendar");

  await expect(page.getByText("The connection to Google Calendar did not succeed.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Connect Google Calendar" })).toBeVisible();
  await expect(page).toHaveURL(/\/en\/services$/);
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`the services and the webhook dialog have no WCAG A/AA violations (${colorScheme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await mockConnections(page);
    await page.goto("/fr/services");
    await page.getByRole("button", { name: "Connecter Discord" }).waitFor();
    expect((await new AxeBuilder({ page }).withTags(WCAG_AA).analyze()).violations).toEqual([]);

    await page.getByRole("button", { name: "Connecter Discord" }).click();
    await settled(page.getByRole("dialog"));
    expect((await new AxeBuilder({ page }).withTags(WCAG_AA).analyze()).violations).toEqual([]);
  });
}
