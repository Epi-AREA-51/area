import assert from "node:assert/strict";
import { definePlugin } from "@area/plugin-sdk";
import { describe, test } from "vitest";
import { InMemoryCredentialStore } from "../adapters/in-memory/in-memory-credential-store.ts";
import { InMemoryWorkflowRepository } from "../adapters/in-memory/in-memory-workflow-repository.ts";
import { NodeTypeRegistry } from "../adapters/registry/node-type-registry.ts";
import { Workflow } from "../domain/workflow.ts";
import type { CredentialStore } from "../outbound/credential-store.ts";
import { EnableWorkflow } from "./enable-workflow.ts";

const ADA = "user-ada";
const ID = "00000000-0000-4000-8000-000000000001";

function plugin(service: string, key: string, kind: "trigger" | "action", credential: boolean) {
    return definePlugin({
        service,
        nodeTypes: [
            {
                key,
                kind,
                params: [],
                publishes: [],
                credential,
                description: { fr: key, en: key },
                ...(kind === "trigger" ? { poll: async () => [] } : {}),
                execute: async () => ({ outputs: {} }),
            },
        ],
    });
}

async function setUp(credentials: CredentialStore = new InMemoryCredentialStore()) {
    const registry = new NodeTypeRegistry(
        [
            plugin("github", "github.pr_opened", "trigger", true),
            plugin("discord", "discord.send_message", "action", true),
            plugin("logic", "logic.log", "action", false),
        ],
        () => ({
            http: () => Promise.reject(new Error("enabling never calls a service")),
            logger: { info() {}, warn() {}, error() {} },
        }),
    );
    const repository = new InMemoryWorkflowRepository();
    await repository.save(
        new Workflow({
            id: ID,
            ownerId: ADA,
            name: "PR to Discord",
            nodes: [
                { name: "trigger", type: "github.pr_opened", params: {} },
                { name: "log", type: "logic.log", params: {} },
                { name: "notify", type: "discord.send_message", params: {} },
                { name: "again", type: "discord.send_message", params: {} },
            ],
            links: [
                { from: "trigger", to: "log" },
                { from: "log", to: "notify" },
                { from: "notify", to: "again" },
            ],
        }),
    );
    return { enable: new EnableWorkflow(repository, registry, credentials), repository };
}

describe("EnableWorkflow", () => {
    test("refuses to turn a workflow on and names each service to connect once, at its first node", async () => {
        const { enable, repository } = await setUp();

        const result = await enable.execute(ADA, ID, true);

        assert.ok(!result.ok && result.reason === "SERVICES_NOT_CONNECTED");
        assert.deepEqual(result.errors, [
            { code: "SERVICE_NOT_CONNECTED", node: "trigger", service: "github" },
            { code: "SERVICE_NOT_CONNECTED", node: "notify", service: "discord" },
        ]);
        assert.equal((await repository.get(ADA, ID))?.enabled, false);
    });

    test("names only the services still to connect", async () => {
        const { enable } = await setUp(new InMemoryCredentialStore({ [`${ADA}:github`]: "gho_ada" }));

        const result = await enable.execute(ADA, ID, true);

        assert.ok(!result.ok && result.reason === "SERVICES_NOT_CONNECTED");
        assert.deepEqual(result.errors, [{ code: "SERVICE_NOT_CONNECTED", node: "notify", service: "discord" }]);
    });

    test("counts a connection that cannot be read as one to connect again", async () => {
        const unreadable: CredentialStore = {
            credentialFor: (_userId, service) =>
                service === "github" ? Promise.reject(new Error("does not decrypt")) : Promise.resolve("https://discord.com/api/webhooks/1/a"),
        };
        const { enable } = await setUp(unreadable);

        const result = await enable.execute(ADA, ID, true);

        assert.ok(!result.ok && result.reason === "SERVICES_NOT_CONNECTED");
        assert.deepEqual(result.errors, [{ code: "SERVICE_NOT_CONNECTED", node: "trigger", service: "github" }]);
    });

    test("turns the workflow on once every service is connected", async () => {
        const { enable, repository } = await setUp(
            new InMemoryCredentialStore({ [`${ADA}:github`]: "gho_ada", [`${ADA}:discord`]: "https://discord.com/api/webhooks/1/a" }),
        );

        const result = await enable.execute(ADA, ID, true);

        assert.ok(result.ok);
        assert.equal(result.workflow.enabled, true);
        assert.equal((await repository.get(ADA, ID))?.enabled, true);
    });

    test("always turns a workflow off, connected or not", async () => {
        const { enable } = await setUp();

        const result = await enable.execute(ADA, ID, false);

        assert.ok(result.ok);
        assert.equal(result.workflow.enabled, false);
    });

    test("reports another user's workflow as missing, without checking its services", async () => {
        const { enable } = await setUp();

        assert.deepEqual(await enable.execute("user-grace", ID, true), { ok: false, reason: "NOT_FOUND" });
        assert.deepEqual(await enable.execute("user-grace", ID, false), { ok: false, reason: "NOT_FOUND" });
    });
});
