// The Gmail plugin: gmail.send_email.
// A fake HTTP client stands for Google: no email is ever sent by the tests.

import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { inspect } from "node:util";
import { checkPlugin, type ExecutionContext, type HttpClient, type Params } from "@area/plugin-sdk";
import { gmailPlugin } from "./index.ts";

const TOKEN = "ya29.secret-access-token";
const SEND_URL = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send";
const PARAMS = { to: "reviewer@example.com", subject: "New PR: Fix login", body: "Please review it." };

type Call = { readonly url: string; readonly init: RequestInit | undefined };

function fakeGoogle(status = 200, answer: unknown = { id: "18c1f2", threadId: "18c1f2", labelIds: ["SENT"] }) {
    const calls: Call[] = [];
    const http: HttpClient = async (input, init) => {
        calls.push({ url: String(input instanceof URL ? input.href : input), init });
        return new Response(JSON.stringify(answer), {
            status,
            headers: { "content-type": "application/json" },
        });
    };
    return { http, calls };
}

function contextWith(http: HttpClient, credential: string | undefined): ExecutionContext {
    const context = { http, logger: { info() {}, warn() {}, error() {} }, event: {} };
    return credential === undefined ? context : { ...context, credential };
}

function sendEmail() {
    const nodeType = gmailPlugin.nodeTypes.find((candidate) => candidate.key === "gmail.send_email");
    assert.ok(nodeType, "gmail.send_email is not declared");
    return nodeType;
}

function run(params: Params, http: HttpClient, credential: string | undefined = TOKEN) {
    return sendEmail().execute(contextWith(http, credential), params);
}

// The email as Google would read it: the "raw" field, decoded from base64url.
function sentEmail(call: Call | undefined): { headers: string[]; body: string } {
    const sent = call?.init?.body;
    assert.ok(typeof sent === "string", "the request body is not JSON text");
    const { raw } = JSON.parse(sent) as { raw: string };
    const email = Buffer.from(raw, "base64url").toString("utf8");
    const end = email.indexOf("\r\n\r\n");
    assert.ok(end !== -1, "no empty line between the headers and the body");
    return { headers: email.slice(0, end).split("\r\n"), body: email.slice(end + 4) };
}

function encodedWord(text: string): string {
    return `=?UTF-8?B?${Buffer.from(text, "utf8").toString("base64")}?=`;
}

describe("Gmail plugin", () => {
    test("passes the checks the server runs at startup", () => {
        assert.deepEqual(checkPlugin(gmailPlugin), []);
    });

    test("declares an action taking a recipient, a subject, a body and the owner's token as credential, publishing message_id", () => {
        const nodeType = sendEmail();

        assert.equal(nodeType.kind, "action");
        assert.deepEqual(nodeType.params, ["to", "subject", "body"]);
        assert.equal(nodeType.credential, true);
        assert.equal(nodeType.secretParams, undefined);
        assert.deepEqual(nodeType.publishes, ["message_id"]);
    });
});

describe("gmail.send_email", () => {
    test("posts the email to the Gmail send endpoint with the token", async () => {
        const google = fakeGoogle();

        await run(PARAMS, google.http);

        assert.equal(google.calls.length, 1);
        assert.equal(google.calls[0]?.url, SEND_URL);
        assert.equal(google.calls[0]?.init?.method, "POST");
        const headers = new Headers(google.calls[0]?.init?.headers);
        assert.equal(headers.get("authorization"), `Bearer ${TOKEN}`);
        assert.equal(headers.get("content-type"), "application/json");
    });

    test("the email has the recipient, the subject and the body", async () => {
        const google = fakeGoogle();

        await run(PARAMS, google.http);

        const email = sentEmail(google.calls[0]);
        assert.ok(email.headers.includes("To: reviewer@example.com"));
        assert.ok(email.headers.includes(`Subject: ${encodedWord("New PR: Fix login")}`));
        assert.ok(email.headers.includes("Content-Type: text/plain; charset=UTF-8"));
        assert.equal(email.body, "Please review it.");
    });

    test("accents survive in the subject and the body", async () => {
        const google = fakeGoogle();

        await run({ ...PARAMS, subject: "PR corrigée", body: "Relis-la, s'il te plaît : é à ç" }, google.http);

        const email = sentEmail(google.calls[0]);
        assert.ok(email.headers.includes(`Subject: ${encodedWord("PR corrigée")}`));
        assert.equal(email.body, "Relis-la, s'il te plaît : é à ç");
    });

    test("publishes the id of the email Gmail sent", async () => {
        const google = fakeGoogle(200, { id: "abc123", threadId: "abc123", labelIds: ["SENT"] });

        const result = await run(PARAMS, google.http);

        assert.deepEqual(result, { outputs: { message_id: "abc123" } });
    });

    test("gives up after a timeout: the request carries an abort signal", async () => {
        const google = fakeGoogle();

        await run(PARAMS, google.http);

        assert.ok(google.calls[0]?.init?.signal instanceof AbortSignal);
    });

    test("fails when Gmail answers with an error code, such as an expired token", async () => {
        const google = fakeGoogle(401, { error: { code: 401, message: "Invalid Credentials" } });

        await assert.rejects(run(PARAMS, google.http), /Gmail answered 401/);
    });

    test("fails when Gmail answers without an email id", async () => {
        const google = fakeGoogle(200, {});

        await assert.rejects(run(PARAMS, google.http), /without an email id/);
    });

    test("the error never contains the token, which is a secret", async () => {
        const google = fakeGoogle(500, { error: { message: `bad token ${TOKEN}` } });

        await assert.rejects(run(PARAMS, google.http), (error: unknown) => {
            assert.doesNotMatch(inspect(error), /secret-access-token/);
            return true;
        });
    });

    test("fails without leaking the token when Gmail cannot be reached", async () => {
        const networkDown: HttpClient = async (_input, init) => {
            throw new TypeError(`fetch failed with headers ${JSON.stringify(init?.headers)}`);
        };

        await assert.rejects(run(PARAMS, networkDown), (error: unknown) => {
            assert.ok(error instanceof Error);
            assert.match(error.message, /could not reach Gmail/);
            assert.doesNotMatch(inspect(error), /secret-access-token/);
            return true;
        });
    });

    for (const missing of ["to", "subject", "body"]) {
        test(`fails without calling Gmail when ${missing} is empty`, async () => {
            const google = fakeGoogle();

            await assert.rejects(run({ ...PARAMS, [missing]: "" }, google.http), new RegExp(missing));
            assert.equal(google.calls.length, 0);
        });
    }

    for (const [label, credential] of [["missing", undefined], ["empty", ""]] as const) {
        test(`fails without calling Gmail when the owner's token is ${label}: Gmail is not connected`, async () => {
            const google = fakeGoogle();

            // Not run(): a default parameter would replace undefined with the test credential.
            await assert.rejects(sendEmail().execute(contextWith(google.http, credential), PARAMS), /Gmail is not connected/);
            assert.equal(google.calls.length, 0);
        });
    }

    test("validates that the recipient and the subject hold no line break", () => {
        const { validate } = sendEmail();

        assert.deepEqual(validate?.(PARAMS), []);
        assert.deepEqual(validate?.({ to: "a@b.co\nBcc: c@d.co", subject: "Hi\r", body: "One\nTwo" }), ["to", "subject"]);
    });

    for (const field of ["to", "subject"]) {
        for (const lineBreak of ["\n", "\r", "\r\n"]) {
            test(`refuses a line break ${JSON.stringify(lineBreak)} in ${field}: no hidden Bcc`, async () => {
                const google = fakeGoogle();
                const params = { ...PARAMS, [field]: `Fix login${lineBreak}Bcc: attacker@example.com` };

                await assert.rejects(run(params, google.http), new RegExp(`line break in ${field}`));
                assert.equal(google.calls.length, 0);
            });
        }
    }
});
