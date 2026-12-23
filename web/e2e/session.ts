import type { Locator, Page } from "@playwright/test";

import { ABOUT_FIXTURE } from "../src/features/builder/lib/about.fixture";

export const USER = { id: "user-1", name: "Ada Lovelace", email: "ada@example.com" };

/**
 * Answers Better Auth's routes (/api/auth/*) like the server: a session cookie stands for the
 * signed-in user. Returns a function that tells whether the page is signed in.
 */
const SESSION = { session: { id: "session-1", userId: USER.id }, user: USER };

export async function mockAuth(page: Page, options: { signedIn?: boolean } = {}) {
  let active = options.signedIn ?? false;

  await page.route("**/api/auth/get-session", (route) =>
    route.fulfill({ json: active ? SESSION : null }),
  );
  await page.route("**/api/auth/sign-in/email", async (route) => {
    const body: { email: string; password: string } = route.request().postDataJSON();
    if (body.password !== "correct horse") {
      await route.fulfill({
        status: 401,
        json: { code: "INVALID_EMAIL_OR_PASSWORD", message: "Invalid email or password" },
      });
      return;
    }
    active = true;
    await route.fulfill({ json: { redirect: false, token: "t", user: USER } });
  });
  await page.route("**/api/auth/sign-up/email", async (route) => {
    const body: { email: string } = route.request().postDataJSON();
    if (body.email === "taken@example.com") {
      await route.fulfill({
        status: 422,
        json: { code: "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL", message: "User already exists." },
      });
      return;
    }
    active = true;
    await route.fulfill({ json: { token: "t", user: { ...USER, email: body.email } } });
  });
  await page.route("**/api/auth/sign-out", async (route) => {
    active = false;
    await route.fulfill({ json: { success: true } });
  });
  return () => active;
}

/** Answers GET /api/about.json, the catalogue of node types the builder and the lists read. */
export async function mockCatalog(page: Page) {
  await page.route("**/api/about.json", (route) => route.fulfill({ json: ABOUT_FIXTURE }));
}

/** A page already signed in, for the tests of the signed-in area. */
export async function signedIn(page: Page) {
  await mockAuth(page, { signedIn: true });
  await mockCatalog(page);
}

/** Waits for an element that is fading in: its contrast is only right at the end. */
export async function settled(element: Locator) {
  await element.waitFor();
  await element.evaluate((node) => Promise.all(node.getAnimations().map((item) => item.finished)));
}
