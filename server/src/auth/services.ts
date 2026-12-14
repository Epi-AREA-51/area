// The services a user can connect, and how. Until the plugins of these services declare their
// own connection (ADR "benchmark-technique-backend", Generic OAuth), the list lives here.

export const SERVICE_IDS = ["github", "gmail", "discord"] as const;
export type ServiceId = (typeof SERVICE_IDS)[number];

export type OAuthProvider = "github" | "google";

export type ServiceConnectionMethod =
  | { readonly method: "oauth"; readonly provider: OAuthProvider; readonly scopes: readonly string[] }
  | { readonly method: "webhook" };

export const SERVICES: Readonly<Record<ServiceId, ServiceConnectionMethod>> = {
  // Reads the pull requests of the user's repositories, private ones included.
  github: { method: "oauth", provider: "github", scopes: ["repo"] },
  // Sends emails only: no read access to the mailbox.
  gmail: { method: "oauth", provider: "google", scopes: ["https://www.googleapis.com/auth/gmail.send"] },
  // The credential is the URL of a channel webhook, which only posts in that channel.
  discord: { method: "webhook" },
};

export function isServiceId(value: string): value is ServiceId {
  return (SERVICE_IDS as readonly string[]).includes(value);
}

/**
 * The only webhook URLs the server accepts: it posts to them later, so any other host would let a
 * user make the server call an address of their choice.
 */
const DISCORD_WEBHOOK = /^https:\/\/(?:discord\.com|discordapp\.com)\/api\/webhooks\/\d{1,25}\/[\w-]{1,100}$/;

export function isDiscordWebhook(url: string): boolean {
  return DISCORD_WEBHOOK.test(url);
}
