import createClient from "openapi-fetch";

import type { paths } from "./schema";

/**
 * Typed client for the AREA application server. Paths, parameters and responses come from the
 * server's OpenAPI document: run `pnpm --filter web generate:api` after the contract changes.
 *
 * The server is reached under /api on the same origin: nginx forwards it in the stack, and the Vite
 * dev server forwards it to localhost:8080.
 */
export const apiClient = createClient<paths>({ baseUrl: "/api" });
