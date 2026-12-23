import type { DeclaredParams, NodeKind, NodeKinds, NodeParams, PublishedKeys } from "../domain/types.ts";

/** One node type as the clients discover it: what the builder needs to offer it and fill it in. */
export type NodeTypeInfo = {
  readonly key: string;
  readonly service: string;
  readonly kind: NodeKind;
  readonly params: readonly { readonly name: string; readonly secret: boolean }[];
  readonly publishes: readonly string[];
  /** True when the node uses the owner's connection to its service (Services page). */
  readonly credential: boolean;
  readonly description: { readonly fr: string; readonly en: string };
};

export interface NodeTypeCatalog {
  publishedKeysOf(types: readonly string[]): Promise<PublishedKeys>;
  kindsOf(types: readonly string[]): Promise<NodeKinds>;
  paramsOf(types: readonly string[]): Promise<DeclaredParams>;
  /** Among these parameters, the names of those whose value the type refuses. */
  invalidParamsOf(type: string, params: NodeParams): Promise<readonly string[]>;
  /** Every node type the server knows, sorted by key. */
  describeAll(): Promise<readonly NodeTypeInfo[]>;
}
