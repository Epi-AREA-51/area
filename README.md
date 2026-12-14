# AREA

Automation platform: an application server, a web client and an Android client.

## Run

Needs Docker Compose, or Podman with a compose provider (`podman compose`).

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
| `pnpm stack` | The containers, without the APK, with Docker or Podman |
| `pnpm stack:mobile` | The containers, with the APK |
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
| `BETTER_AUTH_SECRET` | None: a new one at each start, so a restart signs everyone out and loses the Discord webhooks |
| `AUTH_PUBLIC_URL` | `http://localhost:8081`: set it when you change `WEB_PORT` |
| `AUTH_TRUSTED_ORIGINS` | None |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | None: GitHub is unavailable |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | None: Gmail is unavailable |
| `TRIGGER_POLL_SECONDS` | `60`, `0` turns the hooks off |

The database is only reachable from inside the stack. Set your own password outside local use.

Beyond a quick try, set `BETTER_AUTH_SECRET` (`openssl rand -base64 32`): it signs the sessions and
encrypts the service connections. `.env` is ignored by git: never commit it.

To connect GitHub and Gmail, create their OAuth clients once for the whole installation. The
callback URL is `<AUTH_PUBLIC_URL>/api/auth/callback/<service>`, so
`http://localhost:8081/api/auth/callback/github` with the default settings:

- GitHub: Settings > Developer settings > OAuth Apps > New OAuth App. A GitHub OAuth app has one
  callback URL: use a second app for `pnpm dev` (`http://localhost:5173`).
- Google: in the Google Cloud console, enable the Gmail API, set up the OAuth consent screen and add
  the test users (only they can connect while the app is in testing, and Google asks them to
  connect again after 7 days), then Credentials > OAuth client ID > Web application, with the
  redirect URI `.../api/auth/callback/google`.

Discord needs no client: each user pastes a channel webhook on the Services page.
