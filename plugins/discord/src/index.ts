// Discord plugin: discord.send_message.
// The channel webhook is the owner's credential, given by the server in ctx.credential.

import { definePlugin, isObject, requestJson, requireCredential, requireParam } from "@area/plugin-sdk";

const SEND_MESSAGE = { key: "discord.send_message", service: "Discord" };

export const discordPlugin = definePlugin({
    service: "discord",
    nodeTypes: [
        {
            key: SEND_MESSAGE.key,
            kind: "action",
            params: ["content"],
            credential: true,
            publishes: ["message_id"],
            description: {
                fr: "Envoie un message dans un salon Discord, par son webhook",
                en: "Sends a message to a Discord channel, through its webhook",
            },
            async execute(ctx, params) {
                const webhook = requireCredential(SEND_MESSAGE, ctx);
                const content = requireParam(SEND_MESSAGE, params, "content");
                const message = await requestJson(SEND_MESSAGE, ctx, `${webhook}?wait=true`, {
                    method: "POST",
                    headers: { "content-type": "application/json" },
                    body: JSON.stringify({ content, allowed_mentions: { parse: [] } }),
                });
                if (!isObject(message) || typeof message.id !== "string") {
                    throw new Error("discord.send_message: Discord answered without a message id");
                }
                return { outputs: { message_id: message.id } };
            },
        },
    ],
});
