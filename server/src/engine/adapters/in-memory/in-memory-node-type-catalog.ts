// In-memory adapter of the NodeTypeCatalog port, for tests.
import type { DeclaredParams, NodeKind, NodeKinds, PublishedKeys } from "../../domain/types.ts";
import type { NodeTypeCatalog, NodeTypeInfo } from "../../outbound/node-type-catalog.ts";

export class InMemoryNodeTypeCatalog implements NodeTypeCatalog {
  private readonly declared: PublishedKeys;
  private readonly kinds: NodeKinds;
  private readonly params: DeclaredParams;

  constructor(
    declared: Readonly<Record<string, readonly string[]>>,
    kinds: Readonly<Record<string, NodeKind>> = {},
    params: Readonly<Record<string, readonly string[]>> = {},
  ) {
    this.declared = new Map(Object.entries(declared));
    this.kinds = new Map(Object.entries(kinds));
    this.params = new Map(Object.entries(params));
  }

  async publishedKeysOf(types: readonly string[]): Promise<PublishedKeys> {
    return pick(this.declared, types);
  }

  async kindsOf(types: readonly string[]): Promise<NodeKinds> {
    return pick(this.kinds, types);
  }

  async paramsOf(types: readonly string[]): Promise<DeclaredParams> {
    return pick(this.params, types);
  }

  async invalidParamsOf(): Promise<readonly string[]> {
    return [];
  }

  async describeAll(): Promise<readonly NodeTypeInfo[]> {
    return [...this.declared.keys()].toSorted().map((key) => ({
      key,
      service: key.split(".")[0] ?? key,
      kind: this.kinds.get(key) ?? "action",
      params: (this.params.get(key) ?? []).map((name) => ({ name, secret: false })),
      publishes: this.declared.get(key) ?? [],
      credential: false,
      description: { fr: key, en: key },
    }));
  }
}

function pick<T>(from: ReadonlyMap<string, T>, types: readonly string[]): Map<string, T> {
  const found = new Map<string, T>();
  for (const type of types) {
    const value = from.get(type);
    if (value !== undefined) {
      found.set(type, value);
    }
  }
  return found;
}
