import { AxeBuilder } from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { settled, signedIn } from "./session";

const WCAG_AA = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const ID = "3f0c8a52-6a4e-4c1f-9a39-2f1c0b7d4e11";

/** Answers POST /api/workflows like the server (contract in server/openapi.json), and records the body. */
async function mockServer(page: Page, answer: { status: number; body?: unknown }) {
  const sent: Record<string, unknown>[] = [];
  await page.route("**/api/workflows", async (route) => {
    const body: Record<string, unknown> = route.request().postDataJSON();
    sent.push(body);
    const saved = {
      ...body,
      id: ID,
      createdAt: "2026-12-13T10:00:00.000Z",
      updatedAt: "2026-12-13T10:00:00.000Z",
    };
    await route.fulfill({ status: answer.status, json: answer.body ?? saved });
  });
  return sent;
}

test.beforeEach(async ({ page }) => {
  await signedIn(page);
});

test("builds a workflow from scratch and saves it", async ({ page }) => {
  const sent = await mockServer(page, { status: 201 });
  await page.goto("/en/workflows/new/builder");

  await page.getByRole("textbox", { name: "Workflow name" }).fill("PR to Discord");
  await page.getByRole("button", { name: "Choose a trigger" }).first().click();
  const picker = page.getByRole("dialog", { name: "Choose a trigger" });
  await picker.getByRole("searchbox", { name: "Search" }).fill("pull");
  await picker.getByRole("button", { name: /Pull request opened/ }).click();

  // The panel of the new node opens and takes the focus.
  await expect(page.getByRole("heading", { level: 2, name: "Pull request opened" })).toBeFocused();
  await page.getByRole("textbox", { name: /Repository/ }).fill("org/repo");

  await page.getByRole("button", { name: "Add a step after trigger" }).first().click();
  await page
    .getByRole("dialog", { name: "Add a step" })
    .getByRole("button", { name: /Send a message/ })
    .click();

  await page.getByRole("button", { name: "Insert a value in “Message”" }).click();
  await page.getByRole("menuitem", { name: "{{trigger.author}}" }).click();
  const message = page.getByRole("textbox", { name: /^Message/ });
  await expect(message).toHaveValue("{{trigger.author}}");
  await expect(message).toBeFocused();

  // The list view shows the same steps.
  await page.getByRole("tab", { name: "List" }).click();
  const list = page.getByRole("region", { name: "Workflow steps" });
  await expect(list.getByRole("button", { name: /Pull request opened/ })).toBeVisible();
  await expect(list.getByRole("button", { name: /Send a message/ })).toBeVisible();

  await page.route(`**/api/workflows/${ID}`, (route) =>
    route.fulfill({ json: { ...sent[0], id: ID, createdAt: "", updatedAt: "" } }),
  );
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Workflow saved.")).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/en/workflows/${ID}/builder$`));
  await expect(
    page.getByText(
      "This workflow is saved: the server cannot change it yet, only enable or delete it.",
    ),
  ).toBeVisible();

  expect(sent).toEqual([
    {
      name: "PR to Discord",
      enabled: false,
      nodes: [
        { name: "trigger", type: "github.pr_opened", params: { repository: "org/repo" } },
        {
          name: "send_message",
          type: "discord.send_message",
          params: { content: "{{trigger.author}}" },
        },
      ],
      links: [{ from: "trigger", to: "send_message" }],
    },
  ]);
});

test("blocks saving while there are problems", async ({ page }) => {
  const sent = await mockServer(page, { status: 201 });
  await page.goto("/en/workflows/example/builder");

  await page.getByTestId("step-send_message").click();
  await page.getByRole("textbox", { name: /^Message/ }).fill("{{nobody.url}}");
  await page.getByRole("button", { name: "Close the panel" }).click();

  await expect(
    page.getByRole("button", {
      name: "send_message: {{nobody.url}} matches no value of a previous step.",
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("The workflow has 1 problem to fix.")).toBeVisible();
  expect(sent).toEqual([]);
});

test("shows the issues returned by the server on the right step", async ({ page }) => {
  await mockServer(page, {
    status: 400,
    body: {
      statusCode: 400,
      error: "Bad Request",
      message: "Validation failed",
      issues: [
        {
          path: "nodes[3]",
          code: "UNDECLARED_KEY",
          message: '"send_message" refers to a key its node does not publish',
        },
      ],
    },
  });
  await page.goto("/en/workflows/example/builder");
  await page.getByRole("button", { name: "Save" }).click();

  await expect(page.getByText("The server rejected the workflow: 1 problem.")).toBeVisible();
  const region = page.getByRole("region", { name: "Problems" });
  await expect(region.getByRole("heading", { name: "Rejected by the server" })).toBeVisible();
  await region
    .getByRole("button", { name: "“send_message” uses a value its step does not publish." })
    .click();
  await expect(page.getByRole("heading", { level: 2, name: "Send a message" })).toBeFocused();
});

test("shows an issue of the server on the parameter it names", async ({ page }) => {
  await mockServer(page, {
    status: 400,
    body: {
      statusCode: 400,
      error: "Bad Request",
      message: "Validation failed",
      issues: [
        {
          path: "nodes[3].params.content",
          code: "MISSING_PARAM",
          message: '"send_message" needs the parameter "content"',
        },
      ],
    },
  });
  await page.goto("/en/workflows/example/builder");
  await page.getByRole("button", { name: "Save" }).click();

  const text = "“send_message”: the parameter “Message” is required.";
  await page.getByRole("region", { name: "Problems" }).getByRole("button", { name: text }).click();
  await expect(page.getByRole("textbox", { name: /^Message/ })).toHaveAccessibleDescription(text);
});

test("shows an invalid value refused by the server on its parameter", async ({ page }) => {
  await mockServer(page, {
    status: 400,
    body: {
      statusCode: 400,
      error: "Bad Request",
      message: "Validation failed",
      issues: [{ path: "nodes[0].params.repository", code: "INVALID_PARAM", message: "refused" }],
    },
  });
  await page.goto("/fr/workflows/example/builder");
  await page.getByRole("button", { name: "Enregistrer" }).click();

  const text = /la valeur du paramètre « Dépôt \(propriétaire\/nom\) » n'est pas valide\./;
  await page.getByRole("button", { name: text }).click();
  await expect(page.getByRole("textbox", { name: /^Dépôt/ })).toHaveAccessibleDescription(text);
});

test("says when the available steps cannot be loaded, and tries again", async ({ page }) => {
  let fail = true;
  await page.route("**/api/about.json", async (route) => {
    if (fail) await route.fulfill({ status: 502, body: "Bad Gateway" });
    else await route.fallback();
  });
  await page.goto("/en/workflows/example/builder");

  await expect(page.getByRole("alert")).toContainText(
    "The available steps could not be loaded from the server.",
  );
  fail = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByTestId("step-send_message")).toBeVisible();
});

test("the open panel and the picker have no WCAG A/AA violations", async ({ page }) => {
  await page.goto("/fr/workflows/example/builder");
  await page.getByTestId("step-is_bot").click();
  expect((await new AxeBuilder({ page }).withTags(WCAG_AA).analyze()).violations).toEqual([]);

  await page
    .getByRole("button", { name: /Ajouter une étape dans la branche « Si oui »/ })
    .first()
    .click();
  await settled(page.getByRole("dialog"));
  expect((await new AxeBuilder({ page }).withTags(WCAG_AA).analyze()).violations).toEqual([]);
});
