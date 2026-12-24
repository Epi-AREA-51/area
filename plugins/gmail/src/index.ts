// Gmail plugin: gmail.send_email.
// Sends through the Gmail API with the owner's OAuth access token (scope gmail.send), given by the
// server in ctx.credential.

import { definePlugin, type Params, type PluginContext } from "@area/plugin-sdk";

const SEND_URL = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send";
const LINE_BREAK = /[\r\n]/;
const TIMEOUT_MS = 10_000;

export const gmailPlugin = definePlugin({
    service: "gmail",
    nodeTypes: [
        {
            key: "gmail.send_email",
            kind: "action",
            params: ["to", "subject", "body"],
            credential: true,
            publishes: ["message_id"],
            description: {
                fr: "Envoie un e-mail depuis le compte Gmail de l'utilisateur",
                en: "Sends an email from the user's Gmail account",
            },
            validate: (params) => ["to", "subject"].filter((name) => LINE_BREAK.test(params[name] ?? "")),
            async execute(ctx, params) {
                const token = credentialOf(ctx);
                const to = required(params, "to");
                const subject = required(params, "subject");
                const body = required(params, "body");
                refuseLineBreak(to, "to");
                refuseLineBreak(subject, "subject");

                const email = [
                    `To: ${to}`,
                    `Subject: =?UTF-8?B?${base64(subject)}?=`,
                    "Content-Type: text/plain; charset=UTF-8",
                    "",
                    body,
                ].join("\r\n");

                let response: Response;
                try {
                    response = await ctx.http(SEND_URL, {
                        method: "POST",
                        headers: {
                            authorization: `Bearer ${token}`,
                            "content-type": "application/json",
                        },
                        body: JSON.stringify({ raw: base64url(email) }),
                        signal: AbortSignal.timeout(TIMEOUT_MS),
                    });
                } catch {
                    throw new Error("gmail.send_email: could not reach Gmail");
                }
                if (!response.ok) {
                    throw new Error(`gmail.send_email: Gmail answered ${response.status}`);
                }
                const sent: unknown = await response.json();
                if (typeof sent !== "object" || sent === null || !("id" in sent) || typeof sent.id !== "string") {
                    throw new Error("gmail.send_email: Gmail answered without an email id");
                }
                return { outputs: { message_id: sent.id } };
            },
        },
    ],
});

function credentialOf(ctx: PluginContext): string {
    if (ctx.credential === undefined || ctx.credential === "") {
        throw new Error("gmail.send_email: Gmail is not connected");
    }
    return ctx.credential;
}

function required(params: Params, name: string): string {
    const value = params[name];
    if (value === undefined || value === "") {
        throw new Error(`gmail.send_email: the ${name} parameter is empty`);
    }
    return value;
}

function refuseLineBreak(value: string, name: string): void {
    if (LINE_BREAK.test(value)) {
        throw new Error(`gmail.send_email: line break in ${name}`);
    }
}

function base64(text: string): string {
    let binary = "";
    for (const byte of new TextEncoder().encode(text)) {
        binary += String.fromCharCode(byte);
    }
    return btoa(binary);
}

function base64url(text: string): string {
    return base64(text).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}
