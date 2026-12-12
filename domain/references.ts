// Finds published-key references such as {{ trigger.url }}
// Only reads the syntax: whether the node exists and publishes the key is checked by the Workflow root.
// Decided: keys are flat (node.key), spaces inside the braces are allowed.

export type Reference = {
  readonly node: string;
  readonly key: string;
};

export type FoundReferences = {
  readonly references: Reference[];
  // Raw text of each malformed reference, e.g. "{{ trigger.author.login }}".
  readonly invalid: string[];
};

// Anything between {{ and }}, shortest match first.
const BRACES = /\{\{(.*?)\}\}/g;
// Exactly "node.key": two non-empty parts without dots, spaces or braces.
const NODE_DOT_KEY = /^([^.\s{}]+)\.([^.\s{}]+)$/;

export function findReferences(text: string): FoundReferences {
  const references: Reference[] = [];
  const invalid: string[] = [];
  for (const [raw, inside] of text.matchAll(BRACES)) {
    const parts = NODE_DOT_KEY.exec(inside.trim());
    if (parts) {
      references.push({ node: parts[1], key: parts[2] });
    } else {
      invalid.push(raw);
    }
  }
  return { references, invalid };
}
