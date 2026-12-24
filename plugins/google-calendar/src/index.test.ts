// The Google Calendar plugin. A fake HTTP client stands for Google: the tests never call it.

import { afterEach, beforeEach, describe, test, vi } from "vitest";
import assert from "node:assert/strict";
import { inspect } from "node:util";
import { checkPlugin, type ExecutionContext, type HttpClient, type Params } from "@area/plugin-sdk";
import { googleCalendarPlugin } from "./index.ts";

const TOKEN = "ya29.secret-access-token";
const EVENTS_PATH = "/calendar/v3/calendars/primary/events";
const LONG_AGO = new Date("2026-12-01T00:00:00Z");
const LINK = "https://www.google.com/calendar/event?eid=abc";
const NEW_EVENT = { title: "Review", date: "2026-12-31", start_time: "23:30", duration: "60" };

type Call = { readonly url: URL; readonly init: RequestInit | undefined };

/** Answers GET with `list`, and POST with `created`. */
function fakeGoogle({ list = {}, created = { id: "abc", htmlLink: LINK }, status = 200 }: { list?: unknown; created?: unknown; status?: number } = {}) {
    const calls: Call[] = [];
    const http: HttpClient = async (input, init) => {
        calls.push({ url: new URL(input), init });
        return Response.json(init?.method === "POST" ? created : list, { status });
    };
    return { http, calls };
}

function contextWith(http: HttpClient, credential = TOKEN): ExecutionContext {
    return { http, logger: { info() {}, warn() {}, error() {} }, event: {}, credential };
}

function nodeType(key: string) {
    const found = googleCalendarPlugin.nodeTypes.find((candidate) => candidate.key === key);
    assert.ok(found, `${key} is not declared`);
    return found;
}

function poll(http: HttpClient, minutes = "30", since = LONG_AGO) {
    const trigger = nodeType("google_calendar.event_starting");
    assert.ok(trigger.poll);
    return trigger.poll(contextWith(http), { minutes }, since);
}

function create(http: HttpClient, params: Params = {}) {
    return nodeType("google_calendar.create_event").execute(contextWith(http), { ...NEW_EVENT, ...params });
}

function item(dateTime: string, overrides: Record<string, unknown> = {}) {
    return { id: "stand_up", summary: "Stand-up", location: "Room 3", htmlLink: LINK, start: { dateTime }, ...overrides };
}

function sentBody(call: Call | undefined): unknown {
    const body = call?.init?.body;
    assert.ok(typeof body === "string", "the request has no JSON body");
    return JSON.parse(body);
}

beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    // 17:30 in Paris.
    vi.setSystemTime("2026-12-24T16:30:00Z");
});

afterEach(() => {
    vi.useRealTimers();
});

describe("Google Calendar plugin", () => {
    test("passes the checks the server runs at startup, and both nodes use the owner's connection", () => {
        assert.deepEqual(checkPlugin(googleCalendarPlugin), []);
        assert.ok(googleCalendarPlugin.nodeTypes.every((candidate) => candidate.credential === true));
    });

    test("explains what to do when Google refuses, and never shows the token", async () => {
        await assert.rejects(poll(fakeGoogle({ status: 401 }).http), /connect Google Calendar again/);
        await assert.rejects(poll(fakeGoogle({ status: 403 }).http), /too many requests, or its API is not enabled/);
        await assert.rejects(create(fakeGoogle({ status: 429 }).http), /too many requests/);
        const down: HttpClient = async (_input, init) => {
            throw new TypeError(`fetch failed ${JSON.stringify(init)}`);
        };
        await assert.rejects(create(down), (error: unknown) => {
            assert.match(inspect(error), /could not reach Google Calendar/);
            assert.doesNotMatch(inspect(error), /secret-access-token/);
            return true;
        });
    });

    test("fails without calling Google when the service is not connected", async () => {
        const { http, calls } = fakeGoogle();
        await assert.rejects(
            nodeType("google_calendar.create_event").execute(contextWith(http, ""), NEW_EVENT),
            /Google Calendar is not connected/,
        );
        assert.equal(calls.length, 0);
    });
});

describe("google_calendar.event_starting", () => {
    test("asks once for the events of the coming minutes, repeated ones included", async () => {
        const { http, calls } = fakeGoogle();

        assert.deepEqual(await poll(http), []);

        assert.equal(calls.length, 1);
        assert.equal(calls[0]?.url.pathname, EVENTS_PATH);
        const query = calls[0].url.searchParams;
        assert.equal(query.get("timeMin"), "2026-12-24T16:25:00.000Z");
        assert.equal(query.get("timeMax"), "2026-12-24T17:00:00.000Z");
        assert.equal(query.get("singleEvents"), "true");
        assert.equal(new Headers(calls[0].init?.headers).get("authorization"), `Bearer ${TOKEN}`);
    });

    test("publishes the event, with its date and time on the calendar's clocks", async () => {
        const data = { title: "Stand-up", date: "2026-12-24", time: "18:00", location: "Room 3", url: LINK };

        const events = await poll(fakeGoogle({ list: { items: [item("2026-12-24T18:00:00+01:00")] } }).http);

        assert.deepEqual(events, [{ eventId: "stand_up@2026-12-24T17:00:00.000Z", data }]);
        const trigger = nodeType("google_calendar.event_starting");
        assert.deepEqual(await trigger.execute({ ...contextWith(fakeGoogle().http), event: data }, {}), { outputs: data });
        assert.deepEqual(Object.keys(data), trigger.publishes);
    });

    test("announces an event again when it moves", async () => {
        const [before] = await poll(fakeGoogle({ list: { items: [item("2026-12-24T17:45:00+01:00")] } }).http);
        const [after] = await poll(fakeGoogle({ list: { items: [item("2026-12-24T17:50:00+01:00")] } }).http);
        assert.notEqual(before?.eventId, after?.eventId);
    });

    test("ignores all-day events, and those that started a while ago", async () => {
        const items = [
            item("", { id: "holiday", start: { date: "2026-12-24" } }),
            item("2026-12-24T17:00:00+01:00", { id: "under_way" }),
            item("2026-12-24T17:27:00+01:00", { id: "just_started" }),
        ];
        const events = await poll(fakeGoogle({ list: { items } }).http);
        assert.deepEqual(events.map(({ eventId }) => eventId.split("@")[0]), ["just_started"]);
    });

    test("ignores a reminder that was due before the workflow was turned on", async () => {
        const { http } = fakeGoogle({ list: { items: [item("2026-12-24T17:50:00+01:00")] } });
        // Due at 17:20 in Paris.
        assert.equal((await poll(http, "30", new Date("2026-12-24T16:20:00Z"))).length, 1);
        assert.equal((await poll(http, "30", new Date("2026-12-24T16:21:00Z"))).length, 0);
    });

    test("accepts an event without a title or a location", async () => {
        const bare = { id: "bare", start: { dateTime: "2026-12-24T18:00:00+01:00" } };
        const [event] = await poll(fakeGoogle({ list: { items: [bare] } }).http);
        assert.equal(event?.data["title"], "(No title)");
        assert.equal(event?.data["location"], "");
    });

    test("validates the minutes on save, and again when polling", async () => {
        const { validate } = nodeType("google_calendar.event_starting");
        for (const minutes of ["1", "30", "1440"]) {
            assert.deepEqual(validate?.({ minutes }), []);
        }
        for (const minutes of ["0", "1441", "-5", "1.5", "ten"]) {
            const { http, calls } = fakeGoogle();
            assert.deepEqual(validate?.({ minutes }), ["minutes"]);
            await assert.rejects(poll(http, minutes), /number of minutes from 1 to 1440/);
            assert.equal(calls.length, 0);
        }
    });

    test("fails clearly when Google answers something unexpected", async () => {
        for (const list of ["text", { items: "none" }, { items: [{}] }, { items: [item("soon")] }]) {
            await assert.rejects(poll(fakeGoogle({ list }).http), /unexpected form/);
        }
    });
});

describe("google_calendar.create_event", () => {
    const list = { timeZone: "Europe/Paris" };

    test("adds the event in the calendar's time zone, past midnight too, and publishes its link", async () => {
        const { http, calls } = fakeGoogle({ list });

        assert.deepEqual(await create(http), { outputs: { event_id: "abc", url: LINK } });

        assert.deepEqual(calls.map(({ init }) => init?.method ?? "GET"), ["GET", "POST"]);
        assert.equal(calls[1]?.url.pathname, EVENTS_PATH);
        assert.deepEqual(sentBody(calls[1]), {
            summary: "Review",
            start: { dateTime: "2026-12-31T23:30:00", timeZone: "Europe/Paris" },
            end: { dateTime: "2027-01-01T00:30:00", timeZone: "Europe/Paris" },
        });
    });

    test("counts today and tomorrow from the date of the calendar, not of the server", async () => {
        // Already the 25th in Tokyo.
        for (const [date, expected] of [["today", "2026-12-25"], ["tomorrow", "2026-12-26"]] as const) {
            const { http, calls } = fakeGoogle({ list: { timeZone: "Asia/Tokyo" } });
            await create(http, { date, start_time: "09:00" });
            assert.partialDeepStrictEqual(sentBody(calls[1]), { start: { dateTime: `${expected}T09:00:00` } });
        }
    });

    test("validates the formats on save, leaving out a parameter that holds a reference", () => {
        const { validate } = nodeType("google_calendar.create_event");
        assert.deepEqual(validate?.(NEW_EVENT), []);
        assert.deepEqual(validate?.({ title: "Review" }), []);
        assert.deepEqual(validate?.({ date: "2026-02-30", start_time: "9:00", duration: "0" }), ["date", "start_time", "duration"]);
    });

    test("checks the values again when it runs, before calling Google", async () => {
        for (const [name, value] of [["title", ""], ["date", "31/12/2026"], ["start_time", "24:00"], ["duration", "long"]] as const) {
            const { http, calls } = fakeGoogle({ list });
            await assert.rejects(create(http, { [name]: value }), new RegExp(name));
            assert.equal(calls.length, 0);
        }
    });

    test("fails clearly when Google answers something unexpected", async () => {
        await assert.rejects(create(fakeGoogle({ list: {} }).http), /unexpected form/);
        await assert.rejects(create(fakeGoogle({ list, created: {} }).http), /unexpected form/);
    });
});
