import { useLocation, useNavigate } from "react-router";
import { useLocale } from "use-intl";

import { localizePath, stripLocale, type Locale } from "./routing";

// Locale-aware navigation. Use these instead of the react-router ones so the locale is kept.
export { Link } from "./link";

/** Current path without the locale prefix. */
export function usePathname() {
  return stripLocale(useLocation().pathname);
}

export function useRouter() {
  const navigate = useNavigate();
  const current = useLocale();

  return {
    push: (href: string, options?: { locale?: Locale }) =>
      navigate(localizePath(href, options?.locale ?? current)),
    replace: (href: string, options?: { locale?: Locale }) =>
      navigate(localizePath(href, options?.locale ?? current), { replace: true }),
  };
}
