import type { DeclaredParams, NodeKinds, PublishedKeys } from "../domain/types.ts";

export interface NodeTypeCatalog {
  publishedKeysOf(types: readonly string[]): Promise<PublishedKeys>;
  kindsOf(types: readonly string[]): Promise<NodeKinds>;
  paramsOf(types: readonly string[]): Promise<DeclaredParams>;
}
