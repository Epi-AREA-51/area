import type { TriggerOccurrence } from "../domain/run.ts";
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

export type PollRequest = {
    readonly params: NodeParams;
    readonly credential?: string;
    /** Occurrences before this date are not wanted: when the workflow was turned on. */
    readonly since: Date;
};

export interface NodeExecutor {
    /** Asks a trigger for its occurrences since a date; some may have been seen already. */
    poll(type: string, request: PollRequest): Promise<readonly TriggerOccurrence[]>;
    execute(type: string, request: NodeRequest): Promise<NodeOutcome>;
    maskSecrets(type: string, params: NodeParams): NodeParams;
    /** The service whose credential the node type needs while it runs (its plugin's), if any. */
    credentialOf(type: string): string | undefined;
}
