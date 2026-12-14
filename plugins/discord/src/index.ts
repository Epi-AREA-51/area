// Discord plugin: discord.send_message.
// The channel webhook is the owner's credential, given by the server in ctx.credential.

import { definePlugin, type Params, type PluginContext } from "@area/plugin-sdk";

const TIMEOUT_MS = 10_000;

export const discordPlugin = definePlugin({
    service: "discord",
    nodeTypes: [
        {
            key: "discord.send_message",
            kind: "action",
            params: ["content"],
            credential: true,
            publishes: ["message_id"],
            description: {
                fr: "Envoie un message dans un salon Discord, par son webhook",
                en: "Sends a message to a Discord channel, through its webhook",
            },
            async execute(ctx, params) {
                const webhook = credentialOf(ctx);
                const content = required(params, "content");
                let response: Response;
                try {
                    response = await ctx.http(`${webhook}?wait=true`, {
                        method: "POST",
                        headers: { "content-type": "application/json" },
                        body: JSON.stringify({ content, allowed_mentions: { parse: [] } }),
                        signal: AbortSignal.timeout(TIMEOUT_MS),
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
                return { outputs: { message_id: message.id } };
            },
        },
    ],
});

function credentialOf(ctx: PluginContext): string {
    if (ctx.credential === undefined || ctx.credential === "") {
        throw new Error("discord.send_message: Discord is not connected");
    }
    return ctx.credential;
}

function required(params: Params, name: string): string {
    const value = params[name];
    if (value === undefined || value === "") {
        throw new Error(`discord.send_message: the ${name} parameter is empty`);
    }
    return value;
}
