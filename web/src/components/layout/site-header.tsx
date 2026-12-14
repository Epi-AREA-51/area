import { useTranslations } from "use-intl";

import { Button } from "@/components/ui/button";
import { useSession } from "@/features/auth/lib/session";
import { Link, usePathname } from "@/i18n/navigation";

import { LocaleSwitcher } from "./locale-switcher";
import { Logo } from "./logo";
import { ThemeToggle } from "./theme-toggle";

export function SiteHeader() {
  const t = useTranslations();
  const pathname = usePathname();
  const { data: user } = useSession();

  return (
    <header className="border-b bg-background/95">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
        <Link href="/" className="rounded-md text-primary" aria-label={t("common.homeLink")}>
          <Logo className="text-foreground" />
        </Link>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {user ? (
            <Button asChild size="lg">
              <Link href="/dashboard">{t("nav.dashboard")}</Link>
            </Button>
          ) : (
            <>
              {pathname !== "/login" && (
                <Button asChild variant="ghost" size="lg">
                  <Link href="/login">{t("nav.login")}</Link>
                </Button>
              )}
              {pathname !== "/register" && (
                <Button asChild size="lg">
                  <Link href="/register">{t("nav.register")}</Link>
                </Button>
              )}
            </>
          )}
          <LocaleSwitcher />
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
