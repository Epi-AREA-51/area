import type { components } from "./schema";

type ErrorResponse = components["schemas"]["ErrorResponse"];

/** An error answer of the server, with its status and its body (ErrorResponse in the contract). */
export class ApiError extends Error {
  readonly status: number;
  readonly body: ErrorResponse | undefined;

  constructor(status: number, body: ErrorResponse | undefined) {
    super(body?.message ?? `HTTP ${status}`);
    this.status = status;
    this.body = body;
  }
}
