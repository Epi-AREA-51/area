import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const PAGES = [
  "/fr",
  "/en",
  "/fr/login",
  "/fr/register",
  "/fr/dashboard",
  "/fr/workflows/example/builder",
  "/fr/workflows/new/builder",
];
const WCAG_AA = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`${colorScheme} theme`, () => {
    test.use({ colorScheme });

    for (const path of PAGES) {
      test(`${path} has no WCAG A/AA violations`, async ({ page }) => {
        await page.goto(path);
        await page.locator("main").waitFor();

        const results = await new AxeBuilder({ page }).withTags(WCAG_AA).analyze();

        expect(results.violations).toEqual([]);
      });
    }
  });
}
