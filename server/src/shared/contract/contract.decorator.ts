import { STATUS_CODES } from "node:http";
import { applyDecorators, HttpCode, SetMetadata } from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import type { z } from "zod";
import { ErrorResponse } from "./error.schemas.ts";

export const CONTRACT_METADATA = "area:contract";

export interface ContractDefinition {
  readonly summary: string;
  readonly status: number;
  readonly response?: z.ZodType;
  readonly errors: readonly number[];
  readonly public: boolean;
}

interface ContractOptions {
  readonly summary: string;
  readonly description?: string;
  readonly status: number;
  readonly errors?: readonly number[];
  readonly public?: boolean;
}

type Handler<T> = (...args: never[]) => T | Promise<T>;

type ContractDecorator<T> = <M extends Handler<T>>(
  target: object,
  key: string | symbol,
  descriptor: TypedPropertyDescriptor<M>,
) => void;

export function Contract<S extends z.ZodType>(
  options: ContractOptions & { readonly response: S },
): ContractDecorator<z.output<S>>;
export function Contract(
  options: ContractOptions & { readonly response?: undefined },
): ContractDecorator<void>;
export function Contract(
  options: ContractOptions & { readonly response?: z.ZodType },
): ContractDecorator<unknown> {
  const errors = [...new Set([...(options.errors ?? []), 500])].toSorted((a, b) => a - b);
  const definition: ContractDefinition = {
    summary: options.summary,
    status: options.status,
    response: options.response,
    errors,
    public: options.public ?? false,
  };
  const decorate = applyDecorators(
    SetMetadata(CONTRACT_METADATA, definition),
    HttpCode(options.status),
    ApiOperation({ summary: options.summary, ...(options.description ? { description: options.description } : {}) }),
    ApiResponse({
      status: options.status,
      description: describe(options.status),
      ...(options.response ? { standardSchema: options.response } : {}),
    }),
    ...errors.map((status) =>
      ApiResponse({
        status,
        description: describe(status),
        standardSchema: ErrorResponse,
      }),
    ),
  );
  return (target, key, descriptor) => {
    decorate(target, key, descriptor);
  };
}

function describe(status: number): string {
  return STATUS_CODES[status] ?? `Status ${status}`;
}
