import { expect, test } from "@playwright/test";

import { mockAuth, USER } from "./session";

test("sends a visitor to the login page, then back where they were going", async ({ page }) => {
  const isSignedIn = await mockAuth(page);
  await page.goto("/en/services");

  await expect(page).toHaveURL(/\/en\/login\?next=%2Fservices$/);
  await page.getByRole("textbox", { name: "Email address" }).fill(USER.email);
  await page.getByLabel("Password").fill("wrong password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert")).toHaveText("Wrong email address or password.");
  expect(isSignedIn()).toBe(false);

  await page.getByLabel("Password").fill("correct horse");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/en\/services$/);
  await expect(page.getByRole("heading", { level: 1, name: "Services" })).toBeVisible();
});

test("creates an account, and says when the address is taken", async ({ page }) => {
  await mockAuth(page);
  await page.goto("/fr/register");

  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page.getByText("Saisissez votre nom.")).toBeVisible();

  await page.getByRole("textbox", { name: "Nom" }).fill("Ada");
  await page.getByRole("textbox", { name: "Adresse e-mail" }).fill("taken@example.com");
  await page.getByLabel("Mot de passe").fill("correct horse");
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  const email = page.getByRole("textbox", { name: "Adresse e-mail" });
  await expect(email).toHaveAccessibleDescription("Un compte existe déjà avec cette adresse.");
  await expect(email).toBeFocused();

  await email.fill("ada@example.com");
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page).toHaveURL(/\/fr\/dashboard$/);
});

test("never follows a next parameter that leaves the site", async ({ page }) => {
  await mockAuth(page);
  await page.goto("/en/login?next=//evil.example/steal");
  await page.getByRole("textbox", { name: "Email address" }).fill(USER.email);
  await page.getByLabel("Password").fill("correct horse");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/en\/dashboard$/);
});

test("shows who is signed in, and signs out", async ({ page }) => {
  const isSignedIn = await mockAuth(page, { signedIn: true });
  await page.goto("/en/dashboard");

  await page.getByRole("button", { name: `${USER.name}'s account` }).click();
  await expect(page.getByText(USER.email)).toBeVisible();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/en\/login$/);
  await expect(page.getByText("You are signed out.")).toBeVisible();
  expect(isSignedIn()).toBe(false);

  await page.goto("/en/dashboard");
  await expect(page).toHaveURL(/\/en\/login\?next=%2Fdashboard$/);
});

test("sends a signed-in user away from the login page", async ({ page }) => {
  await mockAuth(page, { signedIn: true });
  await page.goto("/fr/login");
  await expect(page).toHaveURL(/\/fr\/dashboard$/);
});
