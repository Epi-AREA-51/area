// Pages of a list ordered by position. The cursor is the position of the last item, in base64url.
// Shared by the in-memory and PostgreSQL adapters, so a cursor means the same thing in both.
import { InvalidCursorError, type Page, type PageRequest } from "../outbound/page.ts";

/** The position the page starts after. */
export function startOf({ cursor }: PageRequest): number {
  if (cursor === undefined) {
    return 0;
  }
  const position = Number(Buffer.from(cursor, "base64url").toString());
  if (!Number.isSafeInteger(position) || position < 1 || encode(position) !== cursor) {
    throw new InvalidCursorError(cursor);
  }
  return position;
}

/** `rows` must hold at least one more than the limit when there is a next page. */
export function pageOf<R extends { readonly position: number }, T>(
  rows: readonly R[],
  { limit }: PageRequest,
  toItem: (row: R) => T,
): Page<T> {
  const page = rows.slice(0, limit);
  const last = page.at(-1);
  return {
    items: page.map((row) => toItem(row)),
    nextCursor: rows.length > page.length && last ? encode(last.position) : null,
  };
}

function encode(position: number): string {
  return Buffer.from(String(position)).toString("base64url");
}
