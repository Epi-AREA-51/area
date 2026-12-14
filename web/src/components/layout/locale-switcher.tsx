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

export function LocaleSwitcher() {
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
      <SelectTrigger aria-label={t("label")} className="w-32">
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
