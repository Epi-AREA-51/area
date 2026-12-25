# SEC-CRYPTO: Encryption at rest

Evidence note, in the form of `area-security_evidence.pdf`. Criteria: [features.md](../features.md#sec-crypto-encryption-at-rest-2).

**Claim:** someone who steals the database cannot act on the users' GitHub, Google or Discord
accounts, and a stored token that was altered is refused.

## Sensitive data

What a dump of the database holds:

| Data | Where | In a dump |
| --- | --- | --- |
| GitHub and Google access and refresh tokens | `account` | Encrypted by Better Auth, XChaCha20-Poly1305 |
| Discord webhook URL: whoever has it can post in the channel | `service_secret` | Encrypted by `SecretBox`, AES-256-GCM |
| Google ID token: signed proof of a user's identity | `account.id_token` | Not kept. It was stored in clear until #98; migration `0004` erases the old ones |
| Password | `account.password` | Hashed with scrypt, by Better Auth |
| Session token | `session.token` | In clear, but useless alone: the cookie also needs a signature made with the server's secret |
| State and PKCE verifier of a connection being made | `verification` | In clear, for 10 minutes. Useless without the browser's signed cookie and the OAuth client secret |
| Names, emails, IP addresses, workflows, content of events | `user`, `session`, `workflows`, `trigger_events` | **In clear**, see [Limits](#limits) |

## Attack scenario

- **Start:** the attacker has a dump or a backup of the database, not the server nor its environment.
- **Target:** the tokens of the connected services.
- **Action:** read the tokens and use them. As a variant, with write access, change a stored token.
- **Impact without protection:** read the private repositories of every user (GitHub's `repo` scope
  also allows writing to them), send emails as them, edit their calendar, post in their channels.

## Reproduction

### Everything, automated

Real application and real PostgreSQL. GitHub and Discord are simulated, so no account is needed.
The test creates its own database and drops it at the end.

```sh
docker run -d --rm --name area-evidence -e POSTGRES_PASSWORD=area -p 55432:5432 postgres:19.0
pnpm install && pnpm --filter "server..." build
TEST_DATABASE_URL=postgres://postgres:area@localhost:55432/postgres \
  pnpm --filter server exec vitest run --reporter=verbose src/auth/adapters/postgres/encryption-at-rest.test.ts
docker stop area-evidence
```

| Test | What it shows |
| --- | --- |
| before: without encryption, a dump gives the tokens | The same code with encryption off: the tokens and the webhook are readable in the rows |
| after: the same connections leave only ciphertext in a dump | GitHub connected through the whole OAuth exchange, Discord through the API: no clear value left, nor the key |
| a full run uses the tokens, and logs none of them | The run succeeds; its logs hold no token, in clear or encrypted |
| an altered byte is refused | The run stops, and nothing is sent |
| a new secret | Old values still open, are encrypted again, then the old secret is removed |
| a failed query does not log its values | Three queries made to fail, each through a different path to the logs |

### By hand, on the running stack

With `BETTER_AUTH_SECRET` in `.env` ([services.md](../services.md#1-the-env-file)) and
`pnpm stack` running. With Podman, write `podman compose`.

1. Sign in on <http://localhost:8081> and connect Discord with a made-up webhook, such as
   `https://discord.com/api/webhooks/1/demo-token`: the server only checks its form.
2. Read the dump. The webhook is not in it, its ciphertext is:

   ```sh
   docker compose exec -T db pg_dump -U area area > /tmp/dump.sql
   grep -c demo-token /tmp/dump.sql                     # 0
   grep -A1 'COPY public.service_secret' /tmp/dump.sql  # ... discord v2:-:CjRbX169D32H...
   ```

   With GitHub or Google connected: `SELECT provider_id, access_token, id_token FROM account;`.
3. Check that every stored secret can be read:

   ```sh
   docker compose exec api node dist/reencrypt-secrets.js
   ```

4. Alter one byte, then run the check again. It names the row and exits with 1:

   ```sh
   docker compose exec db psql -U area -c "UPDATE service_secret SET secret = overlay(secret placing
     (CASE substr(secret, 30, 1) WHEN 'A' THEN 'B' ELSE 'A' END) from 30 for 1)"
   docker compose exec api node dist/reencrypt-secrets.js
   ```

   A workflow that uses it fails with "The discord connection could not be read". Connecting Discord
   again repairs it.
5. After a full run, search the logs. Nothing is found:

   ```sh
   docker compose logs | grep -E 'demo-token|gh[opsu]_|ya29\.|v2:[0-9-]+:'
   ```

## Observed evidence

On 2026-12-25, on a separate stack built from this branch:

```text
$ grep -c demo-token dump.sql
0
$ grep -A1 'COPY public.service_secret' dump.sql
COPY public.service_secret (user_id, service, secret, created_at) FROM stdin;
q8P2...  discord  v2:-:CjRbX169D32HuMD0cGXmPyfMy4rJ/Cqd0MbKj+xx9xum8kGT9GMZ...

after one byte was changed:
1 secrets checked, 0 encrypted again with the current secret
Cannot be decrypted (altered, or its secret is missing): discord secret of user q8P2...

after BETTER_AUTH_SECRETS=2:... was added:
1 secrets checked, 1 encrypted again with the current secret
Every secret uses the current one: the older ones can be removed from the configuration
```

The six automated tests passed the same day. To check that they prove something, we removed
each protection in turn (encryption, form check, ID token removal, each log filter): each time a
test failed. Without the form check, the altered GitHub token was accepted and handed to the workflow.

## Protection

| Mechanism | Where |
| --- | --- |
| OAuth tokens encrypted with an authenticated cipher | `encryptOAuthTokens`, `server/src/auth/create-better-auth.ts` |
| Webhooks encrypted with an authenticated cipher, bound to their user and service: a value copied to another user's row is refused | `server/src/auth/secret-box.ts` |
| A stored token that is not in its encrypted form is refused | `server/src/auth/oauth-token.ts` |
| ID tokens not kept | `databaseHooks` in `create-better-auth.ts`, migration `0004_drop_id_tokens.sql` |
| The values of a failed SQL query are hidden in the logs | `server/src/shared/logging/` |
| The authorization codes of GitHub and Google are not in the access log | `web/nginx.conf` |

**Why the form check.** Better Auth guesses whether a stored token is encrypted: anything that is not
hexadecimal is taken for a token in clear and used as it is. One byte changed to a `z` was thus
never decrypted, so never detected: the altered value went to GitHub.

**Why hide the values of failed queries.** Drizzle quotes them in its error messages. If PostgreSQL
failed while a connection was being saved, the encrypted token ended up in the logs.

## The key

- It comes from the environment only, `BETTER_AUTH_SECRET`: 32 characters at least, made with
  `openssl rand -base64 32`. It is in `.env`, which git ignores, and Compose gives it to the `api`
  container ([services.md](../services.md#1-the-env-file)).
- It is not in the source, the images nor the database. Without it the server draws a random one at each
  start, and says so in its logs: the connections are then lost at the next restart. There is no
  default value, even in development.
- Each cipher derives its own key from it: SHA-256 for Better Auth, HKDF-SHA256 for `SecretBox`.
- Keep a copy of it apart from the database backups. Without it, a restored backup has no
  usable connection; with it, a stolen backup is readable.

## Key rotation

Each encrypted value carries the version of its secret. The server encrypts with the first secret of
`BETTER_AUTH_SECRETS` and still decrypts with the others, and with `BETTER_AUTH_SECRET` for the
values that have no version.

1. In `.env`, **keep** `BETTER_AUTH_SECRET` and add the new secret with a version number:

   ```sh
   echo "BETTER_AUTH_SECRETS=2:$(openssl rand -base64 32)" >> .env
   ```

2. Recreate the server: `docker compose up -d --force-recreate api`. New values use version 2, the old ones still
   work. Everyone must sign in again, because the secret also signs the sessions. A
   connection being made at that moment must be started again.
3. Encrypt the existing values again. The server can keep running, and the command can be repeated:

   ```sh
   docker compose exec api node dist/reencrypt-secrets.js
   ```

   Outside containers: `pnpm --filter server secrets:reencrypt`, after a build.
4. Once it ends with "Every secret uses the current one", remove `BETTER_AUTH_SECRET` from
   `.env` and recreate the server again. If it names values it cannot decrypt, those users must connect the
   service again; the old secret would not help if they were altered.

Next time, put the new one first, `BETTER_AUTH_SECRETS=3:<new>,2:<old>`, and remove `2:<old>` at step 4.

**What happens to data encrypted with the previous key?** It stays readable as long as that key is
configured, and step 3 moves it to the new one. Step 3 is needed: a GitHub token is only written
once, so it would otherwise keep the old key forever. If the old key is removed too early, nothing is
lost: put it back.

**After a leak**, rotation is not enough. Whoever has both the old key and an old dump can still read
the tokens in it. Rotate, then revoke them: reset the client secret and "Revoke all user tokens" on the
GitHub OAuth app, ask users to remove the app from their Google account, delete the Discord webhooks.

## Verification

The attack is run again by the automated tests, in `ci/server` on every pull request, and by hand with the steps
above. The first test reads the tokens in the rows, which shows that the search finds them when they are there;
the second does the same search on the protected product and finds none.

## Limits

- **The server itself.** Whoever controls the `api` container, or reads its environment, has the key and the
  tokens. Encryption at rest protects the database and its backups, not a running server.
- **Personal data stays in clear:** names, emails, IP addresses, workflows, and the content of the events
  (pull request titles, for example). The criteria only cover tokens.
- **Someone who can write in the database** can delete a token or put back an older one. They can also
  copy an encrypted OAuth token to another account's row: Better Auth does not bind a token to its row, only
  `SecretBox` does.
- **Old copies.** Backups made before a rotation still need the old key, and still open with it. PostgreSQL also
  keeps replaced rows in its files until `VACUUM`; `pg_dump` does not show them.
- **One secret** signs the sessions and encrypts the tokens, so replacing it signs everyone out.
- **Logs.** The error log of nginx may still quote a whole request, with an authorization code, when
  the `api` is down. The code works once, within minutes, and needs the OAuth client secret.
