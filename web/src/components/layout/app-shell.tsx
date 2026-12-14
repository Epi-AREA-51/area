import type { ReactNode } from "react";
import { useTranslations } from "use-intl";

import { UserMenu } from "@/features/auth/components/user-menu";
import { Link } from "@/i18n/navigation";

import { AppNav, MobileNav } from "./app-nav";
import { LocaleSwitcher } from "./locale-switcher";
import { Logo } from "./logo";
import { MAIN_CONTENT_ID } from "./skip-link";
import { ThemeToggle } from "./theme-toggle";

/** Signed-in area: a navy sidebar on large screens, a top bar with a menu on small ones. */
export function AppShell({ children }: { children: ReactNode }) {
  const t = useTranslations("common");

  return (
    <div className="flex min-h-screen flex-1">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col gap-6 bg-sidebar px-3 py-4 text-sidebar-foreground md:flex">
        <Link
          href="/"
          aria-label={t("homeLink")}
          className="rounded-md px-3 py-1 focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none"
        >
          <Logo markClassName="text-sidebar-primary" />
        </Link>
        <AppNav />
        <div className="mt-auto flex flex-col gap-3 border-t border-sidebar-border pt-4">
          <UserMenu variant="sidebar" />
        </div>
        <div className="flex items-center gap-2 px-1">
          <LocaleSwitcher variant="sidebar" />
          <ThemeToggle variant="sidebar" />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-2 border-b px-4 py-2 md:hidden">
          <MobileNav />
          <Link href="/" aria-label={t("homeLink")} className="rounded-md text-primary">
            <Logo className="text-foreground" />
          </Link>
          <div className="ml-auto flex items-center gap-2">
            <LocaleSwitcher />
            <ThemeToggle />
            <UserMenu />
          </div>
        </header>
        <main
          id={MAIN_CONTENT_ID}
          tabIndex={-1}
          className="w-full max-w-7xl flex-1 px-4 py-8 focus:outline-none sm:px-6 lg:px-10"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
