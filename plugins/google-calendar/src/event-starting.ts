import { isObject, type NodeTypeDefinition, type PolledEvent } from "@area/plugin-sdk";
import { callEvents, unexpected } from "./calendar-api.ts";
import { isMinutes, minutesOf } from "./minutes.ts";

const NODE = { key: "google_calendar.event_starting", service: "Google Calendar" };
const MINUTE_MS = 60_000;
/** An event that started this recently still counts: a late poll must not miss it. */
const LATE_MS = 5 * MINUTE_MS;

type Upcoming = PolledEvent & { readonly start: number };

export const eventStarting: NodeTypeDefinition = {
    key: NODE.key,
    kind: "trigger",
    params: ["minutes"],
    credential: true,
    publishes: ["title", "date", "time", "location", "url"],
    description: {
        fr: "Un événement de l'agenda Google principal commence bientôt (sauf ceux qui durent toute la journée)",
        en: "An event of the main Google calendar is about to start (all-day events excluded)",
    },
    validate: (params) => (isMinutes(params["minutes"]) ? [] : ["minutes"]),
    async poll(ctx, params, since) {
        const notice = minutesOf(NODE, params, "minutes") * MINUTE_MS;
        const now = Date.now();
        const answer = await callEvents(NODE, ctx, {
            // Google compares timeMin with the end of the events, and timeMax with their start.
            timeMin: new Date(now - LATE_MS).toISOString(),
            timeMax: new Date(now + notice).toISOString(),
            singleEvents: "true",
            orderBy: "startTime",
            fields: "items(id,summary,location,htmlLink,start)",
        });
        // The reminder of an event is due `notice` before it: one due before the workflow was
        // turned on is not sent.
        const earliest = Math.max(now - LATE_MS, since.getTime() + notice);
        return itemsOf(answer)
            .map(toUpcoming)
            .filter((event) => event !== undefined)
            .filter(({ start }) => start >= earliest)
            .map(({ eventId, data }) => ({ eventId, data }));
    },
    async execute(ctx) {
        return { outputs: ctx.event };
    },
};

function itemsOf(answer: unknown): unknown[] {
    if (!isObject(answer)) {
        throw unexpected(NODE);
    }
    const items = answer["items"] ?? [];
    if (!Array.isArray(items)) {
        throw unexpected(NODE);
    }
    return items;
}

/** Undefined for an all-day event, which has a date but no time. */
function toUpcoming(item: unknown): Upcoming | undefined {
    if (!isObject(item) || typeof item["id"] !== "string" || !isObject(item["start"])) {
        throw unexpected(NODE);
    }
    const dateTime = item["start"]["dateTime"];
    if (dateTime === undefined) {
        return undefined;
    }
    const start = typeof dateTime === "string" ? Date.parse(dateTime) : Number.NaN;
    if (typeof dateTime !== "string" || Number.isNaN(start)) {
        throw unexpected(NODE);
    }
    return {
        // With the start: an event moved to another time is announced again.
        eventId: `${item["id"]}@${new Date(start).toISOString()}`,
        start,
        data: {
            title: textOf(item["summary"]) || "(No title)",
            // Google writes the start on the calendar's own clocks: 2026-12-24T18:00:00+01:00.
            date: dateTime.slice(0, 10),
            time: dateTime.slice(11, 16),
            location: textOf(item["location"]),
            url: textOf(item["htmlLink"]),
        },
    };
}

function textOf(value: unknown): string {
    return typeof value === "string" ? value : "";
}
