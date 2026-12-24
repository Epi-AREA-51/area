import assert from "node:assert/strict";
import { describe, test } from "vitest";
import { plugins } from "../../plugins.ts";
import { InMemoryCredentialStore } from "../adapters/in-memory/in-memory-credential-store.ts";
import { InMemoryWorkflowRepository } from "../adapters/in-memory/in-memory-workflow-repository.ts";
import { NodeTypeRegistry } from "../adapters/registry/node-type-registry.ts";
import type { Node } from "../domain/types.ts";
import { Workflow } from "../domain/workflow.ts";
import { SaveWorkflow } from "./save-workflow.ts";

const ADA = "ada";
const ID = "00000000-0000-4000-8000-000000000001";
const CREATED_AT = new Date("2026-12-01T09:00:00.000Z");
const ENABLED_AT = new Date("2026-12-02T09:00:00.000Z");

const trigger = (repository = "area/app"): Node => ({ name: "trigger", type: "github.pr_opened", params: { repository } });
const discord = (name: string, content = "New PR"): Node => ({ name, type: "discord.send_message", params: { content } });
const gmail = (name: string): Node => ({
    name,
    type: "gmail.send_email",
    params: { to: "ada@example.com", subject: "New PR", body: "{{ trigger.title }}" },
});

async function setUp(options: { enabled?: boolean; connected?: readonly string[] } = {}) {
    const registry = new NodeTypeRegistry(plugins(), () => ({
        http: () => Promise.reject(new Error("editing never calls a service")),
        logger: { info() {}, warn() {}, error() {} },
    }));
    const credentials = new InMemoryCredentialStore(
        Object.fromEntries((options.connected ?? ["github", "discord"]).map((service) => [`${ADA}:${service}`, `${service}-credential`])),
    );
    const repository = new InMemoryWorkflowRepository();
    await repository.save(
        new Workflow({
            id: ID,
            ownerId: ADA,
            name: "PR to Discord",
            enabled: options.enabled ?? false,
            enabledAt: ENABLED_AT,
            nodes: [trigger(), discord("notify")],
            links: [{ from: "trigger", to: "notify" }],
            createdAt: CREATED_AT,
        }),
    );
    return { save: new SaveWorkflow(repository, registry, registry, credentials), repository };
}

describe("SaveWorkflow.replace", () => {
    test("replaces the name, nodes and links, and keeps the id, owner, state and creation date", async () => {
        const { save, repository } = await setUp();

        const result = await save.replace(ADA, ID, {
            name: "PR to Discord twice",
            nodes: [trigger(), discord("notify"), discord("again", "Still new")],
            links: [
                { from: "trigger", to: "notify" },
                { from: "notify", to: "again" },
            ],
        });

        assert.ok(result.ok);
        const stored = await repository.get(ADA, ID);
        assert.equal(stored?.name, "PR to Discord twice");
        assert.deepEqual(stored?.nodes.map((node) => node.name), ["trigger", "notify", "again"]);
        assert.equal(stored?.links.length, 2);
        assert.equal(stored?.enabled, false);
        assert.equal(stored?.createdAt.getTime(), CREATED_AT.getTime());
        assert.ok((stored?.updatedAt.getTime() ?? 0) > CREATED_AT.getTime());
    });

    test("never saves an edit that breaks a rule of creation, and returns its errors", async () => {
        const { save, repository } = await setUp();

        const result = await save.replace(ADA, ID, {
            name: "duplicate name",
            nodes: [trigger(), discord("notify"), discord("notify")],
            links: [{ from: "trigger", to: "notify" }],
        });

        assert.deepEqual(result, { ok: false, reason: "INVALID", errors: [{ code: "DUPLICATE_NODE_NAME", node: "notify" }] });
        assert.equal((await repository.get(ADA, ID))?.name, "PR to Discord");
    });

    test("reports another user's workflow as missing, and leaves it untouched", async () => {
        const { save, repository } = await setUp();

        const result = await save.replace("grace", ID, { name: "Taken", nodes: [trigger(), discord("notify")], links: [{ from: "trigger", to: "notify" }] });

        assert.deepEqual(result, { ok: false, reason: "NOT_FOUND" });
        assert.equal((await repository.get(ADA, ID))?.name, "PR to Discord");
    });

    test("keeps an enabled workflow on when its new steps use only connected services", async () => {
        const { save, repository } = await setUp({ enabled: true });

        const result = await save.replace(ADA, ID, {
            name: "Renamed",
            nodes: [trigger(), discord("notify", "Another message")],
            links: [{ from: "trigger", to: "notify" }],
        });

        assert.ok(result.ok);
        assert.equal((await repository.get(ADA, ID))?.enabled, true);
    });

    test("refuses an edit of an enabled workflow that adds a service not connected, and leaves it as it was", async () => {
        const { save, repository } = await setUp({ enabled: true });

        const result = await save.replace(ADA, ID, {
            name: "PR to Discord and Gmail",
            nodes: [trigger(), discord("notify"), gmail("mail")],
            links: [
                { from: "trigger", to: "notify" },
                { from: "notify", to: "mail" },
            ],
        });

        assert.deepEqual(result, {
            ok: false,
            reason: "INVALID",
            errors: [{ code: "SERVICE_NOT_CONNECTED", node: "mail", service: "gmail" }],
        });
        const stored = await repository.get(ADA, ID);
        assert.equal(stored?.name, "PR to Discord");
        assert.equal(stored?.enabled, true);
    });

    test("lets a disabled workflow use a service not connected yet", async () => {
        const { save } = await setUp({ enabled: false });

        const result = await save.replace(ADA, ID, {
            name: "PR to Gmail",
            nodes: [trigger(), gmail("mail")],
            links: [{ from: "trigger", to: "mail" }],
        });

        assert.ok(result.ok);
    });

    test("keeps the date an enabled workflow was turned on while its trigger is the same", async () => {
        const { save, repository } = await setUp({ enabled: true });

        await save.replace(ADA, ID, { name: "Renamed", nodes: [trigger(), discord("notify", "Other")], links: [{ from: "trigger", to: "notify" }] });

        assert.equal((await repository.get(ADA, ID))?.enabledAt?.getTime(), ENABLED_AT.getTime());
    });

    test("looks for events from the edit on when the trigger of an enabled workflow changes", async () => {
        const { save, repository } = await setUp({ enabled: true });
        const before = Date.now();

        await save.replace(ADA, ID, {
            name: "Other repository",
            nodes: [trigger("area/other"), discord("notify")],
            links: [{ from: "trigger", to: "notify" }],
        });

        assert.ok(((await repository.get(ADA, ID))?.enabledAt?.getTime() ?? 0) >= before);
    });
});
