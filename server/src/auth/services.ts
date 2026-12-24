// The services a user can connect, and how. Until the plugins of these services declare their
// own connection (docs/tech-selection/backend.md, Generic OAuth), the list lives here.

export const SERVICE_IDS = ["github", "gmail", "google_calendar", "discord"] as const;
export type ServiceId = (typeof SERVICE_IDS)[number];

export type OAuthProvider = "github" | "google";

export type OAuthConnectionMethod = {
  readonly method: "oauth";
  readonly provider: OAuthProvider;
  readonly scopes: readonly string[];
};

export type ServiceConnectionMethod = OAuthConnectionMethod | { readonly method: "webhook" };

export const SERVICES: Readonly<Record<ServiceId, ServiceConnectionMethod>> = {
  // Reads the pull requests of the user's repositories, private ones included.
  github: { method: "oauth", provider: "github", scopes: ["repo"] },
  // Sends emails only: no read access to the mailbox.
  gmail: { method: "oauth", provider: "google", scopes: ["https://www.googleapis.com/auth/gmail.send"] },
  // Reads and adds events, only on the calendars the user owns.
  google_calendar: {
    method: "oauth",
    provider: "google",
    scopes: ["https://www.googleapis.com/auth/calendar.events.owned"],
  },
  // The credential is the URL of a channel webhook, which only posts in that channel.
  discord: { method: "webhook" },
};

export function isServiceId(value: string): value is ServiceId {
  return (SERVICE_IDS as readonly string[]).includes(value);
}

/** An OAuth account as Better Auth stores it, with its scopes separated by commas. */
export type OAuthAccount = { readonly providerId: string; readonly scope?: string | null };

/**
 * Whether the user connected this service with this account. Gmail and Google Calendar share the
 * google provider: only the granted scopes tell them apart, and Google lets the user refuse some.
 * A provider that gives no scope granted all those asked for (RFC 6749, section 5.1).
 */
export function grants(account: OAuthAccount, service: OAuthConnectionMethod): boolean {
  if (account.providerId !== service.provider) {
    return false;
  }
  const granted = scopesOf(account);
  return granted.length === 0 || service.scopes.every((scope) => granted.includes(scope));
}

/**
 * The scopes an account keeps once a service is disconnected, or undefined when no other service
 * uses the account: it can then be deleted.
 */
export function scopesWithout(account: OAuthAccount, service: OAuthConnectionMethod): string | undefined {
  const kept = scopesOf(account).filter((scope) => !service.scopes.includes(scope));
  const stillUsed = Object.values(SERVICES).some(
    (other) => other.method === "oauth" && other.provider === account.providerId && other.scopes.every((scope) => kept.includes(scope)),
  );
  return stillUsed ? kept.join(",") : undefined;
}

function scopesOf({ scope }: OAuthAccount): string[] {
  return (scope ?? "").split(",").filter((name) => name !== "");
}

/**
 * The only webhook URLs the server accepts: it posts to them later, so any other host would let a
 * user make the server call an address of their choice.
 */
const DISCORD_WEBHOOK = /^https:\/\/(?:discord\.com|discordapp\.com)\/api\/webhooks\/\d{1,25}\/[\w-]{1,100}$/;

export function isDiscordWebhook(url: string): boolean {
  return DISCORD_WEBHOOK.test(url);
}
