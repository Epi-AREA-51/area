// Outbound port NodeType: one adapter per Action or REAction (docs/data-model.md, "NodeType").

import type { PublishedValue } from "../domain/types.ts";

export type NodeTypeContext = {
  readonly credential: string;
  readonly fetch: typeof fetch;
};

export interface NodeType {
  readonly key: string;
  readonly publishes: readonly string[];
  execute(
    params: Readonly<Record<string, string>>,
    context: NodeTypeContext,
  ): Promise<Readonly<Record<string, PublishedValue>>>;
}
