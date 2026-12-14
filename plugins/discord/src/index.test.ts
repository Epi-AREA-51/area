// The Discord plugin: discord.send_message.
// A fake HTTP client stands for Discord: no message is ever sent by the tests.

import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { inspect } from "node:util";
import { checkPlugin, type ExecutionContext, type HttpClient, type Params } from "@area/plugin-sdk";
import { discordPlugin } from "./index.ts";

const WEBHOOK = "https://discord.com/api/webhooks/123/secret-token";
const PARAMS = { webhook_url: WEBHOOK, content: "New PR: Fix login" };

type Call = { readonly url: string; readonly init: RequestInit | undefined };

function fakeDiscord(status = 200, answer: unknown = { id: "111", channel_id: "222" }) {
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

function contextWith(http: HttpClient): ExecutionContext {
    return { http, logger: { info() {}, warn() {}, error() {} }, event: {} };
}

function sendMessage() {
    const nodeType = discordPlugin.nodeTypes.find((candidate) => candidate.key === "discord.send_message");
    assert.ok(nodeType, "discord.send_message is not declared");
    return nodeType;
}

function run(params: Params, http: HttpClient) {
    return sendMessage().execute(contextWith(http), params);
}

function sentBody(call: Call | undefined): unknown {
    const body = call?.init?.body;
    return typeof body === "string" ? JSON.parse(body) : undefined;
}

describe("Discord plugin", () => {
    test("passes the checks the server runs at startup", () => {
        assert.deepEqual(checkPlugin(discordPlugin), []);
    });

    test("declares an action taking a secret webhook and a content, publishing message_id", () => {
        const nodeType = sendMessage();

        assert.equal(nodeType.kind, "action");
        assert.deepEqual(nodeType.params, ["webhook_url", "content"]);
        assert.deepEqual(nodeType.secretParams, ["webhook_url"]);
        assert.deepEqual(nodeType.publishes, ["message_id"]);
    });
});

describe("discord.send_message", () => {
    test("posts the content as JSON to the webhook, waiting for the message", async () => {
        const discord = fakeDiscord();

        await run(PARAMS, discord.http);

        assert.equal(discord.calls.length, 1);
        assert.equal(discord.calls[0]?.url, `${WEBHOOK}?wait=true`);
        assert.equal(discord.calls[0]?.init?.method, "POST");
        assert.equal(new Headers(discord.calls[0]?.init?.headers).get("content-type"), "application/json");
        assert.equal((sentBody(discord.calls[0]) as { content: string }).content, "New PR: Fix login");
    });

    test("publishes the id of the message Discord created", async () => {
        const discord = fakeDiscord(200, { id: "987", channel_id: "222" });

        const result = await run(PARAMS, discord.http);

        assert.deepEqual(result, { outputs: { message_id: "987" } });
    });

    test("mentions are disabled: @everyone in a PR title notifies nobody", async () => {
        const discord = fakeDiscord();

        await run({ ...PARAMS, content: "New PR: @everyone look" }, discord.http);

        assert.equal(discord.calls.length, 1);
        assert.deepEqual(
            (sentBody(discord.calls[0]) as { allowed_mentions: unknown }).allowed_mentions,
            { parse: [] },
        );
    });

    test("gives up after a timeout: the request carries an abort signal", async () => {
        const discord = fakeDiscord();

        await run(PARAMS, discord.http);

        assert.ok(discord.calls[0]?.init?.signal instanceof AbortSignal);
    });

    test("fails when Discord answers with an error", async () => {
        const discord = fakeDiscord(404, { message: "Unknown Webhook", code: 10015 });

        await assert.rejects(run(PARAMS, discord.http), /Discord answered 404/);
    });

    test("fails when Discord answers without a message id", async () => {
        const discord = fakeDiscord(200, {});

        await assert.rejects(run(PARAMS, discord.http), /without a message id/);
    });

    test("the error never contains the webhook, which is a secret", async () => {
        const discord = fakeDiscord(500, { message: `bad ${WEBHOOK}` });

        await assert.rejects(run(PARAMS, discord.http), (error: unknown) => {
            assert.doesNotMatch(inspect(error), /secret-token|webhooks/);
            return true;
        });
    });

    test("fails without leaking the webhook when Discord cannot be reached", async () => {
        const networkDown: HttpClient = async (input) => {
            throw new TypeError(`fetch failed: could not connect to ${String(input)}`);
        };

        await assert.rejects(run(PARAMS, networkDown), (error: unknown) => {
            assert.ok(error instanceof Error);
            assert.match(error.message, /could not reach Discord/);
            assert.doesNotMatch(inspect(error), /secret-token|webhooks/);
            return true;
        });
    });

    for (const missing of ["webhook_url", "content"]) {
        test(`fails without calling Discord when ${missing} is empty`, async () => {
            const discord = fakeDiscord();

            await assert.rejects(run({ ...PARAMS, [missing]: "" }, discord.http), new RegExp(missing));
            assert.equal(discord.calls.length, 0);
        });
    }
});
