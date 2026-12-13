import { BadRequestException, StandardSchemaValidationPipe } from "@nestjs/common";
import type { Issue } from "./error.schemas.ts";

type PathSegment = PropertyKey | { readonly key: PropertyKey };

interface SchemaIssue {
  readonly message: string;
  readonly path?: readonly PathSegment[];
  readonly code?: unknown;
}

export class ValidationFailedException extends BadRequestException {
  readonly issues: readonly Issue[];

  constructor(issues: readonly Issue[]) {
    super("The request is invalid");
    this.issues = issues;
  }
}

export function toIssue(issue: SchemaIssue): Issue {
  return {
    path: formatPath(issue.path ?? []),
    code: typeof issue.code === "string" ? issue.code.toUpperCase() : "INVALID",
    message: issue.message,
  };
}

function formatPath(path: readonly PathSegment[]): string {
  return path
    .map((segment) => (typeof segment === "object" ? segment.key : segment))
    .reduce<string>((formatted, key) => {
      if (typeof key === "number") {
        return `${formatted}[${key}]`;
      }
      return formatted ? `${formatted}.${String(key)}` : String(key);
    }, "");
}

export function createValidationPipe(): StandardSchemaValidationPipe {
  return new StandardSchemaValidationPipe({
    exceptionFactory: (issues: readonly SchemaIssue[]) =>
      new ValidationFailedException(issues.map(toIssue)),
  });
}
