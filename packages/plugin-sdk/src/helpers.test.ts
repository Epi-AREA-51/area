import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { type HttpClient, type PluginContext, requestJson, requireCredential, requireParam } from "./index.ts";

const NODE = { key: "demo.send", service: "Demo" };
const URL_WITH_SECRET = "https://demo.test/secret-token";

function contextWith(http: HttpClient, credential?: string): PluginContext {
    const context = { http, logger: { info() {}, warn() {}, error() {} } };
    return credential === undefined ? context : { ...context, credential };
}

const answering = (body: string, status = 200) => contextWith(async () => new Response(body, { status }));

describe("requestJson", () => {
    test("sends the request with a timeout, and gives the JSON answer", async () => {
        const sent: (RequestInit | undefined)[] = [];
        const ctx = contextWith(async (_url, init) => {
            sent.push(init);
            return new Response('{"id":"1"}');
        });

        assert.deepEqual(await requestJson(NODE, ctx, URL_WITH_SECRET, { method: "POST" }), { id: "1" });
        assert.equal(sent[0]?.method, "POST");
        assert.ok(sent[0]?.signal instanceof AbortSignal);
    });

    test("says so when the answer is not JSON", async () => {
        for (const body of ["<html>Bad gateway</html>", ""]) {
            await assert.rejects(requestJson(NODE, answering(body), URL_WITH_SECRET), {
                message: "demo.send: Demo gave an answer that is not JSON",
            });
        }
    });

    test("gives the status of a refusal, or the plugin's own explanation", async () => {
        const explain = (response: Response) => (response.status === 401 ? "connect Demo again" : undefined);

        await assert.rejects(requestJson(NODE, answering("", 500), URL_WITH_SECRET, {}, explain), {
            message: "demo.send: Demo answered 500",
        });
        await assert.rejects(requestJson(NODE, answering("", 401), URL_WITH_SECRET, {}, explain), {
            message: "demo.send: connect Demo again",
        });
    });

    test("hides the cause when the service cannot be reached, or stops in the middle of its answer", async () => {
        const down = contextWith(() => Promise.reject(new TypeError(`fetch failed: ${URL_WITH_SECRET}`)));
        const cut = contextWith(async () => new Response(new ReadableStream({ start: (stream) => stream.error(new Error("cut")) })));

        for (const ctx of [down, cut]) {
            await assert.rejects(requestJson(NODE, ctx, URL_WITH_SECRET), (error: unknown) => {
                assert.ok(error instanceof Error);
                assert.equal(error.message, "demo.send: could not reach Demo");
                assert.equal(error.cause, undefined);
                return true;
            });
        }
    });
});

describe("requireCredential and requireParam", () => {
    const http: HttpClient = () => Promise.reject(new Error("no network in tests"));

    test("give the value", () => {
        assert.equal(requireCredential(NODE, contextWith(http, "token")), "token");
        assert.equal(requireParam(NODE, { to: "ada" }, "to"), "ada");
    });

    test("refuse a missing or empty value", () => {
        for (const ctx of [contextWith(http), contextWith(http, "")]) {
            assert.throws(() => requireCredential(NODE, ctx), { message: "demo.send: Demo is not connected" });
        }
        for (const params of [{}, { to: "" }]) {
            assert.throws(() => requireParam(NODE, params, "to"), { message: "demo.send: the to parameter is empty" });
        }
    });
});
