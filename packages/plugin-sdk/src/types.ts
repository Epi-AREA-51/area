export type NodeKind = "trigger" | "condition" | "action";

export type Branch = "true" | "false";

export type Value = string | number | boolean;

export type Params = Readonly<Record<string, string>>;

export type Outputs = Readonly<Record<string, Value>>;

export type EventData = Readonly<Record<string, Value>>;

export interface Description {
    readonly fr: string;
    readonly en: string;
}

export type HttpClient = (input: string | URL, init?: RequestInit) => Promise<Response>;

export interface Logger {
    info(message: string): void;
    warn(message: string): void;
    error(message: string): void;
}

export interface PluginContext {
    readonly http: HttpClient;
    readonly logger: Logger;
    /** The user's credential for the plugin's service, when the node type sets credential: true. */
    readonly credential?: string;
}

export interface ExecutionContext extends PluginContext {
    readonly event: EventData;
}

/** One occurrence a trigger found: eventId is the service's own id (e.g. the pull request id). */
export interface PolledEvent {
    readonly eventId: string;
    readonly data: EventData;
}

export interface NodeResult {
    readonly outputs: Outputs;
    readonly branch?: Branch;
}

export interface NodeTypeDefinition {
    readonly key: string;
    readonly kind: NodeKind;
    readonly params: readonly string[];
    readonly secretParams?: readonly string[];
    readonly publishes: readonly string[];
    readonly description: Description;
    /** True when the node needs the user's credential for the plugin's service (ctx.credential). */
    readonly credential?: boolean;
    /** Names of the parameters whose value is invalid. A value holding a {{ reference }} is left out. */
    validate?(params: Params): readonly string[];
    /** Triggers only: the events that happened after since. */
    poll?(ctx: PluginContext, params: Params, since: Date): Promise<readonly PolledEvent[]>;
    execute(ctx: ExecutionContext, params: Params): Promise<NodeResult>;
}

export interface PluginDefinition {
    readonly service: string;
    readonly nodeTypes: readonly NodeTypeDefinition[];
}

export interface Plugin extends PluginDefinition {
    readonly sdkVersion: string;
}
