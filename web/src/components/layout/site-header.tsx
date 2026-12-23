import { useTranslations } from "use-intl";

import { Button } from "@/components/ui/button";
import { useSession } from "@/features/auth/lib/session";
import { Link, usePathname } from "@/i18n/navigation";

import { Logo } from "./logo";
import { PreferencesMenu } from "./preferences";

export function SiteHeader() {
  const t = useTranslations();
  const pathname = usePathname();
  const { data: user } = useSession();

  return (
    <header className="mx-auto flex w-full max-w-[1360px] items-center gap-2 px-4 py-4 sm:px-8">
      <Link
        href="/"
        className="rounded-full focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none"
        aria-label={t("common.homeLink")}
      >
        <Logo />
      </Link>
      <div className="ml-auto flex items-center gap-1 sm:gap-2">
        {user ? (
          <Button asChild>
            <Link href="/dashboard">{t("nav.dashboard")}</Link>
          </Button>
        ) : (
          <>
            {pathname !== "/login" && (
              <Button asChild variant="ghost">
                <Link href="/login">{t("nav.login")}</Link>
              </Button>
            )}
            {pathname !== "/register" && (
              <Button asChild variant="secondary" className="hidden sm:inline-flex">
                <Link href="/register">{t("nav.register")}</Link>
              </Button>
            )}
          </>
        )}
        <PreferencesMenu />
      </div>
    </header>
  );
}
