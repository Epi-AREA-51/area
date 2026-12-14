// Serves Better Auth's routes (sign-up, sign-in, sign-out, session, OAuth callbacks) under /auth.
// Registered before Nest's body parsers: Better Auth reads the request body itself.

import type { INestApplication } from "@nestjs/common";
import type { IncomingMessage, ServerResponse } from "node:http";
import { toNodeHandler } from "better-auth/node";
import { Auth } from "./auth.ts";
import { BETTER_AUTH_BASE_PATH } from "./create-better-auth.ts";

type MountedRequest = IncomingMessage & { baseUrl?: string; originalUrl?: string };

type Express = {
  use(path: string, handler: (request: MountedRequest, response: ServerResponse) => void): void;
};

export function mountBetterAuth(app: INestApplication): void {
  const handler = toNodeHandler(app.get(Auth).betterAuth);
  const express: Express = app.getHttpAdapter().getInstance();
  express.use("/auth", (request, response) => {
    // Better Auth reads the path from Express's baseUrl and url: give it the path the browser
    // used, /api/auth/..., since nginx and Vite removed /api.
    request.baseUrl = BETTER_AUTH_BASE_PATH;
    request.originalUrl = `${BETTER_AUTH_BASE_PATH}${request.url ?? ""}`;
    void handler(request, response);
  });
}
