// Data substitution: {{ node.key }} is replaced by a published value, never evaluated as code.
// Decided: a missing value is reported, not handled here;
// values are string | number | boolean.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { substitute } from "./substitute.ts";
import type { PublishedValues } from "./types.ts";

// What the trigger of the MVP workflow published for PR #1.
const values: PublishedValues = new Map([
  ["trigger", { title: "Fix login", url: "https://github.com/org/area/pull/1", number: 1, draft: false }],
]);

describe("substitute", () => {
  test("a text without references comes out unchanged", () => {
    assert.deepEqual(substitute("A new PR was opened", values), {
      ok: true,
      text: "A new PR was opened",
    });
  });

  test("replaces a reference, with or without spaces", () => {
    assert.deepEqual(substitute("{{trigger.title}} / {{ trigger.title }}", values), {
      ok: true,
      text: "Fix login / Fix login",
    });
  });

  test("replaces every reference of a text", () => {
    assert.deepEqual(substitute("New PR: {{ trigger.title }} ({{ trigger.url }})", values), {
      ok: true,
      text: "New PR: Fix login (https://github.com/org/area/pull/1)",
    });
  });

  test("numbers and booleans are written as text", () => {
    assert.deepEqual(substitute("PR #{{ trigger.number }}, draft: {{ trigger.draft }}", values), {
      ok: true,
      text: "PR #1, draft: false",
    });
  });

  test("a value containing braces is inserted as is, never substituted again", () => {
    const trap: PublishedValues = new Map([
      ["trigger", { title: "{{ trigger.secret }}", secret: "do-not-show" }],
    ]);

    assert.deepEqual(substitute("Title: {{ trigger.title }}", trap), {
      ok: true,
      text: "Title: {{ trigger.secret }}",
    });
  });

  test("an empty value is not a missing value", () => {
    const empty: PublishedValues = new Map([["trigger", { title: "" }]]);

    assert.deepEqual(substitute("[{{ trigger.title }}]", empty), {
      ok: true,
      text: "[]",
    });
  });

  test("a key the node did not publish is reported as missing", () => {
    assert.deepEqual(substitute("{{ trigger.author }}", values), {
      ok: false,
      missing: [{ node: "trigger", key: "author" }],
    });
  });

  test("a node that did not run is reported as missing", () => {
    assert.deepEqual(substitute("{{ notify_discord.message_url }}", values), {
      ok: false,
      missing: [{ node: "notify_discord", key: "message_url" }],
    });
  });

  test("every missing value is reported, not only the first", () => {
    assert.deepEqual(substitute("{{ trigger.author }} {{ trigger.title }} {{ mail.id }}", values), {
      ok: false,
      missing: [
        { node: "trigger", key: "author" },
        { node: "mail", key: "id" },
      ],
    });
  });

  test("a malformed reference is left as is", () => {
    assert.deepEqual(substitute("{{ trigger }} and {{ trigger.author.login }}", values), {
      ok: true,
      text: "{{ trigger }} and {{ trigger.author.login }}",
    });
  });

  test("a built-in property is not a published value", () => {
    assert.deepEqual(substitute("{{ trigger.constructor }}", values), {
      ok: false,
      missing: [{ node: "trigger", key: "constructor" }],
    });
  });

  test("replacement patterns such as $& in a value stay literal", () => {
    const dollar: PublishedValues = new Map([["trigger", { title: "Price: $& and $1" }]]);

    assert.deepEqual(substitute("Title: {{ trigger.title }}", dollar), {
      ok: true,
      text: "Title: Price: $& and $1",
    });
  });
});
