import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { IntlProvider } from "use-intl";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import messages from "@/i18n/messages/fr.json";

import { AuthForm } from "./auth-form";

const replace = vi.fn<(href: string) => Promise<void>>(async () => {});

// The locale-aware Link and router need the locale routes, which the form test does not set up.
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...props }: { href: string; children: ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
  useRouter: () => ({ push: replace, replace }),
}));

function renderForm(mode: "login" | "register") {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <IntlProvider locale="fr" messages={messages}>
          <AuthForm mode={mode} />
        </IntlProvider>
      </MemoryRouter>
    </QueryClientProvider>,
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

  it("requires a name and a longer password on sign-up", async () => {
    renderForm("register");

    fireEvent.click(screen.getByRole("button", { name: "Créer mon compte" }));
    expect(await screen.findByText("Saisissez votre nom.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Nom"), { target: { value: "Ada" } });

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

describe("AuthForm and the server", () => {
  it("says when the email or the password is wrong, and stays on the page", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () =>
        Response.json(
          { code: "INVALID_EMAIL_OR_PASSWORD", message: "Invalid email or password" },
          { status: 401 },
        ),
      ),
    );
    renderForm("login");

    fireEvent.change(screen.getByLabelText("Adresse e-mail"), {
      target: { value: "user@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Mot de passe"), { target: { value: "wrong" } });
    fireEvent.click(screen.getByRole("button", { name: "Se connecter" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Adresse e-mail ou mot de passe incorrect.",
    );
    expect(replace).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("goes to the dashboard once signed in", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () =>
        Response.json({ user: { id: "1", name: "Ada", email: "user@example.com" } }),
      ),
    );
    renderForm("login");

    fireEvent.change(screen.getByLabelText("Adresse e-mail"), {
      target: { value: "user@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Mot de passe"), { target: { value: "correct" } });
    fireEvent.click(screen.getByRole("button", { name: "Se connecter" }));

    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/dashboard"));
    vi.unstubAllGlobals();
  });
});
