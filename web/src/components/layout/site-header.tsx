import { useTranslations } from "use-intl";

import { Link } from "@/i18n/navigation";

import { AppNav } from "./app-nav";
import { LocaleSwitcher } from "./locale-switcher";
import { ThemeToggle } from "./theme-toggle";

export function SiteHeader({ withNav }: { withNav: boolean }) {
  const t = useTranslations("common");

  return (
    <header className="border-b">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-4 px-4 py-3">
        <Link href="/" className="rounded-sm text-lg font-semibold" aria-label={t("homeLink")}>
          {t("appName")}
        </Link>
        {withNav && <AppNav />}
        <div className="ml-auto flex items-center gap-2">
          <LocaleSwitcher />
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
