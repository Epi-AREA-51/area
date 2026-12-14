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
}

export interface ExecutionContext extends PluginContext {
    readonly event: EventData;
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
    execute(ctx: ExecutionContext, params: Params): Promise<NodeResult>;
}

export interface PluginDefinition {
    readonly service: string;
    readonly nodeTypes: readonly NodeTypeDefinition[];
}

export interface Plugin extends PluginDefinition {
    readonly sdkVersion: string;
}
