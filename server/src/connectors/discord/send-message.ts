// Discord "send a message" REAction, key discord.send_message.
// Posts through the channel's incoming webhook: the credential is the webhook URL.

import type { PublishedValue } from "../../engine/domain/types.ts";
import type { NodeType, NodeTypeContext } from "../../engine/outbound/node-type.ts";

export class DiscordSendMessage implements NodeType {
  readonly key = "discord.send_message";
  readonly publishes = ["message_id"];

  async execute(
    params: Readonly<Record<string, string>>,
    context: NodeTypeContext,
  ): Promise<Readonly<Record<string, PublishedValue>>> {
    const content = params["content"];
    if (content === undefined) {
      throw new Error("discord.send_message: the content parameter is missing");
    }
    let response: Response;
    try {
      response = await context.fetch(`${context.credential}?wait=true`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ content, allowed_mentions: { parse: [] } }),
      });
    } catch {
      throw new Error("discord.send_message: could not reach Discord");
    }
    if (!response.ok) {
      throw new Error(`discord.send_message: Discord answered ${response.status}`);
    }
    const message: unknown = await response.json();
    if (typeof message !== "object" || message === null || !("id" in message) || typeof message.id !== "string") {
      throw new Error("discord.send_message: Discord answered without a message id");
    }
    return { message_id: message.id };
  }
}
