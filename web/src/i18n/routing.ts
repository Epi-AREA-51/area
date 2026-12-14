import en from "./messages/en.json";
import fr from "./messages/fr.json";

export const locales = ["fr", "en"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "fr";

/** All messages are bundled: two small JSON files, no request when switching language. */
export const messages = { fr, en } satisfies Record<Locale, typeof fr>;

export function isLocale(value: unknown): value is Locale {
  return (locales as readonly unknown[]).includes(value);
}

/** First supported language in the browser preferences, French otherwise. */
export function detectLocale(languages: readonly string[] = navigator.languages): Locale {
  for (const language of languages) {
    const base = language.split("-")[0]?.toLowerCase();
    if (isLocale(base)) return base;
  }
  return defaultLocale;
}

/** "/dashboard" + "en" -> "/en/dashboard". */
export function localizePath(path: string, locale: Locale): string {
  return path === "/" ? `/${locale}` : `/${locale}${path}`;
}

/** "/en/dashboard" -> "/dashboard". */
export function stripLocale(pathname: string): string {
  const [, first, ...rest] = pathname.split("/");
  if (!isLocale(first)) return pathname;
  return `/${rest.join("/")}`;
}
