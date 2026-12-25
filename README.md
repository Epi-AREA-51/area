# AREA

Automation platform: an application server, a web client and an Android client.

## Run

Needs Docker Compose, or Podman with a compose provider (`podman compose`).
With Podman, use `pnpm stack` below, or add `--force-recreate`: `podman-compose` otherwise keeps
the old containers after a new build.

```sh
docker compose up --build
```

| What | Where |
| --- | --- |
| Application server | <http://localhost:8080>, health at `/health` |
| Web client | <http://localhost:8081>, which forwards `/api/*` to the server |
| Android APK | <http://localhost:8081/client.apk> |

For development, with Node.js 24 or later (26 like the CI) and pnpm (`corepack enable`), from the
root, on Linux, macOS or Windows:

| Command | What |
| --- | --- |
| `pnpm dev` | Server and web client on this machine, reloaded on change. Web on <http://localhost:5173>. Ctrl-C stops both |
| `pnpm stack` | Rebuilds what changed, APK included, and runs the containers, with Docker or Podman |
| `pnpm stack:down` | Stops the containers |

`pnpm dev` reads `server/.env` if it exists, then `server/dev.env`, which points `AUTH_PUBLIC_URL`
to Vite. Without `DATABASE_URL`, the server keeps its data in memory.

On first launch, the Android app asks for the server's address: `http://10.0.2.2:8080` from the
Android emulator, or `http://<your computer's address on the network>:8080` from a phone on the
same network. It checks the address before saving it.

The first build takes about 7 minutes, mostly for the APK. The `mobile` service copies the APK
for the web client to serve, then exits. The other services keep running.

Settings, read from the environment or from a `.env` file at the root:

| Variable | Default |
| --- | --- |
| `SERVER_PORT` | `8080` |
| `WEB_PORT` | `8081` |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | `area` |
| `BETTER_AUTH_SECRET` | None: a new one at each start, so a restart signs everyone out and loses the service connections |
| `BETTER_AUTH_SECRETS` | None. Replaces the secret without losing the connections: [key rotation](docs/security/SEC-CRYPTO.md#key-rotation) |
| `AUTH_PUBLIC_URL` | `http://localhost:8081`: set it when you change `WEB_PORT` |
| `AUTH_TRUSTED_ORIGINS` | None |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | None: GitHub is unavailable |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | None: Gmail and Google Calendar are unavailable |
| `TRIGGER_POLL_SECONDS` | `60`, `0` turns the hooks off |

The database is only reachable from inside the stack. Set your own password outside local use.

Beyond a quick try, set `BETTER_AUTH_SECRET` (`openssl rand -base64 32`): it signs the sessions and
encrypts the service connections. Keep a copy outside the server: a database backup is useless without it. `.env` is ignored by git: never commit it.

To connect GitHub, Gmail and Google Calendar, create their OAuth clients once for the whole installation; Discord
needs none. [docs/services.md](docs/services.md) gives every step (GitHub, Google Cloud, Discord
webhook), then how to run a first workflow from the web client, and what to do when it does not
work.
