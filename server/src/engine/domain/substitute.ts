// Data substitution: replaces each {{ node.key }} by the value that node published.
// Never evaluates anything: the text between the braces is only used as a lookup key.
// A missing value is reported, not handled: the policy belongs to the executor.
import { BRACES, parseReference, type Reference } from "./references.ts";
import type { PublishedValues } from "./types.ts";

export type SubstitutionResult =
  | { readonly ok: true; readonly text: string }
  | { readonly ok: false; readonly missing: Reference[] };

export function substitute(text: string, values: PublishedValues): SubstitutionResult {
  const missing: Reference[] = [];
  const result = text.replace(BRACES, (raw: string, inside: string) => {
    const reference = parseReference(inside);
    if (reference === undefined) {
      return raw;
    }
    const published = values.get(reference.node);
    if (published === undefined || !Object.hasOwn(published, reference.key)) {
      missing.push(reference);
      return raw;
    }
    return String(published[reference.key]);
  });
  return missing.length > 0 ? { ok: false, missing } : { ok: true, text: result };
}
