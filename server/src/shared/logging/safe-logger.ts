// The logger of the application (main.ts): Nest's, without the values of the failed SQL queries.
// Every `new Logger(...)` of the server goes through it.

import { ConsoleLogger } from "@nestjs/common";
import { redactError, redactText } from "./redact.ts";

export class SafeLogger extends ConsoleLogger {
  override log(message: unknown, ...rest: unknown[]): void {
    super.log(safe(message), ...rest.map(safe));
  }

  override warn(message: unknown, ...rest: unknown[]): void {
    super.warn(safe(message), ...rest.map(safe));
  }

  override error(message: unknown, ...rest: unknown[]): void {
    super.error(safe(message), ...rest.map(safe));
  }

  override fatal(message: unknown, ...rest: unknown[]): void {
    super.fatal(safe(message), ...rest.map(safe));
  }

  override debug(message: unknown, ...rest: unknown[]): void {
    super.debug(safe(message), ...rest.map(safe));
  }

  override verbose(message: unknown, ...rest: unknown[]): void {
    super.verbose(safe(message), ...rest.map(safe));
  }
}

function safe(value: unknown): unknown {
  if (typeof value === "string") {
    return redactText(value);
  }
  redactError(value);
  return value;
}
