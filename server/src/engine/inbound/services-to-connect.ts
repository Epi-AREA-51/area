import type { ValidationError } from "../domain/errors.ts";
import type { Node } from "../domain/types.ts";
import type { CredentialStore } from "../outbound/credential-store.ts";
import type { NodeExecutor } from "../outbound/node-executor.ts";

export async function servicesToConnect(
    nodes: readonly Node[],
    ownerId: string,
    executor: NodeExecutor,
    credentials: CredentialStore,
): Promise<ValidationError[]> {
    const firstNodeOf = new Map<string, string>();
    for (const node of nodes) {
        const service = executor.credentialOf(node.type);
        if (service !== undefined && !firstNodeOf.has(service)) {
            firstNodeOf.set(service, node.name);
        }
    }
    const missing = await Promise.all(
        [...firstNodeOf].map(async ([service, node]) => ((await isConnected(credentials, ownerId, service)) ? [] : [{ service, node }])),
    );
    return missing.flat().map(({ service, node }) => ({ code: "SERVICE_NOT_CONNECTED", node, service }));
}

async function isConnected(credentials: CredentialStore, ownerId: string, service: string): Promise<boolean> {
    try {
        return (await credentials.credentialFor(ownerId, service)) !== undefined;
    } catch {
        return false;
    }
}
