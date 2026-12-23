import { expect, test, type Page } from "@playwright/test";

import { mockAuth, signedIn } from "./session";

/** Animations that play by themselves: the ones tied to the scroll only follow the user. */
function playing(page: Page) {
  return page.evaluate(
    () =>
      document
        .getAnimations()
        .filter((item) => item.timeline instanceof DocumentTimeline && item.playState === "running")
        .length,
  );
}

test("the home page draws its workflow once, then stays still", async ({ page }) => {
  await mockAuth(page);
  await page.goto("/en");

  await expect.poll(() => playing(page)).toBeGreaterThan(0);
  await expect.poll(() => playing(page)).toBe(0);
});

test.describe("with reduced motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("the home page is drawn at once", async ({ page }) => {
    await mockAuth(page);
    await page.goto("/en");
    await page.getByRole("heading", { level: 1 }).waitFor();

    expect(await playing(page)).toBe(0);
    await expect(page.getByText("When", { exact: true })).toHaveCSS("opacity", "1");
  });
});

test("the pill of the menu follows the current page", async ({ page }) => {
  await signedIn(page);
  await page.route("**/api/workflows?*", (route) =>
    route.fulfill({ json: { items: [], nextCursor: null } }),
  );
  await page.route("**/api/connections", (route) => route.fulfill({ json: { items: [] } }));
  await page.goto("/en/dashboard");
  const menu = page.getByRole("navigation");

  /** Distance between the left edges of the pill and of the current link. */
  const gap = () =>
    menu.evaluate((nav) => {
      const pill = nav.querySelector<HTMLElement>("[inert]")!;
      const link = nav.querySelector("[aria-current=page]")!;
      const left = Number.parseFloat(getComputedStyle(pill).clipPath.split(" ")[3]!);
      return Math.abs(pill.getBoundingClientRect().left + left - link.getBoundingClientRect().left);
    });

  await expect.poll(gap).toBeLessThan(1);
  await menu.getByRole("link", { name: "Services" }).click();
  await expect(menu.getByRole("link", { name: "Services" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect.poll(gap).toBeLessThan(1);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(menu).toHaveCount(1);
  await expect.poll(gap).toBeLessThan(1);
});
