import type messages from "./messages/fr.json";
import type { Locale } from "./routing";

// Type-safe translation keys and locales: a missing or misspelled key fails `tsc`.
declare module "use-intl" {
  interface AppConfig {
    Locale: Locale;
    Messages: typeof messages;
  }
}
