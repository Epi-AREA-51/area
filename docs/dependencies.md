# Dependencies

Every dependency the product builds or runs with, why it is there, and how it is updated. A pull
request that adds, removes or upgrades one updates this file in the same commit.

Versions checked on 2026-12-09.

## Toolchain and images

Image tags are pinned to the patch version, so a build only changes when this repository does.

| What | Version | Used by | Why | License |
| --- | --- | --- | --- | --- |
| Node.js (`node:*-slim`) | 26.14.0 | `server`, `web` build | Current LTS. Debian slim rather than Alpine: native modules get glibc | MIT |
| pnpm | 12.28.0 | all | Workspace package manager, pinned by `packageManager` in `package.json` | MIT |
| corepack | 0.37.0 | all images | Installs the pnpm version from `packageManager`. Node 25 and later no longer ship it | MIT |
| PostgreSQL (`postgres`) | 19.0 | `db` | Only database ([ADR 0001](adr/0001-postgresql-for-persistence.md)) | PostgreSQL |
| nginx (`nginxinc/nginx-unprivileged`) | 1.31.7-alpine | `web` | Serves the built client, `/api` and the APK, as a non-root user | BSD-2-Clause |
| `reactnativecommunity/react-native-android` | v22.0 | `mobile` build | Android SDK 37, JDK 17 and Node 22 to build the APK without an Expo account | MIT |
| Android NDK | read from React Native | `mobile` build | Installed in its own layer so a code change does not download it again | Apache-2.0 |
| Alpine (`alpine`) | 3.25.0 | `mobile` | Smallest image able to copy the APK into the shared volume | per package |

## Server (`server/`)

| Package | Range | Kind | Why | License |
| --- | --- | --- | --- | --- |
| `@nestjs/core`, `@nestjs/common` | ^12.6.3 | runtime | Framework: modules and dependency injection ([backend benchmark](adr/benchmark-technique-backend.md)) | MIT |
| `@nestjs/platform-express` | ^12.6.3 | runtime | HTTP adapter used by NestJS, the one the spike ran on | MIT |
| `reflect-metadata` | ^0.2.2 | runtime | Peer of NestJS: reads decorator metadata for dependency injection | Apache-2.0 |
| `rxjs` | ^7.8.2 | runtime | Peer of NestJS: interceptors and streams | Apache-2.0 |
| `typescript` | ~7.0.2 | build | Compiler | Apache-2.0 |
| `@types/node` | ^26.6.11 | build | Node.js types, same major as the runtime | MIT |

## Web client (`web/`)

| Package | Range | Kind | Why | License |
| --- | --- | --- | --- | --- |
| `react`, `react-dom` | ^19.3.1 | runtime | UI library ([ADR 0002](adr/0002-react-and-expo-for-clients.md)) | MIT |
| `vite` | ^8.4.2 | build | Dev server and production bundler | MIT |
| `@vitejs/plugin-react` | ^6.3.1 | build | JSX and fast refresh for Vite | MIT |
| `typescript` | ~7.0.2 | build | Type checking before the build | Apache-2.0 |
| `@types/react`, `@types/react-dom` | ^19.3.3, ^19.3.0 | build | React types | MIT |

## Android client (`mobile/`)

| Package | Range | Kind | Why | License |
| --- | --- | --- | --- | --- |
| `expo` | ~58.1.1 | runtime | SDK, native project generation and the APK build ([ADR 0002](adr/0002-react-and-expo-for-clients.md)) | MIT |
| `react-native` | 0.88.1 | runtime | Native UI. Exact version set by Expo SDK 58 | MIT |
| `react` | 19.3.0 | runtime | Exact version set by Expo SDK 58, one patch behind the web client | MIT |
| `typescript` | ~7.0.2 | build | Type checking | Apache-2.0 |
| `@types/react` | ~19.3.3 | build | React types | MIT |

## Version policy

- `pnpm-lock.yaml` is the source of truth. Images install with `--frozen-lockfile`, so the build
  fails instead of resolving a different version.
- Ranges in `package.json` are `^` for libraries, `~` for TypeScript (its minor versions can break
  the build) and exact for what Expo pins.
- pnpm refuses a version published less than a day ago (`minimumReleaseAge`), which keeps a
  hijacked release out of the lockfile. This is why `expo` is still 58.1.1 and not 58.1.2,
  published on 2026-12-08 at 23:56 UTC.
- Transitive licenses: 455 production packages, all permissive or file-level copyleft (MPL-2.0).
  Check with `pnpm licenses list -r --prod`.

## Updating

1. `pnpm outdated -r` lists what is behind. In `mobile/`, run `pnpm exec expo install --fix`
   instead: Expo decides the versions of `react` and `react-native`.
2. `pnpm --filter <folder> update --latest <package>`, then build and run the stack.
3. Image tags: compare with the registry, change the tag in the Dockerfile or `compose.yaml`, and
   rebuild without cache (`docker compose build --no-cache`).
4. Update the tables above in the same commit.
