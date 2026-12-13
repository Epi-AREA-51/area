export const DEMO_USER_ID = "00000000-0000-4000-8000-000000000001";

export const DEMO_NODE_TYPES: Readonly<Record<string, readonly string[]>> = {
  "github.pr_opened": ["title", "url", "author", "base", "number"],
  "logic.condition": [],
  "discord.send_message": ["message_url"],
  "gmail.send_mail": ["message_id"],
};
