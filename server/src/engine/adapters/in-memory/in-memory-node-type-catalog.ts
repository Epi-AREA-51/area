// In-memory adapter of the NodeTypeCatalog port, for tests.
// Filled from a plain object: { "github.pr_opened": ["title", "url"], ... }.
import type { PublishedKeys } from "../../domain/types.ts";
import type { NodeTypeCatalog } from "../../outbound/node-type-catalog.ts";

export class InMemoryNodeTypeCatalog implements NodeTypeCatalog {
  private readonly declared: PublishedKeys;

  constructor(declared: Readonly<Record<string, readonly string[]>>) {
    this.declared = new Map(Object.entries(declared));
  }

  async publishedKeysOf(types: readonly string[]): Promise<PublishedKeys> {
    const found = new Map<string, readonly string[]>();
    for (const type of types) {
      const keys = this.declared.get(type);
      if (keys !== undefined) {
        found.set(type, keys);
      }
    }
    return found;
  }
}
