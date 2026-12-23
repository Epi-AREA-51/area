import { expect, test } from "@playwright/test";

import { signedIn } from "./session";

test.describe("locale detection", () => {
  test.describe("French browser", () => {
    test.use({ locale: "fr-FR" });

    test("redirects / to /fr and sets <html lang>", async ({ page }) => {
      await page.goto("/");

      await expect(page).toHaveURL(/\/fr$/);
      await expect(page.locator("html")).toHaveAttribute("lang", "fr");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        "Automatisez ce qui se répète entre vos services.",
      );
    });
  });

  test.describe("English browser", () => {
    test.use({ locale: "en-US" });

    test("redirects / to /en and sets <html lang>", async ({ page }) => {
      await page.goto("/");

      await expect(page).toHaveURL(/\/en$/);
      await expect(page.locator("html")).toHaveAttribute("lang", "en");
    });
  });

  test.describe("unsupported browser language", () => {
    test.use({ locale: "de-DE" });

    test("falls back to French", async ({ page }) => {
      await page.goto("/");

      await expect(page).toHaveURL(/\/fr$/);
    });
  });
});

test("skip link moves focus to the main content", async ({ page }) => {
  await page.goto("/fr");

  await page.keyboard.press("Tab");
  const skipLink = page.getByRole("link", { name: "Aller au contenu principal" });
  await expect(skipLink).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toBeFocused();
});

test("language switcher changes the locale", async ({ page }) => {
  await signedIn(page);
  await page.goto("/fr/dashboard");

  await page.getByRole("button", { name: "Compte de Ada Lovelace" }).click();
  await page.getByRole("menuitemradio", { name: "English" }).click();

  await expect(page).toHaveURL(/\/en\/dashboard$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Hello Ada.");
});

test("builder page shows the workflow canvas", async ({ page }) => {
  await signedIn(page);
  await page.goto("/en/workflows/example/builder");

  await expect(page.getByRole("region", { name: "Workflow editing area" })).toBeVisible();
  await expect(page.locator(".react-flow")).toBeVisible();
});
