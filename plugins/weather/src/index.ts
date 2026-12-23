// Weather plugin: weather.rain_tomorrow, the trigger "rain is likely tomorrow", and
// weather.get_forecast, a step that gives the forecast of a city to the next ones.
// Open-Meteo needs no account and no key, so neither has a credential. Its free API is for
// non-commercial use, under 10,000 calls a day, and asks to be credited (CC BY 4.0).

import { definePlugin, type EventData, type Outputs, type Params, type Plugin, type PluginContext, type Value } from "@area/plugin-sdk";

const GEOCODING = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST = "https://api.open-meteo.com/v1/forecast";
const TIMEOUT_MS = 10_000;
/** The hooks poll every minute: without a cache, each workflow would ask for the same forecast every time. */
const FORECAST_TTL_MS = 30 * 60_000;
const MAX_CACHED = 1_000;
const RAIN_CHANCE = 50;
const TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const DAYS = ["today", "tomorrow"] as const;
const PUBLISHED = ["city", "date", "summary_fr", "summary_en", "temp_min", "temp_max", "rain_chance"] as const;

type Place = {
    readonly label: string;
    readonly latitude: number;
    readonly longitude: number;
    readonly timezone: string;
};

type Day = {
    readonly date: string;
    readonly code: number;
    readonly min: number;
    readonly max: number;
    readonly rainChance: number;
    /** Millimetres of rain, without the snow. */
    readonly rain: number;
};

/** The caches live as long as the plugin: the server builds it once. */
export function createWeatherPlugin(): Plugin {
    const places = new Map<string, Place>();
    const forecasts = new Map<string, { readonly days: readonly Day[]; readonly expires: number }>();

    async function placeOf(ctx: PluginContext, key: string, params: Params): Promise<Place> {
        const city = params["city"]?.trim() ?? "";
        if (city === "") {
            throw new Error(`${key}: the city parameter is empty`);
        }
        const id = city.toLowerCase();
        const known = places.get(id);
        if (known !== undefined) {
            return known;
        }
        const place = await findPlace(ctx, key, city);
        remember(places, id, place);
        return place;
    }

    async function dayOf(ctx: PluginContext, key: string, place: Place, date: string): Promise<Day> {
        const id = `${place.latitude},${place.longitude}`;
        let known = forecasts.get(id);
        if (known === undefined || known.expires <= Date.now()) {
            known = { days: await fetchDays(ctx, key, place), expires: Date.now() + FORECAST_TTL_MS };
            remember(forecasts, id, known);
        }
        const day = known.days.find((candidate) => candidate.date === date);
        if (day === undefined) {
            throw new Error(`${key}: Open-Meteo gave no forecast for ${place.label} on ${date}`);
        }
        return day;
    }

    return definePlugin({
        service: "weather",
        nodeTypes: [
            {
                key: "weather.rain_tomorrow",
                kind: "trigger",
                params: ["city", "time"],
                publishes: [...PUBLISHED],
                description: {
                    fr: "À partir de l'heure choisie (heure de la ville), la pluie est probable pour le lendemain. Données : Open-Meteo.com",
                    en: "From the chosen time (the city's own), rain is likely the next day. Data: Open-Meteo.com",
                },
                async poll(ctx, params, since) {
                    const key = "weather.rain_tomorrow";
                    const time = timeOf(key, params);
                    const place = await placeOf(ctx, key, params);
                    const now = localTime(new Date(), place.timezone);
                    const today = now.slice(0, 10);
                    const due = `${today} ${time}`;
                    // Too early today, or the workflow was turned on after today's time.
                    if (now < due || due < localTime(since, place.timezone)) {
                        return [];
                    }
                    const day = await dayOf(ctx, key, place, nextDate(today));
                    // One event per day: the server runs each eventId once per workflow.
                    return day.rainChance >= RAIN_CHANCE && day.rain > 0
                        ? [{ eventId: day.date, data: valuesOf(place, day) }]
                        : [];
                },
                async execute(ctx) {
                    return { outputs: outputsOf(ctx.event) };
                },
            },
            {
                key: "weather.get_forecast",
                kind: "action",
                params: ["city", "day"],
                publishes: [...PUBLISHED],
                description: {
                    fr: "Donne la météo d'une ville aux étapes suivantes. Données : Open-Meteo.com",
                    en: "Gives the weather of a city to the next steps. Data: Open-Meteo.com",
                },
                async execute(ctx, params) {
                    const key = "weather.get_forecast";
                    const day = DAYS.find((candidate) => candidate === params["day"]);
                    if (day === undefined) {
                        throw new Error(`${key}: the day parameter must be one of ${DAYS.join(", ")}`);
                    }
                    const place = await placeOf(ctx, key, params);
                    const today = localTime(new Date(), place.timezone).slice(0, 10);
                    const date = day === "today" ? today : nextDate(today);
                    return { outputs: valuesOf(place, await dayOf(ctx, key, place, date)) };
                },
            },
        ],
    });
}

export const weatherPlugin = createWeatherPlugin();

/** Cities are typed by users: the cache starts again rather than growing without end. */
function remember<T>(cache: Map<string, T>, id: string, value: T): void {
    if (cache.size >= MAX_CACHED) {
        cache.clear();
    }
    cache.set(id, value);
}

async function findPlace(ctx: PluginContext, key: string, city: string): Promise<Place> {
    const query = new URLSearchParams({ name: city, count: "1", language: "en", format: "json" });
    const answer = await ask(ctx, key, `${GEOCODING}?${query}`);
    // Open-Meteo leaves "results" out when it finds nothing.
    const results: unknown = isObject(answer) ? (answer["results"] ?? []) : undefined;
    if (!Array.isArray(results)) {
        throw unexpected(key);
    }
    const found: unknown = results[0];
    if (found === undefined) {
        throw new Error(`${key}: no city is called "${city}"`);
    }
    if (
        !isObject(found) ||
        typeof found["name"] !== "string" ||
        typeof found["latitude"] !== "number" ||
        typeof found["longitude"] !== "number" ||
        typeof found["timezone"] !== "string"
    ) {
        throw unexpected(key);
    }
    const country = found["country"];
    return {
        // With the country, so that the user sees which Paris was found.
        label: typeof country === "string" ? `${found["name"]}, ${country}` : found["name"],
        latitude: found["latitude"],
        longitude: found["longitude"],
        timezone: found["timezone"],
    };
}

async function fetchDays(ctx: PluginContext, key: string, place: Place): Promise<Day[]> {
    const query = new URLSearchParams({
        latitude: String(place.latitude),
        longitude: String(place.longitude),
        daily: "weather_code,temperature_2m_min,temperature_2m_max,precipitation_probability_max,rain_sum,showers_sum",
        timezone: place.timezone,
        // One more than needed: a forecast kept past midnight still has the next day.
        forecast_days: "3",
    });
    const answer = await ask(ctx, key, `${FORECAST}?${query}`);
    const daily: unknown = isObject(answer) ? answer["daily"] : undefined;
    if (!isObject(daily) || !Array.isArray(daily["time"])) {
        throw unexpected(key);
    }
    const dates: unknown[] = daily["time"];
    return dates.map((date, index) => {
        if (typeof date !== "string") {
            throw unexpected(key);
        }
        const number = (name: string): number => {
            const list = daily[name];
            const value: unknown = Array.isArray(list) ? list[index] : undefined;
            if (typeof value !== "number") {
                throw unexpected(key);
            }
            return value;
        };
        return {
            date,
            code: number("weather_code"),
            min: number("temperature_2m_min"),
            max: number("temperature_2m_max"),
            rainChance: number("precipitation_probability_max"),
            rain: number("rain_sum") + number("showers_sum"),
        };
    });
}

async function ask(ctx: PluginContext, key: string, url: string): Promise<unknown> {
    let response: Response;
    try {
        response = await ctx.http(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch {
        throw new Error(`${key}: could not reach Open-Meteo`);
    }
    if (response.status === 429) {
        throw new Error(`${key}: too many requests to Open-Meteo, try again later`);
    }
    if (!response.ok) {
        throw new Error(`${key}: Open-Meteo answered ${response.status}`);
    }
    try {
        return await response.json();
    } catch {
        throw unexpected(key);
    }
}

function valuesOf(place: Place, day: Day): Outputs {
    const [fr, en] = summaryOf(day.code);
    return {
        city: place.label,
        date: day.date,
        summary_fr: fr,
        summary_en: en,
        temp_min: Math.round(day.min),
        temp_max: Math.round(day.max),
        rain_chance: day.rainChance,
    };
}

/** The WMO weather codes Open-Meteo uses, in words. */
function summaryOf(code: number): readonly [fr: string, en: string] {
    if (code === 0) return ["ciel dégagé", "clear sky"];
    if (code <= 2) return ["peu nuageux", "partly cloudy"];
    if (code === 3) return ["couvert", "overcast"];
    if (code === 45 || code === 48) return ["brouillard", "fog"];
    if (code >= 51 && code <= 57) return ["bruine", "drizzle"];
    if (code >= 61 && code <= 67) return ["pluie", "rain"];
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) return ["neige", "snow"];
    if (code >= 80 && code <= 82) return ["averses", "showers"];
    if (code >= 95) return ["orage", "thunderstorm"];
    return ["temps variable", "mixed weather"];
}

function outputsOf(event: EventData): Outputs {
    const outputs: Record<string, Value> = {};
    for (const key of PUBLISHED) {
        const value = event[key];
        if (value === undefined) {
            throw new Error(`weather.rain_tomorrow: the event has no ${key}`);
        }
        outputs[key] = value;
    }
    return outputs;
}

function timeOf(key: string, params: Params): string {
    const time = params["time"]?.trim() ?? "";
    if (!TIME.test(time)) {
        throw new Error(`${key}: the time parameter must be written HH:MM, such as 18:00`);
    }
    return time;
}

/** "2026-12-23 18:05" on the clocks of the timezone: texts in this form compare like dates. */
function localTime(date: Date, timezone: string): string {
    const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: timezone,
        hourCycle: "h23",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
    }).formatToParts(date);
    const part = (type: string) => parts.find((candidate) => candidate.type === type)?.value ?? "";
    return `${part("year")}-${part("month")}-${part("day")} ${part("hour")}:${part("minute")}`;
}

function nextDate(date: string): string {
    const next = new Date(`${date}T00:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    return next.toISOString().slice(0, 10);
}

function unexpected(key: string): Error {
    return new Error(`${key}: Open-Meteo answered in an unexpected form`);
}

function isObject(value: unknown): value is Readonly<Record<string, unknown>> {
    return typeof value === "object" && value !== null;
}
