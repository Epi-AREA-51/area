import { SDK_VERSION } from "./version.ts";

const SERVICE = /^[a-z][a-z0-9_]*$/;
const KEY = /^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$/;
const NAME = /^[^.\s{}]+$/;
const KINDS: readonly unknown[] = ["trigger", "condition", "action"];

type Fields = Readonly<Record<string, unknown>>;

export function checkPlugin(candidate: unknown): string[] {
    if (!isObject(candidate)) {
        return ["A plugin must be the object returned by definePlugin()"];
    }
    const service = candidate.service;
    const label = typeof service === "string" && service !== "" ? `Plugin "${service}"` : "A plugin";
    const problems: string[] = [];
    const version = candidate.sdkVersion;
    if (typeof version !== "string") {
        problems.push(`${label} does not say which SDK version it was built with: build it with definePlugin()`);
    } else if (majorOf(version) !== majorOf(SDK_VERSION)) {
        problems.push(`${label} was built for SDK ${version}, but the server runs SDK ${SDK_VERSION}`);
    }
    if (typeof service !== "string" || !SERVICE.test(service)) {
        problems.push(`${label}: service must be lower case letters, digits or "_", starting with a letter`);
    }
    const nodeTypes = candidate.nodeTypes;
    if (!Array.isArray(nodeTypes) || nodeTypes.length === 0) {
        problems.push(`${label} declares no node type`);
        return problems;
    }
    const keys = new Set<string>();
    nodeTypes.forEach((nodeType: unknown, index: number) => {
        problems.push(...checkNodeType(nodeType, `${label}, node type ${index + 1}`, service, keys));
    });
    return problems;
}

export function checkPlugins(candidates: readonly unknown[]): string[] {
    const problems = candidates.flatMap((candidate) => checkPlugin(candidate));
    const services = new Set<string>();
    const keys = new Set<string>();
    for (const candidate of candidates) {
        if (!isObject(candidate) || typeof candidate.service !== "string") {
            continue;
        }
        if (services.has(candidate.service)) {
            problems.push(`Plugin "${candidate.service}" is registered twice`);
        }
        services.add(candidate.service);
        for (const key of keysOf(candidate)) {
            if (keys.has(key)) {
                problems.push(`Node type "${key}" is declared by two plugins`);
            }
            keys.add(key);
        }
    }
    return problems;
}

function checkNodeType(candidate: unknown, label: string, service: unknown, keys: Set<string>): string[] {
    if (!isObject(candidate)) {
        return [`${label} is not an object`];
    }
    const problems: string[] = [];
    const key = candidate.key;
    const named = typeof key === "string" && key !== "" ? `${label} ("${key}")` : label;
    if (typeof key !== "string" || !KEY.test(key)) {
        problems.push(`${named}: key must be written service.action, in lower case`);
    } else {
        if (typeof service === "string" && !key.startsWith(`${service}.`)) {
            problems.push(`${named}: key must start with the service, "${service}."`);
        }
        if (keys.has(key)) {
            problems.push(`${named}: key is declared twice`);
        }
        keys.add(key);
    }
    if (!KINDS.includes(candidate.kind)) {
        problems.push(`${named}: kind must be "trigger", "condition" or "action"`);
    }
    const params = names(candidate.params);
    if (params === undefined) {
        problems.push(`${named}: params must be a list of distinct parameter names`);
    }
    if (names(candidate.publishes) === undefined) {
        problems.push(`${named}: publishes must be a list of distinct key names, without dots, spaces or braces`);
    }
    if (candidate.secretParams !== undefined) {
        const secrets = names(candidate.secretParams);
        if (secrets === undefined) {
            problems.push(`${named}: secretParams must be a list of parameter names`);
        } else if (params !== undefined) {
            for (const secret of secrets.filter((name) => !params.includes(name))) {
                problems.push(`${named}: secret parameter "${secret}" is not in params`);
            }
        }
    }
    if (!hasDescription(candidate.description)) {
        problems.push(`${named}: description must give a text in "fr" and in "en"`);
    }
    if (typeof candidate.execute !== "function") {
        problems.push(`${named}: execute must be a function`);
    }
    if (candidate.validate !== undefined && typeof candidate.validate !== "function") {
        problems.push(`${named}: validate must be a function`);
    }
    if (candidate.kind === "trigger" && typeof candidate.poll !== "function") {
        problems.push(`${named}: a trigger must have a poll function, which finds its new events`);
    }
    if (candidate.kind !== "trigger" && candidate.poll !== undefined) {
        problems.push(`${named}: only a trigger has a poll function`);
    }
    if (candidate.credential !== undefined && typeof candidate.credential !== "boolean") {
        problems.push(`${named}: credential must be true or false`);
    }
    return problems;
}

function keysOf(plugin: Fields): string[] {
    const nodeTypes: unknown = plugin.nodeTypes;
    if (!Array.isArray(nodeTypes)) {
        return [];
    }
    const list: unknown[] = nodeTypes;
    return [...new Set(list.flatMap((nodeType) => (isObject(nodeType) && typeof nodeType.key === "string" ? [nodeType.key] : [])))];
}

function hasDescription(value: unknown): boolean {
    return (
        isObject(value) &&
        typeof value.fr === "string" &&
        value.fr.trim() !== "" &&
        typeof value.en === "string" &&
        value.en.trim() !== ""
    );
}

function names(value: unknown): string[] | undefined {
    if (!Array.isArray(value)) {
        return undefined;
    }
    const list: unknown[] = value;
    const valid = list.filter((item): item is string => typeof item === "string" && NAME.test(item));
    return valid.length === list.length && new Set(valid).size === valid.length ? valid : undefined;
}

function isObject(value: unknown): value is Fields {
    return typeof value === "object" && value !== null;
}

function majorOf(version: string): string {
    return version.split(".")[0] ?? "";
}
