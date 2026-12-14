// The Discord "send a message" REAction against the NodeType contract.
// A fake fetch stands for Discord: no message is ever sent by the tests.
// Decided: publishes message_id (one request), mentions are disabled.

import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { inspect } from "node:util";
import { nodeTypeContract } from "../../engine/outbound/node-type.contract.ts";
import { type Call, fakeFetch, urlOf } from "../fake-fetch.testing.ts";
import { DiscordSendMessage } from "./send-message.ts";

const WEBHOOK = "https://discord.com/api/webhooks/123/secret-token";

const DISCORD_MESSAGE = { id: "111", channel_id: "222" };

function fakeDiscord(status = 200, answer: unknown = DISCORD_MESSAGE) {
  return fakeFetch(status, answer);
}

function sentBody(call: Call | undefined): unknown {
  const body = call?.init?.body;
  return typeof body === "string" ? JSON.parse(body) : undefined;
}

nodeTypeContract("DiscordSendMessage", () => new DiscordSendMessage(), () => ({
  params: { content: "New PR: Fix login" },
  context: { credential: WEBHOOK, fetch: fakeDiscord().fetch },
}));

describe("DiscordSendMessage", () => {
  test("posts the content as JSON to the webhook, waiting for the message", async () => {
    const discord = fakeDiscord();

    await new DiscordSendMessage().execute(
      { content: "New PR: Fix login" },
      { credential: WEBHOOK, fetch: discord.fetch },
    );

    assert.equal(discord.calls.length, 1);
    assert.equal(discord.calls[0]?.url, `${WEBHOOK}?wait=true`);
    assert.equal(discord.calls[0]?.init?.method, "POST");
    assert.deepEqual(discord.calls[0]?.init?.headers, { "content-type": "application/json" });
    assert.equal((sentBody(discord.calls[0]) as { content: string }).content, "New PR: Fix login");
  });

  test("publishes the id of the message Discord created", async () => {
    const discord = fakeDiscord(200, { id: "987", channel_id: "222" });

    const published = await new DiscordSendMessage().execute(
      { content: "hello" },
      { credential: WEBHOOK, fetch: discord.fetch },
    );

    assert.deepEqual(published, { message_id: "987" });
  });

  test("mentions are disabled: @everyone in a PR title notifies nobody", async () => {
    const discord = fakeDiscord();

    await new DiscordSendMessage().execute(
      { content: "New PR: @everyone look" },
      { credential: WEBHOOK, fetch: discord.fetch },
    );

    assert.deepEqual(
      (sentBody(discord.calls[0]) as { allowed_mentions: unknown }).allowed_mentions,
      { parse: [] },
    );
  });

  test("fails when Discord answers with an error", async () => {
    const discord = fakeDiscord(404, { message: "Unknown Webhook", code: 10015 });

    await assert.rejects(
      new DiscordSendMessage().execute({ content: "hello" }, { credential: WEBHOOK, fetch: discord.fetch }),
      /Discord answered 404/,
    );
  });

  test("the error never contains the webhook, which is a secret", async () => {
    const discord = fakeDiscord(500, { message: "Internal" });

    await assert.rejects(
      new DiscordSendMessage().execute({ content: "hello" }, { credential: WEBHOOK, fetch: discord.fetch }),
      (error: unknown) => {
        assert.ok(error instanceof Error);
        assert.doesNotMatch(error.message, /secret-token|webhooks/);
        return true;
      },
    );
  });

  test("fails without calling Discord when the content is missing", async () => {
    const discord = fakeDiscord();

    await assert.rejects(
      new DiscordSendMessage().execute({}, { credential: WEBHOOK, fetch: discord.fetch }),
      /content/,
    );
    assert.equal(discord.calls.length, 0);
  });

  test("fails without leaking the webhook when the network is down", async () => {
    const networkDown: typeof fetch = async (input) => {
      throw new TypeError(`fetch failed: could not connect to ${urlOf(input)}`);
    };

    await assert.rejects(
      new DiscordSendMessage().execute({ content: "hello" }, { credential: WEBHOOK, fetch: networkDown }),
      (error: unknown) => {
        assert.ok(error instanceof Error);
        assert.match(error.message, /could not reach Discord/);
        assert.doesNotMatch(inspect(error), /secret-token|webhooks/);
        return true;
      },
    );
  });
});
