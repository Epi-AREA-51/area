// Finding published-key references such as {{ trigger.url }} in a text (#24, reused by #26).
// Decided: keys are flat (node.key), spaces inside the braces are allowed.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { findReferences } from "./references.ts";

describe("findReferences", () => {
  test("a text without braces has no references", () => {
    assert.deepEqual(findReferences("A new PR was opened"), {
      references: [],
      invalid: [],
    });
  });

  test("finds a reference written without spaces", () => {
    assert.deepEqual(findReferences("{{trigger.url}}"), {
      references: [{ node: "trigger", key: "url" }],
      invalid: [],
    });
  });

  test("finds a reference written with spaces", () => {
    assert.deepEqual(findReferences("{{ trigger.url }}"), {
      references: [{ node: "trigger", key: "url" }],
      invalid: [],
    });
  });

  test("finds every reference of a text, in order", () => {
    assert.deepEqual(findReferences("PR {{trigger.title}} by {{ trigger.author }}"), {
      references: [
        { node: "trigger", key: "title" },
        { node: "trigger", key: "author" },
      ],
      invalid: [],
    });
  });

  test("a key path is invalid: keys are flat", () => {
    assert.deepEqual(findReferences("{{ trigger.author.login }}"), {
      references: [],
      invalid: ["{{ trigger.author.login }}"],
    });
  });

  test("a node without a key is invalid", () => {
    assert.deepEqual(findReferences("Hello {{ trigger }}"), {
      references: [],
      invalid: ["{{ trigger }}"],
    });
  });

  test("single braces are plain text", () => {
    assert.deepEqual(findReferences("{trigger.url}"), {
      references: [],
      invalid: [],
    });
  });
});
