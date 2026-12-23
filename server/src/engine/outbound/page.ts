// One page of a list, whatever its items: the repositories share it.

export type PageRequest = {
  readonly cursor?: string;
  readonly limit: number;
};

export type Page<T> = {
  readonly items: readonly T[];
  readonly nextCursor: string | null;
};

export class InvalidCursorError extends Error {
  constructor(cursor: string) {
    super(`Unknown cursor: ${cursor}`);
    this.name = "InvalidCursorError";
  }
}
