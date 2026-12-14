// The services a signed-in user has connected (#14). The credentials themselves never leave the
// server: these routes only say whether a service is connected.

import { Body, Controller, Delete, Get, Inject, NotFoundException, Param, Post, Put, Req, Res, UseGuards } from "@nestjs/common";
import type { IncomingMessage, ServerResponse } from "node:http";
import { Contract, ValidationFailedException } from "../../../shared/contract/index.ts";
import { Auth, ConnectionError } from "../../auth.ts";
import { CurrentUser, SessionGuard } from "../../auth.guard.ts";
import { isServiceId, type ServiceId } from "../../services.ts";
import {
  AuthorizationRequest,
  AuthorizationUrl,
  ServiceConnection,
  ServiceConnectionList,
  toConnectionView,
  WebhookConnection,
} from "./connection.schemas.ts";

@Controller("connections")
@UseGuards(SessionGuard)
export class ConnectionsController {
  readonly #auth: Auth;

  constructor(@Inject(Auth) auth: Auth) {
    this.#auth = auth;
  }

  @Get()
  @Contract({ summary: "List the services and whether they are connected", status: 200, response: ServiceConnectionList, errors: [401] })
  async list(@CurrentUser() userId: string): Promise<ServiceConnectionList> {
    return { items: (await this.#auth.connections(userId)).map(toConnectionView) };
  }

  @Post(":service/authorize")
  @Contract({
    summary: "Start the OAuth authorization of a service",
    status: 200,
    response: AuthorizationUrl,
    errors: [400, 401, 404],
  })
  async authorize(
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
    @Param("service") service: string,
    @Body({ schema: AuthorizationRequest }) input: AuthorizationRequest,
  ): Promise<AuthorizationUrl> {
    const id = serviceOf(service);
    const { url, cookies } = await refusals(() => this.#auth.authorizationUrl(request.headers, id, input.returnTo));
    // The OAuth state cookie, checked by Better Auth when the provider sends the user back.
    if (cookies.length > 0) {
      response.appendHeader("set-cookie", [...cookies]);
    }
    return { url };
  }

  @Put(":service")
  @Contract({
    summary: "Connect a service with a webhook URL",
    status: 200,
    response: ServiceConnection,
    errors: [400, 401, 404],
  })
  async saveWebhook(
    @CurrentUser() userId: string,
    @Param("service") service: string,
    @Body({ schema: WebhookConnection }) input: WebhookConnection,
  ): Promise<ServiceConnection> {
    const id = serviceOf(service);
    await refusals(() => this.#auth.saveWebhook(userId, id, input.webhookUrl));
    return this.#view(userId, id);
  }

  @Delete(":service")
  @Contract({ summary: "Disconnect a service", status: 204, errors: [401, 404] })
  async disconnect(@CurrentUser() userId: string, @Param("service") service: string): Promise<void> {
    if (!(await this.#auth.disconnect(userId, serviceOf(service)))) {
      throw new NotFoundException(`${service} is not connected`);
    }
  }

  async #view(userId: string, service: ServiceId): Promise<ServiceConnection> {
    const connection = (await this.#auth.connections(userId)).find((candidate) => candidate.service === service);
    if (!connection) {
      throw new NotFoundException(`No service ${service}`);
    }
    return toConnectionView(connection);
  }
}

function serviceOf(service: string): ServiceId {
  if (!isServiceId(service)) {
    throw new NotFoundException(`No service ${service}`);
  }
  return service;
}

const PATHS: Record<ConnectionError["code"], string> = {
  UNAVAILABLE_SERVICE: "service",
  WRONG_METHOD: "service",
  INVALID_WEBHOOK: "webhookUrl",
  INVALID_RETURN_PATH: "returnTo",
};

async function refusals<T>(action: () => Promise<T>): Promise<T> {
  try {
    return await action();
  } catch (error) {
    if (error instanceof ConnectionError) {
      throw new ValidationFailedException([{ path: PATHS[error.code], code: error.code, message: error.message }]);
    }
    throw error;
  }
}
