// Cursor of the workflow lists: the position of the last workflow of the page, in base64url.
// Shared by the in-memory and PostgreSQL adapters, so a cursor means the same thing in both.
import { InvalidCursorError } from "../outbound/workflow-repository.ts";

export function encodeCursor(position: number): string {
  return Buffer.from(String(position)).toString("base64url");
}

export function decodeCursor(cursor: string): number {
  const position = Number(Buffer.from(cursor, "base64url").toString());
  if (!Number.isSafeInteger(position) || position < 1 || encodeCursor(position) !== cursor) {
    throw new InvalidCursorError(cursor);
  }
  return position;
}
