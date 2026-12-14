import { useLocation } from "react-router";
import { useLocale, useTranslations } from "use-intl";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { usePathname, useRouter } from "@/i18n/navigation";
import { isLocale, locales } from "@/i18n/routing";
import { cn } from "@/lib/utils";

/** "sidebar": light on the navy sidebar. */
export function LocaleSwitcher({ variant = "default" }: { variant?: "default" | "sidebar" }) {
  const t = useTranslations("header.language");
  const locale = useLocale();
  const pathname = usePathname();
  const { search, hash } = useLocation();
  const router = useRouter();

  function onChange(next: string) {
    if (isLocale(next)) void router.replace(`${pathname}${search}${hash}`, { locale: next });
  }

  return (
    <Select value={locale} onValueChange={onChange}>
      <SelectTrigger
        aria-label={t("label")}
        className={cn(
          "w-32",
          variant === "sidebar" &&
            "flex-1 border-sidebar-border bg-transparent text-sidebar-foreground hover:bg-sidebar-accent dark:bg-transparent dark:hover:bg-sidebar-accent [&_svg]:text-sidebar-foreground/70",
        )}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {locales.map((item) => (
          <SelectItem key={item} value={item} lang={item}>
            {t(item)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
