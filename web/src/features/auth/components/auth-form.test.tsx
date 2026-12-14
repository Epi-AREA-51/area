import { fireEvent, render, screen } from "@testing-library/react";
import { IntlProvider } from "use-intl";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import messages from "@/i18n/messages/fr.json";

import { AuthForm } from "./auth-form";

// The locale-aware Link needs a router, which the form test does not set up.
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...props }: { href: string; children: ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

function renderForm(mode: "login" | "register") {
  return render(
    <IntlProvider locale="fr" messages={messages}>
      <AuthForm mode={mode} />
    </IntlProvider>,
  );
}

describe("AuthForm", () => {
  it("labels its fields", () => {
    renderForm("login");

    expect(screen.getByRole("heading", { level: 1, name: "Connexion" })).toBeInTheDocument();
    expect(screen.getByLabelText("Adresse e-mail")).toHaveAttribute("type", "email");
    expect(screen.getByLabelText("Mot de passe")).toHaveAttribute("type", "password");
  });

  it("shows translated errors linked to the invalid fields", async () => {
    renderForm("login");

    fireEvent.click(screen.getByRole("button", { name: "Se connecter" }));

    expect(await screen.findByText("Saisissez une adresse e-mail valide.")).toBeInTheDocument();
    expect(screen.getByText("Saisissez votre mot de passe.")).toBeInTheDocument();
    expect(screen.getByLabelText("Adresse e-mail")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Adresse e-mail")).toHaveAccessibleDescription(
      "Saisissez une adresse e-mail valide.",
    );
  });

  it("requires a longer password on sign-up", async () => {
    renderForm("register");

    fireEvent.change(screen.getByLabelText("Adresse e-mail"), {
      target: { value: "user@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Mot de passe"), { target: { value: "short" } });
    fireEvent.click(screen.getByRole("button", { name: "Créer mon compte" }));

    expect(
      await screen.findByText("Le mot de passe doit contenir au moins 8 caractères."),
    ).toBeInTheDocument();
  });
});
