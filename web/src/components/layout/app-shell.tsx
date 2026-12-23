import type { ReactNode } from "react";
import { useTranslations } from "use-intl";

import { UserMenu } from "@/features/auth/components/user-menu";
import { Link } from "@/i18n/navigation";

import { AppNav } from "./app-nav";
import { Logo } from "./logo";
import { MAIN_CONTENT_ID } from "./skip-link";

/** Signed-in area: one header, the full width for the content, and a tab bar on phones. */
export function AppShell({ children }: { children: ReactNode }) {
  const t = useTranslations("common");

  return (
    <div className="flex min-h-screen flex-1 flex-col">
      <header className="mx-auto grid w-full max-w-[1360px] grid-cols-[1fr_auto] items-center px-4 py-4 sm:px-8 md:grid-cols-[1fr_auto_1fr]">
        <Link
          href="/"
          aria-label={t("homeLink")}
          className="justify-self-start rounded-full focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none"
        >
          <Logo />
        </Link>
        <AppNav placement="header" />
        <div className="justify-self-end">
          <UserMenu />
        </div>
      </header>
      <main
        id={MAIN_CONTENT_ID}
        tabIndex={-1}
        className="mx-auto w-full max-w-[1360px] flex-1 px-4 pt-6 pb-32 focus:outline-none sm:px-8 md:pt-10 md:pb-16"
      >
        {children}
      </main>
      <AppNav placement="bottom" />
    </div>
  );
}
