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

The database is only reachable from inside the stack. Set your own password outside local use.
