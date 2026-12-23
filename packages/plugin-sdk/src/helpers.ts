// What most node types do: read the credential and the parameters, and call their service.
// Errors never carry the cause, which may hold the URL or the credential.
import type { Params, PluginContext } from "./types.ts";

const TIMEOUT_MS = 10_000;

/** Names the node type and its service in the errors shown to the user. */
export interface NodeLabel {
    /** Such as "discord.send_message". */
    readonly key: string;
    /** Such as "Discord". */
    readonly service: string;
}

export function requireCredential(node: NodeLabel, ctx: PluginContext): string {
    if (ctx.credential === undefined || ctx.credential === "") {
        throw new Error(`${node.key}: ${node.service} is not connected`);
    }
    return ctx.credential;
}

export function requireParam(node: NodeLabel, params: Params, name: string): string {
    const value = params[name];
    if (value === undefined || value === "") {
        throw new Error(`${node.key}: the ${name} parameter is empty`);
    }
    return value;
}

/**
 * Calls the service, with a timeout, and gives its JSON answer. `refusal` may explain a status that
 * is not 2xx; otherwise the error gives the status.
 */
export async function requestJson(
    node: NodeLabel,
    ctx: PluginContext,
    url: string,
    init: RequestInit = {},
    refusal: (response: Response) => string | undefined = () => undefined,
): Promise<unknown> {
    const signal = AbortSignal.timeout(TIMEOUT_MS);
    let response: Response;
    let body: string;
    try {
        response = await ctx.http(url, { ...init, signal });
        body = response.ok ? await response.text() : "";
    } catch {
        throw new Error(`${node.key}: could not reach ${node.service}`);
    }
    if (!response.ok) {
        throw new Error(`${node.key}: ${refusal(response) ?? `${node.service} answered ${response.status}`}`);
    }
    try {
        return JSON.parse(body);
    } catch {
        throw new Error(`${node.key}: ${node.service} gave an answer that is not JSON`);
    }
}

export function isObject(value: unknown): value is Readonly<Record<string, unknown>> {
    return typeof value === "object" && value !== null;
}
