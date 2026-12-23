import { SettingsIcon } from "lucide-react";
import { useTheme } from "next-themes";
import { useLocation } from "react-router";
import { useLocale, useTranslations } from "use-intl";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { usePathname, useRouter } from "@/i18n/navigation";
import { isLocale, locales } from "@/i18n/routing";

const THEMES = ["light", "dark", "system"] as const;

/** Language and theme, as groups of a menu. */
export function PreferenceItems() {
  const t = useTranslations("header");
  const locale = useLocale();
  const pathname = usePathname();
  const { search, hash } = useLocation();
  const router = useRouter();
  const { theme, setTheme } = useTheme();

  function changeLocale(next: string) {
    if (isLocale(next)) void router.replace(`${pathname}${search}${hash}`, { locale: next });
  }

  return (
    <>
      <DropdownMenuLabel>{t("language.label")}</DropdownMenuLabel>
      <DropdownMenuRadioGroup value={locale} onValueChange={changeLocale}>
        {locales.map((item) => (
          <DropdownMenuRadioItem key={item} value={item} lang={item}>
            {t(`language.${item}`)}
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
      <DropdownMenuSeparator />
      <DropdownMenuLabel>{t("theme.label")}</DropdownMenuLabel>
      <DropdownMenuRadioGroup value={theme} onValueChange={setTheme}>
        {THEMES.map((item) => (
          <DropdownMenuRadioItem key={item} value={item}>
            {t(`theme.${item}`)}
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
    </>
  );
}

/** The same choices for a visitor, who has no account menu. */
export function PreferencesMenu() {
  const t = useTranslations("header");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-lg" aria-label={t("preferences")}>
          <SettingsIcon aria-hidden="true" className="size-5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <PreferenceItems />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
