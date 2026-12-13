import { useEffect } from "react";
import { Navigate, Outlet, ScrollRestoration, useLocation, useParams } from "react-router";
import { IntlProvider } from "use-intl";

import { SkipLink } from "@/components/layout/skip-link";
import { detectLocale, isLocale, localizePath, messages } from "@/i18n/routing";

const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Sends a path without a locale to the same path in the browser's language: /login -> /fr/login. */
export function RedirectToLocale() {
  const { pathname, search, hash } = useLocation();
  return <Navigate replace to={`${localizePath(pathname, detectLocale())}${search}${hash}`} />;
}

/** Every page lives under /fr or /en. */
export function LocaleLayout() {
  const { locale } = useParams();

  useEffect(() => {
    if (isLocale(locale)) document.documentElement.lang = locale;
  }, [locale]);

  if (!isLocale(locale)) return <RedirectToLocale />;

  return (
    <IntlProvider locale={locale} messages={messages[locale]} timeZone={timeZone}>
      <SkipLink />
      <Outlet />
      <ScrollRestoration />
    </IntlProvider>
  );
}
