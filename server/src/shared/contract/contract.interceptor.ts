import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { map, type Observable } from "rxjs";
import { z } from "zod";
import { CONTRACT_METADATA, type ContractDefinition } from "./contract.decorator.ts";
import { type HttpRequest, routeOf } from "./http.ts";

export class ContractViolationError extends Error {
  constructor(route: string, error: z.ZodError) {
    super(`Response of ${route} breaks its contract:\n${z.prettifyError(error)}`);
    this.name = "ContractViolationError";
  }
}

@Injectable()
export class ContractInterceptor implements NestInterceptor {
  private readonly reflector: Reflector;

  constructor(reflector: Reflector) {
    this.reflector = reflector;
  }

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const contract = this.reflector.get<ContractDefinition | undefined>(
      CONTRACT_METADATA,
      context.getHandler(),
    );
    if (!contract || context.getType() !== "http") {
      return next.handle();
    }
    const request = context.switchToHttp().getRequest<HttpRequest>();
    return next.handle().pipe(
      map((body: unknown) => {
        if (!contract.response) {
          return undefined;
        }
        const result = contract.response.safeParse(body);
        if (!result.success) {
          throw new ContractViolationError(routeOf(request), result.error);
        }
        return result.data;
      }),
    );
  }
}
