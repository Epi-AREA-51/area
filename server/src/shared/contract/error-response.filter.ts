import { STATUS_CODES } from "node:http";
import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import { contractOf } from "./contract.guard.ts";
import type { ErrorResponse } from "./error.schemas.ts";
import { type HttpRequest, type HttpResponse, routeOf } from "./http.ts";
import { ValidationFailedException } from "./validation.ts";

@Catch()
export class ErrorResponseFilter implements ExceptionFilter {
  private readonly logger = new Logger(ErrorResponseFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<HttpRequest & object>();
    const body = this.toErrorResponse(exception, request);
    http.getResponse<HttpResponse>().status(body.statusCode).json(body);
  }

  private toErrorResponse(exception: unknown, request: HttpRequest & object): ErrorResponse {
    const route = routeOf(request);
    if (!(exception instanceof HttpException)) {
      this.logger.error(`${route} failed: ${describe(exception)}`, stackOf(exception));
      return internalError();
    }
    const status = exception.getStatus();
    const contract = contractOf(request);
    if (contract && !contract.errors.includes(status)) {
      this.logger.error(
        `${route} answered ${status}, which its contract does not declare: ${exception.message}`,
        exception.stack,
      );
      return internalError();
    }
    return {
      statusCode: status,
      error: STATUS_CODES[status] ?? "Error",
      message: messageOf(exception),
      ...(exception instanceof ValidationFailedException ? { issues: [...exception.issues] } : {}),
    };
  }
}

function internalError(): ErrorResponse {
  return {
    statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
    error: STATUS_CODES[HttpStatus.INTERNAL_SERVER_ERROR] ?? "Internal Server Error",
    message: "Internal server error",
  };
}

function messageOf(exception: HttpException): string {
  const response = exception.getResponse();
  if (typeof response === "string") {
    return response;
  }
  const message = (response as { message?: unknown }).message;
  if (Array.isArray(message)) {
    return message.map(String).join("; ");
  }
  return typeof message === "string" ? message : exception.message;
}

function describe(exception: unknown): string {
  return exception instanceof Error ? exception.message : String(exception);
}

function stackOf(exception: unknown): string | undefined {
  return exception instanceof Error ? exception.stack : undefined;
}
