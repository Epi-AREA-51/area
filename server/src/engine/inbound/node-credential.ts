// The owner's credential for a node, read the same way to poll a trigger and to run a node.
import type { CredentialStore } from "../outbound/credential-store.ts";
import type { NodeExecutor } from "../outbound/node-executor.ts";

export type NodeCredential =
  /** No credential when the node type needs none. */
  | { readonly ok: true; readonly credential?: string }
  | { readonly ok: false; readonly error: string };

export async function readCredential(
  executor: NodeExecutor,
  credentials: CredentialStore,
  ownerId: string,
  type: string,
): Promise<NodeCredential> {
  const service = executor.credentialOf(type);
  if (service === undefined) {
    return { ok: true };
  }
  try {
    const credential = await credentials.credentialFor(ownerId, service);
    return credential === undefined
      ? { ok: false, error: `Connect ${service} on the Services page first` }
      : { ok: true, credential };
  } catch {
    return { ok: false, error: `The ${service} connection could not be read: connect ${service} again on the Services page` };
  }
}
