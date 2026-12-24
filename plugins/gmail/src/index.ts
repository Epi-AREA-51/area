// Gmail plugin: gmail.send_email.
// Sends through the Gmail API with the owner's OAuth access token (scope gmail.send), given by the
// server in ctx.credential.

import { definePlugin, isObject, requestJson, requireCredential, requireParam } from "@area/plugin-sdk";

const SEND_URL = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send";
const LINE_BREAK = /[\r\n]/;
const SEND_EMAIL = { key: "gmail.send_email", service: "Gmail" };

export const gmailPlugin = definePlugin({
    service: "gmail",
    nodeTypes: [
        {
            key: SEND_EMAIL.key,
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
                const token = requireCredential(SEND_EMAIL, ctx);
                const to = requireParam(SEND_EMAIL, params, "to");
                const subject = requireParam(SEND_EMAIL, params, "subject");
                const body = requireParam(SEND_EMAIL, params, "body");
                refuseLineBreak(to, "to");
                refuseLineBreak(subject, "subject");

                const email = [
                    `To: ${to}`,
                    `Subject: =?UTF-8?B?${base64(subject)}?=`,
                    "Content-Type: text/plain; charset=UTF-8",
                    "",
                    body,
                ].join("\r\n");

                const sent = await requestJson(SEND_EMAIL, ctx, SEND_URL, {
                    method: "POST",
                    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
                    body: JSON.stringify({ raw: base64url(email) }),
                });
                if (!isObject(sent) || typeof sent.id !== "string") {
                    throw new Error("gmail.send_email: Gmail answered without an email id");
                }
                return { outputs: { message_id: sent.id } };
            },
        },
    ],
});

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
