import type { Branch, EventData, NodeOutput, NodeParams } from "../domain/types.ts";

export type NodeRequest = {
    readonly params: NodeParams;
    readonly event: EventData;
};

export type NodeOutcome = {
    readonly output: NodeOutput;
    readonly branch?: Branch;
};

export interface NodeExecutor {
    execute(type: string, request: NodeRequest): Promise<NodeOutcome>;
    maskSecrets(type: string, params: NodeParams): NodeParams;
}
