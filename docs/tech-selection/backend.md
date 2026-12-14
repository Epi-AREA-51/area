# AREA — Backend technical benchmark

## Context and goals

The application server carries all of AREA's logic: accounts, connectors, autonomous workflow execution and the OpenAPI contract shared with the web and mobile clients. This document compares backend architecture styles, then five technical stacks against explicit criteria, security included, proposes a choice, and points to a separate POC document for the practical proof, for the Plan deliverable of Tuesday, December 1, 2026.

| Subject requirement | Consequence for the backend |
| --- | --- |
| OpenAPI description served with a browsable interface, covering every route and error; a test fails if code and description diverge | Reliable OpenAPI generation, typed error schemas, conformance test in CI |
| Local auth + OIDC; delegated OAuth 2.0 stored for hooks that run without an open client | Maintained OIDC/OAuth2 libraries, token refresh, encrypted secrets |
| Services / Actions / REActions catalogue declared by the server and discoverable | Catalogue fed by typed plugins, versioned discovery endpoint |
| Workflow: 1 trigger, chained reactions, at most 1 condition with 2 branches; demo with 4+ reactions and no structural maximum; validation on save | Generic graph model + structural validator |
| Data between nodes via `{{ trigger.subject }}`, declared keys, substitution without code evaluation | In-house path resolver, no executable template engine |
| Autonomous hooks that never reprocess the same event indefinitely | Scheduler, job queue, event deduplication |
| Reproducible build and run with Docker Compose | Lightweight images, one-command startup |
| Full-stack frameworks discouraged | Standalone API server, separate from the clients |

Out of scope: the parts owned by the other group members, covered in their own documents. This includes persistence, for which PostgreSQL 18 was chosen. Several catalogue features rely on the backend — ENG-ASYNC, ENG-RETRY, ENG-EXT, SEC-AUTH, SEC-CRYPTO, SYS-HEALTH, SYS-OBS — and the chosen stack must make them reachable without a rewrite.

## Comparison criteria

The options are compared on what the subject makes decisive, security included:

- **OpenAPI contract**: the API description is generated reliably and can be checked by a test.
- **Security**: maintained OIDC and OAuth 2.0 libraries, input validation, password hashing, vulnerability tracking and dependency scanning.
- **Jobs and hooks**: scheduling, job queue, retries and deduplication, outside HTTP requests.
- **Team proficiency**: known language, fast onboarding.
- **Structure and extensibility**: modules, dependency injection, adding a connector without touching the core.
- **Third-party ecosystem**: official SDKs available (Google, GitHub, Discord…).
- **Tests**: unit and end-to-end tests, mocking of external services.
- **Operations**: image size, memory, startup time, health and observability.


## Catalogue: services and node types as plugins

Every service and every workflow node type is a plugin: a monorepo package that implements a common interface. At startup, the backend loads the plugins and registers them in the catalogue. The engine, workflow validation and the clients only read this catalogue: adding a service or a node type never changes the core. This choice directly serves the ENG-EXT feature.

### Principle

- **One interface per kind of extension.** A service implements `Connector`, with its triggers (`Trigger`) and reactions; a node type implements `NodeType`. This is the Strategy pattern: the engine calls the same method whatever the implementation.
- **Triggers have their own interface.** A reaction or a condition executes; a trigger detects (polling from a cursor, or webhook) and returns events that each carry a unique key. The scheduler therefore needs to know nothing about the service.
- **Structural rules stay in the engine.** A new node type takes one of the subject's three roles (trigger, reaction, condition). The engine keeps enforcing the linear chain, the single two-branch condition and branches that never merge.
- **A single source of truth.** Validation on save, execution and the discovery endpoint all read the catalogue. The served catalogue therefore cannot describe a service or a node that does not exist.

### How plugins work

- **Location:** one pnpm package per plugin in `plugins/` (e.g. `@area/plugin-gmail`), depending only on `@area/plugin-sdk`. A plugin therefore cannot import the engine: the boundary is guaranteed by the dependencies between packages.
- **Loading:** at startup, the loader walks `plugins/`, checks the interface version declared by each plugin, runs the common contract test, then registers the plugin in the catalogue. An incompatible or failing plugin blocks startup with a clear error.
- **Provided context:** the core gives each plugin a limited context (OAuth token of the linked account, refreshed when needed; HTTP client; logs). The plugin has no other access to the backend.
- **Security:** plugins live in the monorepo, are compiled and tested by CI, then shipped in the image. No plugin is ever loaded from a file supplied by a user.
- **Framework-independent:** plugins are written in plain TypeScript, without NestJS. The framework stays in the core.
- **Frozen version:** version 1 of the SDK is frozen from the vertical slice onwards; any change bumps the version and either stays compatible or comes with a migration of the plugins.

| Option | Principle | Strengths | Limits | Verdict |
| --- | --- | --- | --- | --- |
| Monorepo plugins loaded at startup | One package per service or node type, registered in the catalogue at startup | A single way to add things; no core change; boundary guaranteed by dependencies; demonstrates ENG-EXT | SDK and loader to design first; interface to version | Chosen |
| List in the core's code | Each service is a class added to a central list | The simplest; typed end to end | Every addition changes the core; central list = Git conflict point | Rejected |
| Declarative manifests (JSON/YAML) | Metadata in a file, execution code elsewhere | Readable and easy to review | Two sources to keep in sync; a mismatch only shows at runtime | Rejected |
| Remote extensions (HTTP) | Each service is a web service called through an HTTP contract | Any language, strong isolation | Extra infrastructure, latency and inter-service auth | Rejected |

### Adding an extension

| I want to add… | I create | I change in the core | What follows automatically |
| --- | --- | --- | --- |
| A service without OAuth | A `plugins/<service>` package that exports a `Plugin` | Nothing | New nodes available, validation, discovery endpoint, client forms |
| An OAuth service | The same package, with its `oauth` configuration | Nothing; I add the client ID and secret to the environment variables, and the redirect URL at the provider | Same, plus account connection by the user |
| A node type (e.g. a "greater than" condition) | A `NodeType` in a plugin, new or existing | Nothing | Validation, execution by the engine, discovery endpoint, client forms |

- The discovery endpoint exposes, for each service and each node type, the identifier, the labels in both languages, the JSON schema of the parameters and the published keys. The clients build their forms from these schemas, with nothing hard-coded.
- Identifiers are frozen once published (`service.action`, `condition.name`): renaming would break saved workflows. The catalogue version number increases as soon as an identifier appears, changes or disappears.
- The OAuth providers declared by plugins are registered in Better Auth at startup, through the Generic OAuth plugin.
- The procedure to add an extension fits on one page of HOWTOCONTRIBUTE.md, which the subject requires for services, actions, reactions and nodes.

## Server language and framework

NestJS is chosen, with Fastify as the alternative. Both share the TypeScript ecosystem, but NestJS already provides the modular structure and the OpenAPI and job integrations that Fastify leaves to be built. The spike confirmed this choice: both meet the mini-specification, and the `@Contract` layer fixes NestJS's only measured weakness, the link between the OpenAPI documentation and the code.

| Option | Strengths for AREA | Limits for AREA |
| --- | --- | --- |
| [NestJS 12](https://infoq.com/news/2026/10/nestjs-12-observability) (TypeScript) | Modules + dependency injection to structure the core; official OpenAPI (`@nestjs/swagger`), job queue and scheduling integrations; v12 adds Standard Schema (Zod) validation | OpenAPI produced from decorators, with no link to the code: fixed by the `@Contract` layer (119 lines); more verbose code |
| [Fastify 5](https://fastify.dev/docs/latest/Reference/Type-Providers/) (TypeScript) | The route schema (TypeBox or Zod) validates, serializes and produces the OpenAPI: description and code cannot diverge; lightweight | No dependency injection and no imposed structure: the modular architecture has to be designed |
| [Spring Boot 4](https://spring.io/blog/2025/11/20/spring-boot-4-0-0-available-now/) (Java/Kotlin) | Spring Security: very mature OAuth2 client and OIDC login; DI and modularity | Memory-hungry JVM; Java rarely used by the group |
| [FastAPI](https://fastapi.tiangolo.com/features/) (Python) | Native OpenAPI from Pydantic models, Swagger UI and ReDoc included | Jobs through Celery or ARQ, less integrated; light application structure |
| [Go + Huma v2](https://pkg.go.dev/github.com/danielgtaylor/huma/v2) | OpenAPI 3.1 generated from Go types; static binary, tiny image | New language for most of us; uneven third-party SDKs; no DI |

Spring Boot, FastAPI and Go + Huma are not bad tools: they lose on what matters here, namely a structure ready for business modules, integrated jobs and TypeScript shared with the clients.

## Execution engine: hooks, job queue, workflows

The worker schedules the hooks and executes the workflows from a job queue. The "one event = one execution" guarantee does not depend on the queue: it relies on identifying each event.

### Action detection

| Strategy | For which services | Advantage | Limit |
| --- | --- | --- | --- |
| Scheduled polling | APIs without webhooks (mailboxes, calendars, feeds) | Works everywhere, no public URL | Latency = polling interval; API quotas |
| Incoming webhook | Services that push (e.g. GitHub) | Real time, no quota used | Public URL required (tunnel locally), signature to verify |
| Internal deadline | Timer, due date | No third-party API | Precision bound to the scheduler |

Each hook keeps a cursor (last identifier or timestamp seen) and each event a unique external key for that hook: an event already seen never starts a workflow again, even after a restart. An event detected but not yet executed keeps a "pending" status, and a periodic sweep puts it back in the queue.

## Authentication and delegated access

Better Auth is chosen: it covers email and password sign-up, OIDC sign-in, account linking and OAuth token refresh, which avoids rewriting these sensitive building blocks.

| Option | Strengths | Limits | Verdict |
| --- | --- | --- | --- |
| [Better Auth](https://better-auth.com/docs/concepts/oauth) | Email and password, OIDC, account linking; an expired access token is refreshed on read; OAuth token encryption and secret rotation available | [NestJS integration maintained by the community](https://better-auth.com/docs/integrations/nestjs); imposes its own session model | Chosen |
| Dedicated building blocks ([openid-client](https://github.com/panva/openid-client), argon2id, JWT) | Full control over every mechanism | More sensitive code to write and test (token rotation and revocation) | Alternative |
| Passport.js (`@nestjs/passport`) | Very widespread, one strategy per provider | Unevenly maintained strategies; designed for sign-in, not for storing and refreshing delegated tokens | Sign-in only |
| Keycloak (self-hosted identity provider) | Local auth, OIDC, MFA and password policy out of the box | Extra heavy container, configuration to version; third-party service tokens still have to be handled in AREA | Rejected |

Better Auth configuration:

- **OAuth token encryption**: enable the `encryptOAuthTokens` option ([options](https://www.better-auth.com/docs/reference/options)) so that service tokens are encrypted at rest; the secret can be changed without downtime ([security](https://better-auth.com/docs/reference/security)).
- **Account linking**: configure `accountLinking` (trusted providers, different emails refused) so that an external identity cannot take over an existing account through its email.
- **Passwords**: scrypt by default; argon2id possible through custom hashing functions.
- **Third-party services**: the built-in providers cover the most common ones; the others go through the Generic OAuth plugin.
- **Use by the worker** (verified in the spike): `auth.api.getAccessToken({ body: { accountId, userId } })`, called server-side without an open session, reads the linked account's token and refreshes it if it expires in less than 5 seconds.

## Containerization and continuous integration

A single backend image run in two roles (API and worker) is enough: the code is shared, but a long execution never blocks HTTP requests and the worker can be restarted on its own.

- Backend Compose services: `api` and `worker`, each with a healthcheck; they start once the services they depend on are healthy.
- No manual step between `docker compose up` and a usable server.
- Multi-stage Dockerfile, minimal runtime image, non-root user.
- CI on every contribution: lint, tests, build, OpenAPI conformance test, dependency scan (entry point for SEC-DEPS).
- Health endpoints (liveness and readiness) from the POC onwards: basis for SYS-HEALTH.
- Package manager: pnpm. The repository is a monorepo (server, web, mobile); if several parts are in TypeScript, pnpm workspaces share the API client generated from the OpenAPI. Each plugin is also a workspace package. Its strictness about undeclared dependencies avoids differences between machines and CI.

## Summary: chosen stack

Chosen stack: a modular monolith run as two processes, NestJS 12 in TypeScript, services and node types as plugins, auth with Better Auth. The spike and the POC confirmed it, and every building block keeps an identified alternative.

| Building block | Choice | Alternative |
| --- | --- | --- |
| Catalogue (services and node types) | Plugins: one package per extension, registered in the catalogue at startup | List in the core's code |
| Framework | NestJS 12 (TypeScript) | Fastify 5 |
| Local auth + OIDC | Better Auth | Dedicated building blocks (argon2id, JWT, openid-client) |
| Delegated tokens | Managed by Better Auth, encrypted at rest | — |
| Deployment | Docker Compose, one image for API and worker | — |
| Package manager | pnpm (workspaces in the monorepo) | npm |

Decisive argument: TypeScript end to end. The types generated from the OpenAPI are shared with the clients written in TypeScript, and the JavaScript / TypeScript ecosystem offers the most official SDKs for third-party services.
