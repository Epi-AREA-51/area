// Outbound port: the keys each NodeType publishes (#24). Connectors declare them;
// the core reads them here, never by importing a connector (ENG-EXT).
// Whether NodeType is a table or code only is still open: either one is just an adapter.
import type { PublishedKeys } from "../domain/types.ts";

export interface NodeTypeCatalog {
  // One call for all the types of a workflow. A type missing from the result is unknown.
  publishedKeysOf(types: readonly string[]): Promise<PublishedKeys>;
}
