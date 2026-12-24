// Finds published-key references such as {{ trigger.url }}
// Only reads the syntax: whether the node exists and publishes the key is checked by the Workflow root.
// Decided: keys are flat (node.key), spaces inside the braces are allowed.

export type Reference = {
  readonly node: string;
  readonly key: string;
};

export type FoundReferences = {
  readonly references: Reference[];
  readonly invalid: string[];
};

export const BRACES = /\{\{(.*?)\}\}/g;
const NODE_DOT_KEY = /^([^.\s{}]+)\.([^.\s{}]+)$/;

export function parseReference(inside: string): Reference | undefined {
  const parts = NODE_DOT_KEY.exec(inside.trim());
  return parts ? { node: parts[1], key: parts[2] } : undefined;
}

/** The parameters whose value is already known on save: neither blank nor holding {{ }}. */
export function knownValues(params: Readonly<Record<string, string>>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(params).filter(([, value]) => value.trim() !== "" && value.search(BRACES) === -1),
  );
}

export function findReferences(text: string): FoundReferences {
  const references: Reference[] = [];
  const invalid: string[] = [];
  for (const [raw, inside] of text.matchAll(BRACES)) {
    const reference = parseReference(inside);
    if (reference) {
      references.push(reference);
    } else {
      invalid.push(raw);
    }
  }
  return { references, invalid };
}
