import { isObject, type ExecutionContext, type NodeTypeDefinition, type Params, requireParam } from "@area/plugin-sdk";
import { callEvents, unexpected } from "./calendar-api.ts";
import { isMinutes, minutesOf } from "./minutes.ts";

const NODE = { key: "google_calendar.create_event", service: "Google Calendar" };
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
/** Days from today, on the calendar's clocks. */
const RELATIVE_DAYS: ReadonlyMap<string, number> = new Map([
    ["today", 0],
    ["tomorrow", 1],
]);

/** The parameters that have a format, each with its check. */
const FORMATS = {
    date: isDate,
    start_time: (value = "") => TIME.test(value.trim()),
    duration: isMinutes,
} as const;

export const createEvent: NodeTypeDefinition = {
    key: NODE.key,
    kind: "action",
    params: ["title", "date", "start_time", "duration"],
    credential: true,
    publishes: ["event_id", "url"],
    description: {
        fr: "Ajoute un événement à l'agenda Google principal de l'utilisateur, à l'heure de cet agenda",
        en: "Adds an event to the user's main Google calendar, on the clocks of that calendar",
    },
    validate: (params) =>
        Object.entries(FORMATS)
            .filter(([name, isValid]) => params[name] !== undefined && !isValid(params[name]))
            .map(([name]) => name),
    async execute(ctx, params) {
        const title = requireParam(NODE, params, "title");
        const date = dateOf(params);
        const time = timeOf(params);
        const duration = minutesOf(NODE, params, "duration");

        const timeZone = await timeZoneOf(ctx);
        const days = RELATIVE_DAYS.get(date);
        const start = `${days === undefined ? date : dateIn(timeZone, days)}T${time}:00`;
        const created = await callEvents(NODE, ctx, { fields: "id,htmlLink" }, {
            summary: title,
            start: { dateTime: start, timeZone },
            end: { dateTime: addMinutes(start, duration), timeZone },
        });
        if (!isObject(created) || typeof created["id"] !== "string" || typeof created["htmlLink"] !== "string") {
            throw unexpected(NODE);
        }
        return { outputs: { event_id: created["id"], url: created["htmlLink"] } };
    },
};

function dateOf(params: Params): string {
    const date = requireParam(NODE, params, "date").trim();
    if (!FORMATS.date(date)) {
        throw new Error(`${NODE.key}: the date parameter must be today, tomorrow or a date such as 2026-12-31`);
    }
    return date;
}

function timeOf(params: Params): string {
    const time = requireParam(NODE, params, "start_time").trim();
    if (!FORMATS.start_time(time)) {
        throw new Error(`${NODE.key}: the start_time parameter must be written HH:MM, such as 18:00`);
    }
    return time;
}

/** Every list of events gives the calendar's time zone, so no wider scope is needed to read it. */
async function timeZoneOf(ctx: ExecutionContext): Promise<string> {
    const answer = await callEvents(NODE, ctx, { maxResults: "1", fields: "timeZone" });
    if (!isObject(answer) || typeof answer["timeZone"] !== "string") {
        throw unexpected(NODE);
    }
    return answer["timeZone"];
}

function isDate(value = ""): boolean {
    const date = value.trim();
    if (RELATIVE_DAYS.has(date)) {
        return true;
    }
    // The round trip refuses a day that does not exist, such as 2026-02-30.
    const parsed = new Date(`${date}T00:00:00Z`);
    return DATE.test(date) && !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(date);
}

/** The date in the time zone, `days` after today: the Swedish format is YYYY-MM-DD. */
function dateIn(timeZone: string, days: number): string {
    const today = new Intl.DateTimeFormat("sv-SE", { timeZone }).format(new Date());
    return addMinutes(`${today}T00:00:00`, days * 24 * 60).slice(0, 10);
}

/** On the clock's face: "2026-12-31T23:30:00" plus 60 is "2027-01-01T00:30:00". */
function addMinutes(local: string, minutes: number): string {
    return new Date(Date.parse(`${local}Z`) + minutes * 60_000).toISOString().slice(0, 19);
}
