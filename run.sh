#!/usr/bin/env bash
# Starts AREA for development, from the repository root.
#
#   ./run.sh               server + web client on this machine, reloaded on change
#   ./run.sh stack         db, server and web client in containers (no APK)
#   ./run.sh stack --mobile  the same, plus the Android APK (about 7 minutes)
#   ./run.sh down          stops the containers
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")"

die() {
	echo "run.sh: $*" >&2
	exit 1
}

compose() {
	if command -v docker >/dev/null && docker compose version >/dev/null 2>&1; then
		docker compose "$@"
	elif command -v podman >/dev/null; then
		podman compose "$@"
	else
		die "needs Docker Compose or Podman with a compose provider"
	fi
}

# Without pnpm or corepack, runs the version pinned in package.json through npx.
pnpm_cmd() {
	if command -v pnpm >/dev/null; then
		pnpm "$@"
	elif command -v corepack >/dev/null; then
		COREPACK_ENABLE_DOWNLOAD_PROMPT=0 corepack pnpm "$@"
	else
		npx --yes "$(node -p 'require("./package.json").packageManager')" "$@"
	fi
}

local_dev() {
	command -v node >/dev/null || die "needs Node.js, or use './run.sh stack'"
	# Installs only when the lockfile changed since the last install.
	if [[ ! -f node_modules/.modules.yaml || pnpm-lock.yaml -nt node_modules/.modules.yaml ]]; then
		echo "==> Installing dependencies"
		pnpm_cmd install --frozen-lockfile
	fi

	# Stop every child process on exit, Ctrl-C included.
	trap 'trap - EXIT INT TERM; kill 0 2>/dev/null' EXIT INT TERM

	echo "==> Building the server and the packages it uses"
	pnpm_cmd --filter "server^..." build
	(cd server && node_modules/.bin/tsc -p tsconfig.build.json)

	(cd server && node_modules/.bin/tsc -p tsconfig.build.json --watch --preserveWatchOutput) &
	(cd server && PORT=8080 node --watch dist/main.js) &
	(cd web && node_modules/.bin/vite) &

	echo "==> Server: http://localhost:8080  Web: http://localhost:5173  (Ctrl-C to stop)"
	# Stop everything as soon as one of them exits.
	wait -n
}

case "${1:-}" in
"") local_dev ;;
stack)
	services=(db api web)
	[[ "${2:-}" == "--mobile" ]] && services+=(mobile)
	compose up --build "${services[@]}"
	;;
down) compose down ;;
-h | --help) sed -n '2,7p' "$0" | sed 's/^# \{0,1\}//' ;;
*) die "unknown command '$1' (see ./run.sh --help)" ;;
esac
