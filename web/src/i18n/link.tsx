import { Link as RouterLink, type LinkProps } from "react-router";
import { useLocale } from "use-intl";

import { localizePath, type Locale } from "./routing";

type LocaleLinkProps = Omit<LinkProps, "to"> & {
  /** Path without the locale, e.g. "/dashboard". */
  href: string;
  /** Defaults to the current locale. */
  locale?: Locale;
};

/** Link that keeps the current locale. Use it instead of the react-router Link. */
export function Link({ href, locale, ...props }: LocaleLinkProps) {
  const current = useLocale();
  return <RouterLink to={localizePath(href, locale ?? current)} {...props} />;
}
