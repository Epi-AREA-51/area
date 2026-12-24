// The GitHub plugin: github.pr_opened. A fake HTTP client stands for GitHub: the tests never call it.

import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { checkPlugin, type ExecutionContext, type HttpClient, type PluginContext } from "@area/plugin-sdk";
import { githubPlugin } from "./index.ts";

const TOKEN = "gho_secret_token";
const SINCE = new Date("2026-12-10T12:00:00Z");

type Call = { readonly url: string; readonly init: RequestInit | undefined };

function pull(id: number, createdAt: string, overrides: Record<string, unknown> = {}) {
    return {
        id,
        number: id - 1000,
        title: `PR ${id}`,
        html_url: `https://github.com/area/app/pull/${id - 1000}`,
        created_at: createdAt,
        user: { login: "ada" },
        base: { ref: "main" },
        ...overrides,
    };
}

function fakeGitHub(status = 200, answer: unknown = [], headers: Record<string, string> = {}) {
    const calls: Call[] = [];
    const http: HttpClient = async (input, init) => {
        calls.push({ url: String(input instanceof URL ? input.href : input), init });
        return new Response(JSON.stringify(answer), {
            status,
            headers: { "content-type": "application/json", ...headers },
        });
    };
    return { http, calls };
}

/** null stands for an owner who has not connected GitHub. */
function contextWith(http: HttpClient, credential: string | null = TOKEN): PluginContext {
    const context = { http, logger: { info() {}, warn() {}, error() {} } };
    return credential === null ? context : { ...context, credential };
}

function prOpened() {
    const nodeType = githubPlugin.nodeTypes.find((candidate) => candidate.key === "github.pr_opened");
    assert.ok(nodeType?.poll, "github.pr_opened is not a trigger with poll");
    return { ...nodeType, poll: nodeType.poll };
}

function poll(http: HttpClient, repository = "area/app") {
    return prOpened().poll(contextWith(http), { repository }, SINCE);
}

async function failure(promise: Promise<unknown>): Promise<string> {
    try {
        await promise;
    } catch (error) {
        assert.ok(error instanceof Error);
        assert.ok(!error.message.includes(TOKEN), "an error message holds the token");
        return error.message;
    }
    assert.fail("expected a failure");
}

describe("GitHub plugin", () => {
    test("passes the checks the server runs at startup", () => {
        assert.deepEqual(checkPlugin(githubPlugin), []);
    });

    test("declares a trigger on a repository, with the owner's token, publishing the pull request", () => {
        const nodeType = prOpened();

        assert.equal(nodeType.kind, "trigger");
        assert.deepEqual(nodeType.params, ["repository"]);
        assert.equal(nodeType.credential, true);
        assert.equal(nodeType.secretParams, undefined);
        assert.deepEqual(nodeType.publishes, ["title", "url", "author", "base", "number"]);
    });

    test("asks GitHub for the repository's latest pull requests with the token", async () => {
        const { http, calls } = fakeGitHub();

        await poll(http);

        assert.equal(calls.length, 1);
        const url = new URL(calls[0]?.url ?? "");
        assert.equal(url.origin + url.pathname, "https://api.github.com/repos/area/app/pulls");
        assert.deepEqual(Object.fromEntries(url.searchParams), {
            state: "all",
            sort: "created",
            direction: "desc",
            per_page: "100",
        });
        const headers = new Headers(calls[0]?.init?.headers);
        assert.equal(headers.get("authorization"), `Bearer ${TOKEN}`);
        assert.equal(headers.get("accept"), "application/vnd.github+json");
        assert.ok(headers.get("user-agent"));
        assert.ok(calls[0]?.init?.signal, "the request has no timeout");
    });

    test("returns the pull requests opened since the date, keyed by their GitHub id", async () => {
        const { http } = fakeGitHub(200, [
            pull(1003, "2026-12-11T08:00:00Z", { title: "Fix login", base: { ref: "dev" } }),
            pull(1002, "2026-12-10T12:00:00Z"),
            pull(1001, "2026-12-09T23:59:59Z"),
        ]);

        assert.deepEqual(await poll(http), [
            {
                eventId: "1003",
                data: { title: "Fix login", url: "https://github.com/area/app/pull/3", author: "ada", base: "dev", number: 3 },
            },
            {
                eventId: "1002",
                data: { title: "PR 1002", url: "https://github.com/area/app/pull/2", author: "ada", base: "main", number: 2 },
            },
        ]);
    });

    test("still returns every pull request when one comes from a deleted account, with ghost as its author", async () => {
        const { http } = fakeGitHub(200, [
            pull(1003, "2026-12-11T09:00:00Z"),
            pull(1002, "2026-12-11T08:00:00Z", { user: null }),
            pull(1001, "2026-12-11T07:00:00Z"),
        ]);

        const events = await poll(http);

        assert.deepEqual(events.map((event) => event.eventId), ["1003", "1002", "1001"]);
        assert.deepEqual(events.map((event) => event.data["author"]), ["ada", "ghost", "ada"]);
    });

    test("still refuses a pull request whose author has an unexpected form", async () => {
        for (const user of [undefined, "ada", { login: 42 }]) {
            const { http } = fakeGitHub(200, [pull(1001, "2026-12-11T07:00:00Z", { user })]);
            assert.match(await failure(poll(http)), /unexpected form/);
        }
    });

    test("publishes the pull request of the event", async () => {
        const event = { title: "Fix login", url: "https://github.com/area/app/pull/3", author: "ada", base: "main", number: 3 };
        const ctx: ExecutionContext = { ...contextWith(fakeGitHub().http), event };

        assert.deepEqual(await prOpened().execute(ctx, { repository: "area/app" }), { outputs: event });
        await assert.rejects(prOpened().execute({ ...ctx, event: { title: "x" } }, {}), /the event has no url/);
    });

    test("refuses a repository that is not owner/name, without calling GitHub", async () => {
        for (const repository of ["", "area", "area/app/extra", "https://github.com/area/app", "area/..", "-area/app"]) {
            const { http, calls } = fakeGitHub();
            assert.match(await failure(poll(http, repository)), /repository parameter must be written owner\/name/);
            assert.equal(calls.length, 0);
        }
    });

    test("validates that the repository is written owner/name", () => {
        const { validate } = prOpened();

        for (const repository of ["area/app", " area/app "]) {
            assert.deepEqual(validate?.({ repository }), [], repository);
        }
        for (const repository of ["not a repo", "area", "area/..", "https://github.com/area/app"]) {
            assert.deepEqual(validate?.({ repository }), ["repository"], repository);
        }
    });

    test("fails without calling GitHub when the owner has not connected it", async () => {
        const { http, calls } = fakeGitHub();

        const notConnected = prOpened().poll(contextWith(http, null), { repository: "area/app" }, SINCE);

        assert.match(await failure(notConnected), /GitHub is not connected/);
        assert.equal(calls.length, 0);
    });

    test("explains GitHub's refusals, never with the token", async () => {
        assert.match(await failure(poll(fakeGitHub(401).http)), /refused the token: connect GitHub again/);
        assert.match(await failure(poll(fakeGitHub(404).http)), /area\/app does not exist, or your GitHub account cannot see it/);
        assert.match(await failure(poll(fakeGitHub(429).http)), /too many requests to GitHub/);
        assert.match(
            await failure(poll(fakeGitHub(403, {}, { "x-ratelimit-remaining": "0" }).http)),
            /too many requests to GitHub/,
        );
        assert.match(await failure(poll(fakeGitHub(500).http)), /GitHub answered 500/);
    });

    test("fails clearly when GitHub cannot be reached or answers something unexpected", async () => {
        const down: HttpClient = async () => {
            throw new TypeError("fetch failed");
        };
        assert.match(await failure(poll(down)), /could not reach GitHub/);
        assert.match(await failure(poll(fakeGitHub(200, { message: "?" }).http)), /without a list of pull requests/);
        assert.match(await failure(poll(fakeGitHub(200, [{ id: 1 }]).http)), /unexpected form/);
    });
});
