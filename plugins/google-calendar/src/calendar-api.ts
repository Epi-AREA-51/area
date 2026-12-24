// Calls to the events of the user's main calendar.

import { type NodeLabel, type PluginContext, requestJson, requireCredential } from "@area/plugin-sdk";

const EVENTS = "https://www.googleapis.com/calendar/v3/calendars/primary/events";

/** GET, or POST when there is a body. `fields` limits the answer to what the node reads. */
export async function callEvents(
    node: NodeLabel,
    ctx: PluginContext,
    query: Readonly<Record<string, string>> & { readonly fields: string },
    body?: unknown,
): Promise<unknown> {
    const authorization = `Bearer ${requireCredential(node, ctx)}`;
    const init: RequestInit =
        body === undefined
            ? { headers: { authorization } }
            : {
                  method: "POST",
                  headers: { authorization, "content-type": "application/json" },
                  body: JSON.stringify(body),
              };
    return requestJson(node, ctx, `${EVENTS}?${new URLSearchParams(query)}`, init, refusal);
}

export function unexpected(node: NodeLabel): Error {
    return new Error(`${node.key}: ${node.service} answered in an unexpected form`);
}

function refusal({ status }: Response): string | undefined {
    if (status === 401) {
        return "Google refused the token: connect Google Calendar again on the Services page";
    }
    // Google also answers 403, not only 429, when there are too many requests.
    if (status === 403) {
        return "Google Calendar answered 403: too many requests, or its API is not enabled in the server's Google project";
    }
    if (status === 429) {
        return "too many requests to Google Calendar, try again later";
    }
    return undefined;
}
