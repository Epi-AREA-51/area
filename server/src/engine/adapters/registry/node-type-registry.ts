import {
    checkPlugins,
    type NodeTypeDefinition,
    type Plugin,
    type PluginContext,
} from "@area/plugin-sdk";
import type { DeclaredParams, NodeKind, NodeKinds, NodeParams, PublishedKeys } from "../../domain/types.ts";
import type { TriggerOccurrence } from "../../domain/run.ts";
import type { NodeExecutor, NodeOutcome, NodeRequest, PollRequest } from "../../outbound/node-executor.ts";
import type { NodeTypeCatalog, NodeTypeInfo } from "../../outbound/node-type-catalog.ts";

export const MASKED = "***";

export class PluginCheckError extends Error {
    readonly problems: readonly string[];

    constructor(problems: readonly string[]) {
        super(`Plugins refused at startup:\n${problems.map((problem) => `- ${problem}`).join("\n")}`);
        this.name = "PluginCheckError";
        this.problems = problems;
    }
}

type Registered = {
    readonly service: string;
    readonly definition: NodeTypeDefinition;
    readonly context: PluginContext;
};

export class NodeTypeRegistry implements NodeTypeCatalog, NodeExecutor {
    private readonly types = new Map<string, Registered>();

    constructor(plugins: readonly Plugin[], contextFor: (service: string) => PluginContext) {
        const problems = checkPlugins(plugins);
        if (problems.length > 0) {
            throw new PluginCheckError(problems);
        }
        for (const plugin of plugins) {
            const context = contextFor(plugin.service);
            for (const definition of plugin.nodeTypes) {
                this.types.set(definition.key, { service: plugin.service, definition, context });
            }
        }
    }

    async publishedKeysOf(types: readonly string[]): Promise<PublishedKeys> {
        return new Map(this.known(types).map(({ definition }) => [definition.key, definition.publishes]));
    }

    async kindsOf(types: readonly string[]): Promise<NodeKinds> {
        return new Map<string, NodeKind>(this.known(types).map(({ definition }) => [definition.key, definition.kind]));
    }

    async paramsOf(types: readonly string[]): Promise<DeclaredParams> {
        return new Map(this.known(types).map(({ definition }) => [definition.key, definition.params]));
    }

    async invalidParamsOf(type: string, params: NodeParams): Promise<readonly string[]> {
        const invalid = this.types.get(type)?.definition.validate?.(params) ?? [];
        return invalid.filter((name) => Object.hasOwn(params, name));
    }

    async describeAll(): Promise<readonly NodeTypeInfo[]> {
        return [...this.types.values()]
            .map(({ service, definition }) => {
                const secrets = definition.secretParams ?? [];
                return {
                    key: definition.key,
                    service,
                    kind: definition.kind,
                    params: definition.params.map((name) => ({ name, secret: secrets.includes(name) })),
                    publishes: [...definition.publishes],
                    credential: definition.credential === true,
                    description: { fr: definition.description.fr, en: definition.description.en },
                };
            })
            .toSorted((a, b) => (a.key < b.key ? -1 : 1));
    }

    async execute(key: string, request: NodeRequest): Promise<NodeOutcome> {
        const registered = this.types.get(key);
        if (registered === undefined) {
            throw new Error(`Unknown node type ${key}`);
        }
        const context = request.credential === undefined
            ? { ...registered.context, event: request.event }
            : { ...registered.context, event: request.event, credential: request.credential };
        const result = await registered.definition.execute(context, request.params);
        return result.branch === undefined
            ? { output: result.outputs }
            : { output: result.outputs, branch: result.branch };
    }

    async poll(key: string, request: PollRequest): Promise<readonly TriggerOccurrence[]> {
        const registered = this.types.get(key);
        if (registered?.definition.poll === undefined) {
            throw new Error(`${key} is not a trigger the server can poll`);
        }
        const context = request.credential === undefined
            ? registered.context
            : { ...registered.context, credential: request.credential };
        const events = await registered.definition.poll(context, request.params, request.since);
        return events.map((event) => ({ eventId: event.eventId, data: event.data }));
    }

    maskSecrets(key: string, params: NodeParams): NodeParams {
        const secrets = this.types.get(key)?.definition.secretParams ?? [];
        return Object.fromEntries(
            Object.entries(params).map(([name, value]) => [name, secrets.includes(name) && value !== "" ? MASKED : value]),
        );
    }

    credentialOf(key: string): string | undefined {
        const registered = this.types.get(key);
        return registered?.definition.credential === true ? registered.service : undefined;
    }

    private known(keys: readonly string[]): Registered[] {
        return keys.flatMap((key) => {
            const registered = this.types.get(key);
            return registered === undefined ? [] : [registered];
        });
    }
}
