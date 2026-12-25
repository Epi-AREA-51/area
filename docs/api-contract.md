# API contract (#9, #33, #34, #61)

The server, the web client and the Android client agree on one description of the HTTP API:
`server/openapi.json`, an OpenAPI 3.0 document. This page says where it lives, what it covers,
how the server produces it from its code, how the code is held to it, and what to do when an
endpoint changes.

## Where to find it

| Where | What |
| --- | --- |
| `server/openapi.json` | The committed document. Written by `pnpm --filter server openapi`, never by hand |
| `GET /openapi.json` | The same document, built at runtime by the server |
| `GET /docs` | Swagger UI over that document: every route, its parameters, bodies, responses and errors |

Through nginx (`pnpm stack`, <http://localhost:8081>) or the Vite dev server (`pnpm dev`,
<http://localhost:5173>), the server is under `/api`: <http://localhost:8081/api/docs> and
<http://localhost:8081/api/openapi.json>. Directly on the server, <http://localhost:8080/docs>.

The document lists two servers: `/api`, as the clients call it, and `http://localhost:8080`. In
Swagger UI, keep `/api` and sign in on the web client first: the session cookie is then sent
with **Try it out**, and the protected routes answer.

## What it covers

| Method | Path | Session | Success | Errors | Use |
| --- | --- | --- | --- | --- | --- |
| `GET` | `/health` | No | 200 `Health` | 500, 503 `Health` | Health of each dependency: 503 when a required one is down |
| `GET` | `/health/live` | No | 200 `Liveness` | 500 | Liveness probe: the process answers |
| `GET` | `/about.json` | No | 200 `About` | 500 | Services, actions, reactions and conditions the server knows |
| `GET` | `/connections` | Yes | 200 `ServiceConnectionList` | 401, 500 | Every service, with `available`, `connected` and `connectedAt` |
| `POST` | `/connections/{service}/authorize` | Yes | 200 `AuthorizationUrl` | 400, 401, 404, 500 | Starts the OAuth authorization of GitHub, Gmail or Google Calendar |
| `PUT` | `/connections/{service}` | Yes | 200 `ServiceConnection` | 400, 401, 404, 500 | Connects Discord with a webhook URL |
| `DELETE` | `/connections/{service}` | Yes | 204 | 401, 404, 500 | Disconnects a service |
| `POST` | `/workflows` | Yes | 201 `Workflow` | 400, 401, 500 | Saves a new workflow |
| `GET` | `/workflows` | Yes | 200 `WorkflowPage` | 400, 401, 500 | Lists the user's workflows, one page at a time |
| `GET` | `/workflows/{id}` | Yes | 200 `Workflow` | 401, 404, 500 | Gets one workflow |
| `PATCH` | `/workflows/{id}` | Yes | 200 `Workflow` | 400, 401, 404, 500 | Enables or disables a workflow |
| `DELETE` | `/workflows/{id}` | Yes | 204 | 401, 404, 500 | Deletes a workflow |

The schemas are under `components.schemas`: `Health`, `DependencyHealth`, `Liveness`, `About`, `AboutService`, `AboutNodeType`,
`ServiceConnectionList`, `ServiceConnection`, `AuthorizationRequest`, `AuthorizationUrl`,
`WebhookConnection`, `NewWorkflow`, `WorkflowNode`, `WorkflowLink`, `Workflow`, `WorkflowPage`,
`WorkflowEnabled`, `ErrorResponse` and `Issue`.

Better Auth's routes (`/auth/sign-up/email`, `/auth/sign-in/email`, `/auth/sign-out`,
`/auth/get-session`, `/auth/callback/{github,google}`) are **not** in the contract: Better Auth
serves them itself, outside NestJS. [server/src/auth/README.md](../server/src/auth/README.md)
describes them.

## Conventions

These hold for every route of the contract.

### Errors

Every error, whatever its status, has the same body, the `ErrorResponse` schema. The one exception is
the 503 of `/health`, which has the `Health` body: it is the answer, not a failure to answer.

```json
{
    "statusCode": 400,
    "error": "Bad Request",
    "message": "The request is invalid",
    "issues": [
        { "path": "nodes[0].type", "code": "TOO_SMALL", "message": "Too small: expected string to have >=1 characters" },
        { "path": "", "code": "UNRECOGNIZED_KEYS", "message": "Unrecognized key: \"extra\"" }
    ]
}
```

- `issues` is only on a 400 caused by invalid input. `path` points at the field, with `.` between
  keys and `[n]` for an array index; `code` is in capitals, such as `TOO_SMALL` or
  `INVALID_CURSOR`.
- A body that is not valid JSON, and an unknown route (404), get this format too, never an HTML
  page.
- A 500 says only `Internal server error`. The cause is in the server logs, never in the answer.

### Status codes

| Status | When |
| --- | --- |
| 200 | Read or update, with a body |
| 201 | Created (`POST /workflows`), with the created resource |
| 204 | Deleted, no body |
| 400 | The path, query or body breaks its schema, or the domain refuses it (a workflow that does not validate) |
| 401 | No valid session cookie |
| 404 | The resource does not exist, or belongs to another user: the two are not told apart |
| 500 | Every route declares it |
| 503 | `/health` only: a required dependency is down |

### Session

The protected routes read Better Auth's session cookie, set by `/auth/sign-in/email` or
`/auth/sign-up/email`. The clients call the server on their own origin, under `/api`, so the
browser sends the cookie on its own. The document does not describe the cookie as a security
scheme yet (see [Known gaps](#known-gaps)): a route needs a session when it declares 401.

### Requests

- Bodies are strict: a field the schema does not name is refused with a 400.
- Lists are paged with a cursor: `?limit=` (1 to 100, 20 by default) and `?cursor=`, the
  `nextCursor` of the previous page. The last page has `nextCursor: null`. A cursor the server did
  not give answers 400 with the code `INVALID_CURSOR`.

## How the server produces it

The document is generated from the code: the controllers are its only source.

1. Each route of a controller carries `@Contract` (`server/src/shared/contract/contract.decorator.ts`):
   its summary, success status, response schema and the error statuses it may answer. 500 is
   added to every route.

   ```ts
   @Get(":id")
   @Contract({ summary: "Get a workflow", status: 200, response: WorkflowView, errors: [401, 404] })
   async get(@CurrentUser() userId: string, @Param("id") id: string): Promise<WorkflowView> {
   ```

2. Request and response schemas are Zod schemas. A route takes them with
   `@Body({ schema: NewWorkflow })` or `@Query({ schema: PageQuery })`. A schema with
   `.meta({ id: "Workflow" })` becomes a named schema under `components.schemas`, and its
   `.meta({ example })` and `.meta({ description })` appear in Swagger UI.
3. `@nestjs/swagger` builds the document from these decorators (`server/src/shared/contract/openapi.ts`).
   The server serves it at `/openapi.json` and `/docs`. `pnpm --filter server openapi` writes it
   to `server/openapi.json`.

The return type of the handler is checked against the response schema at compile time:
`@Contract({ response: WorkflowView })` on a method that returns something else does not compile.

## How the code is held to it (#34)

A route cannot drift from its description without something failing:

| Check | When | What fails |
| --- | --- | --- |
| Every route has a `@Contract`, and every route that is not `public` declares 401 (`contract.check.ts`) | At startup, so in every test that starts the app | The server refuses to start, and names the route |
| The body, query and path parameters match their schema (`validation.ts`) | Each request | The request gets a 400 with its `issues` |
| The response matches its schema (`contract.interceptor.ts`) | Each response | A missing or mistyped field gives a 500, logged with the reason. A field the schema does not describe is removed, so nothing undocumented leaves the server |
| The error status is one the contract declares (`error-response.filter.ts`) | Each error | An undeclared status becomes a logged 500 |
| `server/openapi.json` equals the document built from the code (`server/src/app.test.ts`) | `pnpm --filter server test`, in the CI | The test fails until `pnpm --filter server openapi` is run and its output committed |

`server/src/shared/contract/contract.test.ts` tests each of these checks on probe routes.

## How the clients use it

- **Web**: `pnpm --filter web generate:api` turns `server/openapi.json` into
  `web/src/lib/api/schema.d.ts` with `openapi-typescript`. `apiClient`
  (`web/src/lib/api/client.ts`, `openapi-fetch`) is typed from it: a wrong path, parameter or
  body does not compile, and every response is typed. The script also takes a URL, such as
  `http://localhost:8080/openapi.json`.
- **Android**: the Flutter client follows `server/openapi.json` by hand for now. No Dart code is
  generated from it.

## Changing an endpoint

1. Change the controller and its Zod schemas, with the `@Contract` that matches: success status,
   response schema, every error status the route can answer.
2. Run `pnpm --filter server openapi` and commit `server/openapi.json` with the change.
3. Run `pnpm --filter web generate:api`, then fix what no longer compiles in `web/`.
4. Update the Android client if it calls the route.
5. Tick **OpenAPI updated if an endpoint changed** in the pull request template.

A pull request that changes a route without step 2 fails the server tests.

## Known gaps

| Gap | Effect |
| --- | --- |
| The session cookie is not declared as a security scheme | Swagger UI shows no padlock: a protected route is the one that declares 401 |
| Better Auth's routes are outside the document | The clients call them with plain `fetch`, without generated types |
| `{service}` is a plain string in the document | The clients are not told the accepted values (`github`, `gmail`, `google_calendar`, `discord`); another value answers 404 |
| `public` only skips the 401 check at startup | It does not make a route public: `SessionGuard` does. A route left `public` by mistake behind the guard would still answer 401 without declaring it, which the filter turns into a 500 |
| `web/src/lib/api/schema.d.ts` is regenerated by hand | No check fails when it is older than `server/openapi.json`. The web build fails only where a call no longer matches |
| The Android client has no generated types | A change to the contract is not caught at compile time there |
