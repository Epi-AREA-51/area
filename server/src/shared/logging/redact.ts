// Keeps the values of a failed SQL query out of the logs. Drizzle puts them in the message of its
// errors ("Failed query: ... params: ..."), and there they are session tokens, encrypted service
// tokens, or the content of an email (SEC-CRYPTO: no token in the logs, not even encrypted).

import { DrizzleQueryError } from "drizzle-orm/errors";

const HIDDEN = "[hidden]";
// From "params:" to the stack trace, or to the end: a value may itself hold line breaks.
const QUERY_PARAMS = /(Failed query:[\s\S]*?\nparams: )[\s\S]*?(?=\n {4}at |$)/g;

export function redactText(text: string): string {
  return text.replaceAll(QUERY_PARAMS, `$1${HIDDEN}`);
}

/**
 * Changes the error itself, and its causes: some libraries print the object they caught, out of
 * reach of our logger.
 */
export function redactError(error: unknown): void {
  const seen = new Set<unknown>();
  for (let current = error; current instanceof Error && !seen.has(current); current = current.cause) {
    seen.add(current);
    current.message = redactText(current.message);
    if (current.stack !== undefined) {
      current.stack = redactText(current.stack);
    }
    if (current instanceof DrizzleQueryError) {
      current.params = [HIDDEN];
    }
    // PostgreSQL quotes the whole row there when a constraint refuses it.
    if ("detail" in current) {
      current.detail = HIDDEN;
    }
  }
}
