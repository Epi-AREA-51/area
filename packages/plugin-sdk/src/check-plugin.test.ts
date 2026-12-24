// The checks the server runs on every plugin at startup (#169): triggers poll, the other kinds do
// not, and a node type may ask for the user's credential. First tests of the SDK.
import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { checkPlugin, definePlugin, SDK_VERSION, type NodeTypeDefinition } from "./index.ts";

const description = { fr: "Un type de test", en: "A test type" };

function trigger(fields: Partial<NodeTypeDefinition> = {}): NodeTypeDefinition {
    return {
        key: "demo.new_item",
        kind: "trigger",
        params: ["list"],
        publishes: ["title"],
        description,
        credential: true,
        async poll(_ctx, _params, _since) {
            return [{ eventId: "1", data: { title: "First" } }];
        },
        async execute(ctx) {
            return { outputs: { title: ctx.event["title"] ?? "" } };
        },
        ...fields,
    };
}

function action(fields: Partial<NodeTypeDefinition> = {}): NodeTypeDefinition {
    return {
        key: "demo.send",
        kind: "action",
        params: ["text"],
        publishes: ["id"],
        description,
        async execute() {
            return { outputs: { id: "1" } };
        },
        ...fields,
    };
}

function condition(fields: Partial<NodeTypeDefinition> = {}): NodeTypeDefinition {
    return { ...action(), key: "demo.check", kind: "condition", publishes: ["result"], ...fields };
}

function problemsOf(...nodeTypes: NodeTypeDefinition[]): string[] {
    return checkPlugin(definePlugin({ service: "demo", nodeTypes }));
}

const noPoll = undefined as unknown as NodeTypeDefinition["poll"];
const somePoll: NodeTypeDefinition["poll"] = async () => [];

describe("checkPlugin: triggers and poll", () => {
    test("accepts a trigger with poll, an action and a condition without it", () => {
        assert.deepEqual(problemsOf(trigger(), action(), condition()), []);
    });

    test("refuses a trigger without poll: nothing could detect its events", () => {
        const problems = problemsOf(trigger({ poll: noPoll }));

        assert.equal(problems.length, 1);
        assert.match(problems[0] ?? "", /"demo\.new_item".*trigger must have a poll function/);
    });

    test("refuses a trigger whose poll is not a function", () => {
        const problems = problemsOf(trigger({ poll: "every minute" as unknown as NodeTypeDefinition["poll"] }));

        assert.equal(problems.length, 1);
        assert.match(problems[0] ?? "", /trigger must have a poll function/);
    });

    test("refuses poll on an action: only a trigger detects events", () => {
        const problems = problemsOf(action({ poll: somePoll }));

        assert.equal(problems.length, 1);
        assert.match(problems[0] ?? "", /"demo\.send".*only a trigger has a poll function/);
    });

    test("refuses poll on a condition", () => {
        const problems = problemsOf(condition({ poll: somePoll }));

        assert.equal(problems.length, 1);
        assert.match(problems[0] ?? "", /"demo\.check".*only a trigger has a poll function/);
    });
});

describe("checkPlugin: credential", () => {
    test("accepts credential true or false, and no credential at all", () => {
        assert.deepEqual(problemsOf(action({ credential: true })), []);
        assert.deepEqual(problemsOf(action({ credential: false })), []);
        assert.deepEqual(problemsOf(action()), []);
    });

    test("refuses a credential that is not true or false", () => {
        const problems = problemsOf(action({ credential: "github" as unknown as boolean }));

        assert.equal(problems.length, 1);
        assert.match(problems[0] ?? "", /"demo\.send".*credential must be true or false/);
    });
});

describe("checkPlugin: validate", () => {
    test("accepts a validate function, or none", () => {
        assert.deepEqual(problemsOf(action({ validate: () => [] })), []);
        assert.deepEqual(problemsOf(action()), []);
    });

    test("refuses a validate that is not a function", () => {
        const problems = problemsOf(action({ validate: "email" as unknown as () => string[] }));

        assert.equal(problems.length, 1);
        assert.match(problems[0] ?? "", /"demo\.send".*validate must be a function/);
    });
});

describe("SDK version", () => {
    test("is 1.2.0: validate is a new optional field", () => {
        assert.equal(SDK_VERSION, "1.2.0");
    });

    test("a plugin built with SDK 1.0.0 is still accepted: same major version", () => {
        const plugin = { ...definePlugin({ service: "demo", nodeTypes: [action()] }), sdkVersion: "1.0.0" };

        assert.deepEqual(checkPlugin(plugin), []);
    });
});
