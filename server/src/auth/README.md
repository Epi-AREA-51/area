# Auth module

Accounts (#12) and the connections of the services (#14), on [Better Auth](https://better-auth.com).
The module owns the users, their sessions and their service credentials ([ADR 0004](../../../docs/adr/0004-area-server-architecture.md#data-ownership)).
The other modules go through the `Auth` class, never through its tables:

| `Auth` method | Used by |
| --- | --- |
| `userIdOf(headers)` | `SessionGuard`, which answers 401 and gives `@CurrentUser()` to the handler |
| `connections`, `authorizationUrl`, `saveWebhook`, `disconnect` | `ConnectionsController` |
| `credentialFor(userId, service)` | The engine, through its `CredentialStore` port (`AuthCredentialStore`) |

## Routes

Better Auth's own routes are served under `/auth` (`/api/auth` through nginx or Vite). They are not
in `openapi.json`:

| Route | Use |
| --- | --- |
| `POST /auth/sign-up/email` | `{ name, email, password }`: creates the account and signs in |
| `POST /auth/sign-in/email` | `{ email, password }` |
| `POST /auth/sign-out` | |
| `GET /auth/get-session` | The signed-in user, or `null` |
| `GET /auth/callback/{github,google}` | Where GitHub and Google send the user back after a connection |

The session is a cookie. Better Auth refuses a request whose `Origin` is not trusted
(`AUTH_PUBLIC_URL`, `AUTH_TRUSTED_ORIGINS`, and `area://app`, the origin the Android client sends:
an app has no web origin, and no browser sends this one for a web page). The check stays on in the
tests too. Some of its routes are closed:

- `/get-access-token`, `/refresh-token` and `/account-info`, because service tokens never leave the
  server;
- `/sign-in/social`, because signing in with GitHub or Google is #13.

The connection routes are in the contract (`openapi.json`). They all need a session:

| Route | Use |
| --- | --- |
| `GET /connections` | Every service, with `available`, `connected` and `connectedAt` |
| `POST /connections/{service}/authorize` | `{ returnTo: "/fr/services" }` → `{ url }`. The client sends the user to `url`, and the provider sends them back to `returnTo`, with `?connection_error=<service>` on failure |
| `PUT /connections/discord` | `{ webhookUrl }`: only `https://discord.com/api/webhooks/...` is accepted, since the server posts to it |
| `DELETE /connections/{service}` | 204, or 404 when the service was not connected |

## Storage and secrets

- With `DATABASE_URL`, the tables are in PostgreSQL (`adapters/postgres/schema.ts`, migration
  `drizzle/0001_auth.sql`). The server applies the migrations at startup.
- Without `DATABASE_URL`, everything is kept in memory: it is lost at each restart.
- OAuth tokens are stored in `account`, encrypted by Better Auth (`encryptOAuthTokens`).
  `oauth-token.ts` refuses a stored token that is not in its encrypted form, which Better Auth
  would use as it is.
- Google's ID token is not kept: Better Auth would store it in clear, and nothing reads it.
- A webhook URL is stored in `service_secret`, encrypted with AES-256-GCM (`secret-box.ts`).
- Both use `BETTER_AUTH_SECRET`. Do not edit it: `BETTER_AUTH_SECRETS` adds a new one while the old
  one still decrypts. The procedure, the proof and the limits are in
  [SEC-CRYPTO](../../../docs/security/SEC-CRYPTO.md).
- The logs never hold the values of a failed query (`shared/logging`): give a new process the
  `SafeLogger`, as `main.ts` does.

The services and their scopes are listed in `services.ts`. Gmail and Google Calendar share the
`google` provider, and often the same `account` row: the scopes the user granted (`account.scope`) say
which service is connected. Disconnecting one removes its scopes, and the row goes with the last one. Once GitHub, Gmail and Discord have
their plugins, each plugin will declare its own connection and this list will go away.

## Try it

1. Copy `server/.env.example` to `server/.env`. With `pnpm --filter web dev`, set
   `AUTH_PUBLIC_URL=http://localhost:5173`.
2. Add `DATABASE_URL` to keep the data between restarts.
3. Add the GitHub or Google OAuth client to connect that service. Their callback URL is
   `<AUTH_PUBLIC_URL>/api/auth/callback/github` or `.../google`.

```sh
pnpm --filter server build && pnpm --filter server start
curl -c jar -H 'origin: http://localhost:8081' -H 'content-type: application/json' \
  -d '{"name":"Ada","email":"ada@example.com","password":"correct horse"}' \
  http://localhost:8080/auth/sign-up/email
curl -b jar http://localhost:8080/connections
```

The PostgreSQL tests run when `TEST_DATABASE_URL` is set. They empty the tables, so use a throwaway
database:

```sh
TEST_DATABASE_URL=postgres://area:area@localhost:5432/area pnpm --filter server test
```
