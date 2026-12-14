import type { Branch, EventData, NodeOutput, NodeParams } from "../domain/types.ts";

export type NodeRequest = {
    readonly params: NodeParams;
    readonly event: EventData;
    /** The owner's credential for the service credentialOf() names, read from the CredentialStore. */
    readonly credential?: string;
};

export type NodeOutcome = {
    readonly output: NodeOutput;
    readonly branch?: Branch;
};

export interface NodeExecutor {
    execute(type: string, request: NodeRequest): Promise<NodeOutcome>;
    maskSecrets(type: string, params: NodeParams): NodeParams;
    /** The service whose credential the node type needs while it runs (its plugin's), if any. */
    credentialOf(type: string): string | undefined;
}
