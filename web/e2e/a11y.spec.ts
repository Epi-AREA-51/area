import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { signedIn } from "./session";

const PAGES = [
  "/fr",
  "/en",
  "/fr/login",
  "/fr/register",
  "/fr/dashboard",
  "/fr/services",
  "/fr/workflows/example/builder",
  "/fr/workflows/new/builder",
];
const WCAG_AA = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`${colorScheme} theme`, () => {
    // The page once drawn: a text still fading in has less contrast than it ends up with.
    test.use({ colorScheme, contextOptions: { reducedMotion: "reduce" } });

    for (const path of PAGES) {
      test(`${path} has no WCAG A/AA violations`, async ({ page }) => {
        if (!/\/(?:login|register)$/.test(path) && !/^\/(?:fr|en)$/.test(path)) {
          await signedIn(page);
        }
        await page.goto(path);
        await page.locator("main").waitFor();

        const results = await new AxeBuilder({ page }).withTags(WCAG_AA).analyze();

        expect(results.violations).toEqual([]);
      });
    }
  });
}
