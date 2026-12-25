# Dependencies

Every dependency the product builds or runs with, why it is there, and how it is updated. A pull
request that adds, removes or upgrades one updates this file in the same commit.

Versions checked on 2026-12-24.

## Toolchain and images

Image tags are pinned to the patch version, so a build only changes when this repository does.

| What | Version | Used by | Why | License |
| --- | --- | --- | --- | --- |
| Node.js (`node:*-slim`) | 26.15.1 | `server`, `web` build | Current LTS. Debian slim rather than Alpine: native modules get glibc | MIT |
| pnpm | 12.30.1 | `server`, `web` | Workspace package manager, pinned by `packageManager` in `package.json` | MIT |
| corepack | 0.37.0 | `server`, `web` build | Installs the pnpm version from `packageManager`. Node 25 and later no longer ship it | MIT |
| PostgreSQL (`postgres`) | 19.0 | `db` | Only database ([ADR 0001](adr/0001-postgresql-for-persistence.md)) | PostgreSQL |
| nginx (`nginxinc/nginx-unprivileged`) | 1.31.7-alpine | `web` | Serves the built client, `/api` and the APK, as a non-root user | BSD-2-Clause |
| Eclipse Temurin JDK (`eclipse-temurin:*-jdk-noble`) | 25.0.5.1_2 | `mobile` build | Runs Gradle. Current Java LTS | GPL-2.0 with Classpath Exception |
| Flutter SDK | 3.50.3 (Dart 3.14.3) | `mobile` build | Builds the APK ([ADR 0003](adr/0003-flutter-for-android.md)). No image ships this version, so the archive is downloaded and checked against its SHA-256 | BSD-3-Clause |
| Android command-line tools | 22.0 (build 15859902) | `mobile` build | `sdkmanager`, which installs the SDK parts below. Checked against its SHA-1. Not 24.0: from 23.0 on, `sdkmanager` downloads the unpinned latest Android CLI at each run and sends usage data | Android SDK License |
| Android SDK platform, build tools, NDK | read from Flutter (API 36, NDK 28.2) | `mobile` build | The versions Flutter's Gradle plugin asks for, installed in their own layer so a code change does not download them again | Android SDK License |
| Gradle, Android Gradle plugin, Kotlin | 9.5.0, 9.3.1, 2.4.20 | `mobile` build | Set in `mobile/android/`. The newest versions Flutter 3.50 supports, behind Gradle 9.9.4, AGP 9.5.3 and Kotlin 2.5.0 | Apache-2.0 |
| Alpine (`alpine`) | 3.25.0 | `mobile` | Smallest image able to copy the APK into the shared volume | per package |

## Server (`server/`)

| Package | Range | Kind | Why | License |
| --- | --- | --- | --- | --- |
| `@nestjs/core`, `@nestjs/common` | ^12.7.6 | runtime | Framework: modules and dependency injection ([backend benchmark](tech-selection/backend.md)) | MIT |
| `@nestjs/platform-express` | ^12.7.6 | runtime | HTTP adapter used by NestJS, the one the spike ran on | MIT |
| `reflect-metadata` | ^0.2.2 | runtime | Peer of NestJS: reads decorator metadata for dependency injection | Apache-2.0 |
| `rxjs` | ^7.8.2 | runtime | Peer of NestJS: interceptors and streams | Apache-2.0 |
| `@nestjs/swagger` | 12.2.0 | runtime | Builds the OpenAPI document from the `@Contract` decorators and serves `/docs` and `/openapi.json`. Its peer range stops at TypeScript 6 because of its compiler plugin, which the server does not use; the server compiles with TypeScript 7 | MIT |
| `zod` | 4.6.7 | runtime | Schemas of requests and responses: validates them and describes them in the OpenAPI document (Standard Schema) | MIT |
| `drizzle-orm` | ^0.45.4 | runtime | Typed SQL queries in the PostgreSQL adapters, and `migrate()`, which applies the migrations ([ADR 0001](adr/0001-postgresql-for-persistence.md)). Only the adapters import it | Apache-2.0 |
| `pg` | ^8.23.1 | runtime | PostgreSQL driver under Drizzle: connection pool, parameterised queries | MIT |
| `better-auth` | ^1.7.31 | runtime | Accounts (email and password) and the OAuth connections of the services: stores their tokens encrypted and refreshes them ([backend benchmark](tech-selection/backend.md#authentication-and-delegated-access)). Only `server/src/auth/` imports it. Its telemetry is turned off | MIT |
| `typescript` | ~7.1.2 | build | Compiler | Apache-2.0 |
| `@types/node` | ^26.6.12 | build | Node.js types, same major as the runtime | MIT |
| `oxlint` | ^1.99.0 | build | Linter with ESLint-compatible rules. ESLint's TypeScript support stops at TypeScript 6.0 | MIT |
| `oxlint-tsgolint` | ^7.1.2000 | build | Type-aware rules for oxlint, built on TypeScript 7 | MIT |
| `vitest` | ^5.1.2 | build | Test runner. Runs the NestJS decorators and their metadata, which `node --test` cannot strip | MIT |
| `drizzle-kit` | ^0.31.11 | build | `pnpm db:generate`: writes the numbered SQL migrations in `server/drizzle/` from the Drizzle schema | MIT |
| `@types/pg` | ^8.23.1 | build | Types of `pg` | MIT |

`@nestjs/swagger` brings `swagger-ui-dist`, which depends on `@scarf/scarf`, an install script that
sends usage data. `pnpm-workspace.yaml` refuses to run it (`allowBuilds`).²

`drizzle-kit` still depends on the abandoned `@esbuild-kit/core-utils`, which asks for a vulnerable
`esbuild` (GHSA-67mh-4wv8-2f99). `pnpm-workspace.yaml` replaces it with a fixed version
(`overrides`). Remove the override once `drizzle-kit` drops that package.

## Web client (`web/`)

| Package | Range | Kind | Why | License |
| --- | --- | --- | --- | --- |
| `react`, `react-dom` | ^19.3.1 | runtime | UI library ([ADR 0002](adr/0002-react-and-expo-for-clients.md)) | MIT |
| `react-router` | ^8.5.5 | runtime | Routes, with the locale as the first segment (`/fr/...`) | MIT |
| `use-intl` | ^4.16.2 | runtime | Translations in ICU format, typed keys | MIT |
| `@tanstack/react-query` | ^5.108.9 | runtime | Server data: cache, loading and error states | MIT |
| `openapi-fetch` | ^0.17.0 | runtime | API calls typed from the server's OpenAPI document | MIT |
| `react-hook-form`, `@hookform/resolvers`, `zod` | ^7.94.0, ^7.0.26, ^4.6.7 | runtime | Forms and their validation | MIT |
| `@xyflow/react` | ^13.1.0 | runtime | Workflow builder canvas | MIT |
| `radix-ui` | ^1.9.1 | runtime | Accessible primitives behind the shadcn components | MIT |
| `class-variance-authority`, `cn`, `tw-animate-css` | ^0.7.1, ^0.5.2, ^1.5.0 | runtime | Variants, class merging and animations of the shadcn components | Apache-2.0, MIT, MIT |
| `lucide-react` | ^1.96.0 | runtime | Icons | ISC |
| `sonner` | ^2.0.8 | runtime | Toast notifications | MIT |
| `next-themes` | ^0.4.6 | runtime | Light, dark and system theme. Works without Next.js | MIT |
| `vite`, `@vitejs/plugin-react` | ^8.4.5, ^6.4.0 | build | Dev server and production bundler | MIT |
| `tailwindcss`, `@tailwindcss/vite` | ^4.3.5 | build | Styles | MIT |
| `shadcn` | ^4.24.1 | build | CLI that adds components, and its base stylesheet imported at build time | MIT |
| `@typescript/native` (alias of `typescript`) | ~7.1.2 | build | `tsc`: type checking before the build | Apache-2.0 |
| `typescript` (alias of `@typescript/typescript6`) | ^6.0.2 | build | TypeScript 7 has no JavaScript API: `openapi-typescript` needs the 6.0 one. Remove when it supports 7 | Apache-2.0 |
| `@types/react`, `@types/react-dom`, `@types/node` | ^19.3.4, ^19.3.0, ^26.6.12 | build | Types | MIT |
| `openapi-typescript` | ^7.13.0 | build | Generates `src/lib/api/schema.d.ts` from `server/openapi.json` | MIT |
| `oxlint` | ^1.99.0 | build | Linter with ESLint-compatible rules, `jsx-a11y` included. ESLint's TypeScript support stops at TypeScript 6.0 | MIT |
| `oxlint-tsgolint` | ^7.1.2000 | build | Type-aware rules for oxlint, built on TypeScript 7 | MIT |
| `prettier`, `prettier-plugin-tailwindcss` | ^3.10.3, ^0.8.1 | build | Formatting, Tailwind class order | MIT |
| `vitest`, `jsdom` | ^5.1.2, ^31.3.0 | build | Unit tests, reusing the Vite configuration, in a simulated browser | MIT |
| `@testing-library/react`, `@testing-library/dom`, `@testing-library/jest-dom` | ^16.3.3, ^10.4.2, ^8.0.0 | build | Render components and query them as a user would | MIT |
| `@playwright/test`, `@axe-core/playwright` | ^1.66.1, ^4.14.1 | build | Browser tests and accessibility checks | Apache-2.0, MPL-2.0 |

## Android client (`mobile/`)

Dart packages, locked by `mobile/pubspec.lock`.

| Package | Range | Kind | Why | License |
| --- | --- | --- | --- | --- |
| `flutter` | Flutter SDK | runtime | UI framework ([ADR 0003](adr/0003-flutter-for-android.md)) | BSD-3-Clause |
| `material_ui` | ^1.13.0 | runtime | Material widgets, a package of their own that `flutter create` adds | BSD-3-Clause |
| `flutter_localizations` | Flutter SDK | runtime | French and English, with texts generated from `lib/l10n/*.arb` ([ADR 0006](adr/0006-server-address-in-the-android-client.md)) | BSD-3-Clause |
| `intl` | any | runtime | Required by the generated translations; the version is the one `flutter_localizations` pins | BSD-3-Clause |
| `http` | ^1.7.0 | runtime | Calls the server. `MockClient` tests the calls without a server | BSD-3-Clause |
| `shared_preferences` | ^2.5.6 | runtime | Keeps the server address across restarts (ADR 0006) | BSD-3-Clause |
| `flutter_secure_storage` | ^11.2.0 | runtime | Keeps the session cookie across restarts, encrypted with a key of the Android Keystore. The cookie is enough to act as the user, and the plain preferences are copied into the phone's backups | BSD-3-Clause |
| `flutter_test` | Flutter SDK | build | Widget tests | BSD-3-Clause |
| `flutter_lints` | ^6.0.0 | build | Rules for `flutter analyze` | BSD-3-Clause |
| `shared_preferences_platform_interface` | ^2.4.2 | build | In-memory preferences for tests, the way `shared_preferences` documents | BSD-3-Clause |

## Continuous integration (`.github/`)

Runs on Epitech's self-hosted runners ([docs/ci.md](ci.md)). Action versions are pinned to the release.

| What | Version | Why | License |
| --- | --- | --- | --- |
| Epitech runner (`self-hosted`) | Ubuntu 24.04, set by Epitech | The organization's own runners. The image can change without a commit here | n/a |
| `actions/checkout` | v7.0.1 | Checks out the commit under test | MIT |
| `actions/setup-node` | v7.2.0 | Node.js, same version as the images | MIT |
| `actions/cache` | v6.1.0 | Keeps the pnpm store between runs | MIT |
| `actions/setup-java` | v6.3.0 | JDK 25 for Gradle, and the Gradle cache. Azul Zulu build, not the image's Temurin, whose download API went offline after a security incident on 2026-12-24 | MIT |
| PostgreSQL service (`postgres`) | 19.0 | Real database for the server's adapter tests (`TEST_DATABASE_URL`), same version as `compose.yaml` | PostgreSQL |

Flutter and the Android command-line tools in CI are the versions and checksums set in
`mobile/Dockerfile`, so both builds always use the same ones.

## Version policy

- `pnpm-lock.yaml` and `mobile/pubspec.lock` are the source of truth. Images install with
  `--frozen-lockfile` and `--enforce-lockfile`, so the build fails instead of resolving a
  different version.
- Ranges are `^` for libraries and `~` for TypeScript, whose minor versions can break the build.
- pnpm refuses a version published less than a day ago (`minimumReleaseAge`), which keeps a
  hijacked release out of the lockfile.
- Downloads outside a package manager (Flutter, Android command-line tools) are pinned by version
  and checked against the checksum their publisher gives.

- Transitive licenses: 258 production npm packages, all permissive (MIT, ISC, BSD-3-Clause,
  Apache-2.0, 0BSD, and PSF-2.0 for `argparse`, brought by `@nestjs/swagger`). Check with `pnpm licenses list -r --prod`. The Dart packages are BSD-3-Clause.

## Updating

1. `pnpm outdated -r` lists what is behind, and `flutter pub outdated` in `mobile/`.
2. `pnpm --filter <folder> update --latest <package>`, or `flutter pub upgrade --major-versions`
   in `mobile/`, then build and run the stack.
3. Flutter: take the version and `sha256` of the latest stable release from
   <https://storage.googleapis.com/flutter_infra_release/releases/releases_linux.json>, set
   `FLUTTER` and `FLUTTER_SHA256` in `mobile/Dockerfile`, install the same version locally and
   run `flutter pub upgrade`. Gradle, AGP and Kotlin follow what `flutter create` generates for
   that version.
4. Image tags: compare with the registry, change the tag in the Dockerfile or `compose.yaml`, and
   rebuild without cache (`docker compose build --no-cache`).
5. Update the tables above in the same commit.
