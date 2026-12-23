import { AxeBuilder } from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { settled, signedIn } from "./session";

const WCAG_AA = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

type Saved = {
  id: string;
  name: string;
  enabled: boolean;
  nodes: { name: string; type: string; params: Record<string, string> }[];
  links: { from: string; to: string; branch?: "true" | "false" }[];
  createdAt: string;
  updatedAt: string;
};

function workflow(index: number, enabled: boolean, name = `Workflow ${index}`): Saved {
  return {
    id: `3f0c8a52-6a4e-4c1f-9a39-2f1c0b7d4e${String(index).padStart(2, "0")}`,
    name,
    enabled,
    nodes: [
      { name: "trigger", type: "github.pr_opened", params: { repository: "org/repo" } },
      {
        name: "notify",
        type: "discord.send_message",
        params: { content: "{{trigger.title}}" },
      },
    ],
    links: [{ from: "trigger", to: "notify" }],
    createdAt: "2026-12-10T10:00:00.000Z",
    updatedAt: "2026-12-12T10:00:00.000Z",
  };
}

/**
 * Answers GET/PATCH/DELETE /api/workflows like the server (contract in server/openapi.json),
 * pages of `pageSize` items, and records what was asked.
 */
async function mockServer(
  page: Page,
  stored: Saved[],
  options: { pageSize?: number; failPatch?: boolean; failList?: number } = {},
) {
  const calls: { method: string; url: string; body?: unknown }[] = [];
  let listFailures = options.failList ?? 0;

  await page.route("**/api/workflows?*", async (route) => {
    const url = new URL(route.request().url());
    calls.push({ method: "GET", url: url.pathname + url.search });
    if (listFailures > 0) {
      listFailures -= 1;
      await route.fulfill({ status: 502, body: "Bad Gateway" });
      return;
    }
    const size = options.pageSize ?? 20;
    const start = Number(url.searchParams.get("cursor") ?? 0);
    const items = stored.slice(start, start + size);
    const next = start + size < stored.length ? String(start + size) : null;
    await route.fulfill({ json: { items, nextCursor: next } });
  });

  await page.route("**/api/workflows/*", async (route) => {
    const request = route.request();
    const id = new URL(request.url()).pathname.split("/").at(-1);
    const index = stored.findIndex((item) => item.id === id);
    if (request.method() === "PATCH") {
      const body: { enabled: boolean } = request.postDataJSON();
      calls.push({ method: "PATCH", url: `/api/workflows/${id}`, body });
      if (options.failPatch) {
        await route.fulfill({
          status: 500,
          json: { statusCode: 500, error: "Internal Server Error", message: "boom" },
        });
        return;
      }
      const updated = { ...stored[index]!, enabled: body.enabled };
      stored[index] = updated;
      await route.fulfill({ json: updated });
      return;
    }
    if (request.method() === "DELETE") {
      calls.push({ method: "DELETE", url: `/api/workflows/${id}` });
      stored.splice(index, 1);
      await route.fulfill({ status: 204 });
      return;
    }
    await route.fallback();
  });

  return calls;
}

test.beforeEach(async ({ page }) => {
  await signedIn(page);
});

test("lists the workflows, turns one on and deletes another", async ({ page }) => {
  const stored = [workflow(1, true, "PR to Discord"), workflow(2, false, "Weekly digest")];
  const calls = await mockServer(page, stored);
  await page.goto("/en/workflows");

  const list = page.getByRole("region", { name: "Your workflows" });
  await expect(list.getByRole("button", { name: "All 2" })).toBeVisible();
  await expect(list.getByRole("button", { name: "Active 1" })).toBeVisible();
  await expect(list.getByRole("link", { name: "PR to Discord" })).toHaveAttribute(
    "href",
    `/en/workflows/${stored[0]!.id}/builder`,
  );
  await expect(list.getByText(/2 steps · updated/).first()).toBeVisible();
  await expect(list.getByText("Pull request opened, Send a message").first()).toBeAttached();

  const digest = list.getByRole("switch", { name: "Enable “Weekly digest”" });
  await expect(digest).not.toBeChecked();
  await digest.click();
  await expect(digest).toBeChecked();
  await expect(page.getByText("“Weekly digest” is enabled.")).toBeVisible();
  expect(calls).toContainEqual({
    method: "PATCH",
    url: `/api/workflows/${stored[1]!.id}`,
    body: { enabled: true },
  });

  await list.getByRole("button", { name: "Actions for “PR to Discord”" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  const dialog = page.getByRole("dialog", { name: "Delete “PR to Discord”?" });
  await dialog.getByRole("button", { name: "Delete" }).click();
  await expect(dialog).toBeHidden();
  await expect(list.getByRole("link", { name: "PR to Discord" })).toBeHidden();
  await expect(list.getByRole("button", { name: "All 1" })).toBeVisible();
  expect(calls.some((call) => call.method === "DELETE")).toBe(true);
});

test("puts the switch back when the server refuses the change", async ({ page }) => {
  await mockServer(page, [workflow(1, false, "PR to Discord")], { failPatch: true });
  await page.goto("/en/workflows");

  const toggle = page.getByRole("switch", { name: "Enable “PR to Discord”" });
  await toggle.click();
  await expect(page.getByText("Could not change the state of “PR to Discord”.")).toBeVisible();
  await expect(toggle).not.toBeChecked();
});

test("filters by state and by name, and keeps the filter in the address", async ({ page }) => {
  await mockServer(page, [workflow(1, true, "PR to Discord"), workflow(2, false, "Weekly digest")]);
  await page.goto("/en/workflows");

  const names = page.getByRole("heading", { level: 2 }).filter({ has: page.getByRole("link") });
  await page.getByRole("button", { name: "Paused 1" }).click();
  await expect(names).toHaveText(["Weekly digest"]);
  await expect(page).toHaveURL(/show=off/);
  await page.reload();
  await expect(names).toHaveText(["Weekly digest"]);

  await page.getByRole("searchbox", { name: "Search workflows" }).fill("discord");
  await expect(page.getByText("No workflow matches.")).toBeVisible();
  await page.getByRole("button", { name: "Show all" }).click();
  await expect(names).toHaveCount(2);
});

test("the dashboard shows the workflows that run", async ({ page }) => {
  await mockServer(page, [workflow(1, true, "PR to Discord"), workflow(2, false, "Weekly digest")]);
  await page.goto("/en/dashboard");

  await expect(page.getByText("1 workflow is running, 1 is paused.")).toBeVisible();
  const running = page.getByRole("region", { name: "Running" });
  await expect(running.getByRole("link", { name: "PR to Discord" })).toBeVisible();
  await expect(running.getByText("Weekly digest")).toBeHidden();
});

test("the dashboard says when the workflows cannot be loaded", async ({ page }) => {
  await mockServer(page, [], { failList: 10 });
  await page.goto("/en/dashboard");
  await expect(page.getByText(/Could not load your workflows/)).toBeVisible();
});

test("loads the next page on demand", async ({ page }) => {
  const stored = Array.from({ length: 5 }, (_, index) => workflow(index + 1, false));
  await mockServer(page, stored, { pageSize: 3 });
  await page.goto("/en/workflows");

  const list = page.getByRole("region", { name: "Your workflows" });
  await expect(list.getByRole("listitem").filter({ has: page.getByRole("switch") })).toHaveCount(3);
  await list.getByRole("button", { name: "Show more" }).click();
  await expect(list.getByRole("listitem").filter({ has: page.getByRole("switch") })).toHaveCount(5);
  await expect(list.getByRole("button", { name: "Show more" })).toBeHidden();
});

test("shows the empty state when there is no workflow", async ({ page }) => {
  await mockServer(page, []);
  await page.goto("/en/workflows");
  await expect(page.getByRole("heading", { name: "No workflow yet" })).toBeVisible();
});

test("says when the server does not answer, and tries again", async ({ page }) => {
  await mockServer(page, [workflow(1, true, "PR to Discord")], { failList: 2 });
  await page.goto("/en/workflows");

  await expect(page.getByRole("heading", { name: "Could not load your workflows" })).toBeVisible();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("link", { name: "PR to Discord" })).toBeVisible();
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`the list and the delete dialog have no WCAG A/AA violations (${colorScheme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await mockServer(page, [workflow(1, true, "PR to Discord"), workflow(2, false)]);
    await page.goto("/fr/workflows");
    await page.getByRole("link", { name: "PR to Discord" }).waitFor();
    expect((await new AxeBuilder({ page }).withTags(WCAG_AA).analyze()).violations).toEqual([]);

    await page.getByRole("button", { name: "Actions pour « PR to Discord »" }).click();
    await page.getByRole("menuitem", { name: "Supprimer" }).click();
    await settled(page.getByRole("dialog"));
    expect((await new AxeBuilder({ page }).withTags(WCAG_AA).analyze()).violations).toEqual([]);
  });
}
