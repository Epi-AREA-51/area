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

The first build takes about 10 minutes, mostly for the APK. The `mobile` service copies the APK
for the web client to serve, then exits. The other services keep running.

Settings, read from the environment or from a `.env` file at the root:

| Variable | Default |
| --- | --- |
| `SERVER_PORT` | `8080` |
| `WEB_PORT` | `8081` |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | `area` |

The database is only reachable from inside the stack. Set your own password outside local use.
