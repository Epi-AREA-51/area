// The weather plugin. A fake HTTP client stands for Open-Meteo: the tests never call it.

import { afterEach, beforeEach, describe, test, vi } from "vitest";
import assert from "node:assert/strict";
import { checkPlugin, type HttpClient, type PluginContext } from "@area/plugin-sdk";
import { createWeatherPlugin, weatherPlugin } from "./index.ts";

const PARIS = { name: "Paris", latitude: 48.85, longitude: 2.35, timezone: "Europe/Paris", country: "France" };
const SINCE = new Date("2026-12-20T10:00:00Z");
const RAINY = {
    city: "Paris, France",
    date: "2026-12-24",
    summary_fr: "pluie",
    summary_en: "rain",
    temp_min: 4,
    temp_max: 9,
    rain_chance: 80,
};

/** Three days from 2026-12-23: a clear one, a rainy one, then a clear one. */
function daily(overrides: Record<string, unknown> = {}) {
    return {
        time: ["2026-12-23", "2026-12-24", "2026-12-25"],
        weather_code: [0, 61, 0],
        temperature_2m_min: [1.2, 4.4, 2],
        temperature_2m_max: [7, 8.6, 6],
        precipitation_probability_max: [0, 80, 0],
        rain_sum: [0, 3.1, 0],
        showers_sum: [0, 0, 0],
        ...overrides,
    };
}

function fakeOpenMeteo({ place = {}, days = daily() }: { place?: Record<string, unknown> | null; days?: unknown } = {}) {
    const calls: URL[] = [];
    const signals: unknown[] = [];
    const http: HttpClient = async (input, init) => {
        const url = new URL(input);
        calls.push(url);
        signals.push(init?.signal);
        const search = url.hostname.startsWith("geocoding");
        return Response.json(search ? (place === null ? {} : { results: [{ ...PARIS, ...place }] }) : { daily: days });
    };
    const forecasts = () => calls.filter((url) => url.pathname === "/v1/forecast");
    return { http, calls, signals, forecasts };
}

function contextWith(http: HttpClient): PluginContext {
    return { http, logger: { info() {}, warn() {}, error() {} } };
}

function nodeTypes() {
    const plugin = createWeatherPlugin();
    const trigger = plugin.nodeTypes.find((candidate) => candidate.key === "weather.rain_tomorrow");
    const action = plugin.nodeTypes.find((candidate) => candidate.key === "weather.get_forecast");
    assert.ok(trigger?.poll && action);
    const { poll } = trigger;
    return {
        trigger,
        poll: (http: HttpClient, params = {}, since = SINCE) =>
            poll(contextWith(http), { city: "Paris", time: "18:00", ...params }, since),
        forecast: (http: HttpClient, params = {}) =>
            action.execute({ ...contextWith(http), event: {} }, { city: "Paris", day: "tomorrow", ...params }),
    };
}

beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    // 18:30 in Paris.
    vi.setSystemTime("2026-12-23T17:30:00Z");
});

afterEach(() => {
    vi.useRealTimers();
});

describe("Weather plugin", () => {
    test("passes the checks the server runs at startup, and needs no connection", () => {
        assert.deepEqual(checkPlugin(weatherPlugin), []);
        assert.ok(weatherPlugin.nodeTypes.every((nodeType) => nodeType.credential !== true));
    });

    test("searches the city, then asks for its forecast, each with a timeout", async () => {
        const { http, calls, signals } = fakeOpenMeteo();

        await nodeTypes().poll(http, { city: " Saint-Étienne " });

        assert.equal(calls.length, 2);
        assert.equal(calls[0]?.searchParams.get("name"), "Saint-Étienne");
        assert.equal(calls[1]?.searchParams.get("latitude"), "48.85");
        assert.equal(calls[1]?.searchParams.get("timezone"), "Europe/Paris");
        assert.ok(signals.every((signal) => signal instanceof AbortSignal));
    });
});

describe("weather.rain_tomorrow", () => {
    test("gives one event for the next day when rain is likely, and publishes it", async () => {
        const { trigger, poll } = nodeTypes();
        const { http } = fakeOpenMeteo();

        assert.deepEqual(await poll(http), [{ eventId: "2026-12-24", data: RAINY }]);
        assert.deepEqual(await trigger.execute({ ...contextWith(http), event: RAINY }, {}), { outputs: RAINY });
        await assert.rejects(trigger.execute({ ...contextWith(http), event: {} }, {}), /the event has no city/);
    });

    test("gives nothing when rain is unlikely, or when only snow is expected", async () => {
        const unlikely = daily({ precipitation_probability_max: [90, 49, 90] });
        assert.deepEqual(await nodeTypes().poll(fakeOpenMeteo({ days: unlikely }).http), []);
        const snow = daily({ weather_code: [0, 73, 0], rain_sum: [0, 0, 0] });
        assert.deepEqual(await nodeTypes().poll(fakeOpenMeteo({ days: snow }).http), []);
        const showers = daily({ rain_sum: [0, 0, 0], showers_sum: [0, 2, 0] });
        assert.equal((await nodeTypes().poll(fakeOpenMeteo({ days: showers }).http)).length, 1);
    });

    test("waits for the chosen time in the city, without asking for the forecast", async () => {
        const { http, forecasts } = fakeOpenMeteo();
        const { poll } = nodeTypes();

        assert.deepEqual(await poll(http, { time: "18:31" }), []);
        assert.equal(forecasts().length, 0);
        assert.equal((await poll(http, { time: "18:30" })).length, 1);
    });

    test("uses the date of the city, not the server's", async () => {
        // Already 02:30 on the 24th in Tokyo.
        const { http } = fakeOpenMeteo({
            place: { name: "Tokyo", country: "Japan", timezone: "Asia/Tokyo" },
            days: daily({ precipitation_probability_max: [0, 0, 90], rain_sum: [0, 0, 5] }),
        });

        const events = await nodeTypes().poll(http, { city: "Tokyo", time: "02:00" });

        assert.deepEqual(events.map((event) => event.eventId), ["2026-12-25"]);
    });

    test("starts the next day when the workflow is turned on after the chosen time", async () => {
        const { http } = fakeOpenMeteo();
        const { poll } = nodeTypes();

        assert.deepEqual(await poll(http, {}, new Date("2026-12-23T17:10:00Z")), []);
        assert.equal((await poll(http, {}, new Date("2026-12-23T16:50:00Z"))).length, 1);
    });

    test("keeps the city, and the forecast for 30 minutes", async () => {
        const { http, calls, forecasts } = fakeOpenMeteo();
        const { poll } = nodeTypes();

        await poll(http);
        vi.setSystemTime("2026-12-23T17:59:00Z");
        await poll(http);
        assert.equal(calls.length, 2);
        vi.setSystemTime("2026-12-23T18:00:00Z");
        await poll(http);
        assert.equal(calls.length, 3);
        assert.equal(forecasts().length, 2);
    });

    test("refuses a time that is not HH:MM, without calling Open-Meteo", async () => {
        for (const time of ["", "6pm", "24:00", "18:60", "8:00"]) {
            const { http, calls } = fakeOpenMeteo();
            await assert.rejects(nodeTypes().poll(http, { time }), /time parameter must be written HH:MM/);
            assert.equal(calls.length, 0);
        }
    });
});

describe("weather.get_forecast", () => {
    test("publishes the forecast of the chosen day", async () => {
        const { http } = fakeOpenMeteo();
        const { forecast } = nodeTypes();

        assert.deepEqual(await forecast(http), { outputs: RAINY });
        assert.deepEqual(await forecast(http, { day: "today" }), {
            outputs: {
                city: "Paris, France",
                date: "2026-12-23",
                summary_fr: "ciel dégagé",
                summary_en: "clear sky",
                temp_min: 1,
                temp_max: 7,
                rain_chance: 0,
            },
        });
        await assert.rejects(forecast(http, { day: "monday" }), /day parameter must be one of today, tomorrow/);
    });

    test("explains an empty or unknown city", async () => {
        const { http, calls } = fakeOpenMeteo({ place: null });
        await assert.rejects(nodeTypes().forecast(http, { city: " " }), /city parameter is empty/);
        assert.equal(calls.length, 0);
        await assert.rejects(nodeTypes().forecast(http, { city: "Zzz" }), /no city is called "Zzz"/);
    });

    test("fails clearly when Open-Meteo refuses, is down or answers something unexpected", async () => {
        const answering = (response: () => Response) => async () => response();
        const { forecast } = nodeTypes();

        await assert.rejects(
            forecast(async () => {
                throw new TypeError("fetch failed");
            }),
            /could not reach Open-Meteo/,
        );
        await assert.rejects(forecast(answering(() => new Response("", { status: 429 }))), /too many requests/);
        await assert.rejects(forecast(answering(() => new Response("", { status: 500 }))), /answered 500/);
        await assert.rejects(forecast(answering(() => new Response("<html>"))), /unexpected form/);
        await assert.rejects(forecast(fakeOpenMeteo({ days: daily({ rain_sum: [null, null, null] }) }).http), /unexpected form/);
        await assert.rejects(forecast(fakeOpenMeteo({ days: daily({ time: ["2020-01-01"] }) }).http), /no forecast for Paris/);
    });
});
