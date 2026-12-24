# How to contribute

## Layout

| Folder | Content |
| --- | --- |
| `server/` | application server |
| `packages/plugin-sdk/` | interface between the server and its plugins |
| `plugins/` | one package per service, giving its node types ([Add a plugin](#add-a-plugin)) |
| `web/` | web client (React + Vite) |
| `mobile/` | Android client (Flutter) |
| `shared/` | files used by more than one app |
| `docs/` | technical documentation, `docs/adr/` for decisions |
| `decision/` | tech selection recommendation and matrix |
| `poc/` | throwaway spike code, never imported by the product |

A folder is created by the first pull request that puts code in it.

## Workspace

`server/`, `web/`, `packages/` (the plugin SDK) and `plugins/` are one pnpm workspace. Run `corepack enable` once, then `pnpm install` at
the root: `packageManager` in `package.json` fixes the pnpm version and `pnpm-lock.yaml` every
dependency version. To run the whole product, see the [README](README.md).

`mobile/` is a Flutter project. Install the Flutter version set by `FLUTTER` in
`mobile/Dockerfile`, then run `flutter pub get` in `mobile/`. How to run it against the stack:
[mobile/README.md](mobile/README.md).

The API is described in `server/openapi.json`, which `pnpm --filter server openapi` writes from
the server code. Both clients follow it; the server serves it at `/openapi.json`, and Swagger UI at
`/docs`. How it is produced and checked, and what to do when an endpoint changes:
[docs/api-contract.md](docs/api-contract.md).

- Add a dependency with `pnpm --filter <folder> add <package>`, or `flutter pub add <package>` in
  `mobile/`. Say why in [docs/dependencies.md](docs/dependencies.md), in the same commit.
- pnpm refuses a package published less than a day ago. Wait, or take the previous version.
- A new workspace folder, such as `shared/`, is listed in `pnpm-workspace.yaml` and copied by the
  Dockerfile of each app that uses it.
- The web client calls the server under `/api`. In the stack nginx forwards it, and
  `pnpm --filter web dev` forwards it to `localhost:8080`.
- `docker compose build --build-arg ABIS=android-arm64 mobile` builds the APK for phones only,
  which is faster than the default that also covers the x86_64 emulator.

## Add a plugin

A plugin is a pnpm package in `plugins/` that gives one service its node types: triggers,
conditions and actions. It depends only on `@area/plugin-sdk` ([packages/plugin-sdk](packages/plugin-sdk/README.md)),
so it cannot import the server, and the engine does not change.

1. **Create the package** `plugins/<service>/` by copying `plugins/logic/` without its `dist/` and
   `node_modules/` folders:

   ```sh
   mkdir -p plugins/<service> && cp -r plugins/logic/package.json plugins/logic/tsconfig.json plugins/logic/src plugins/<service>/
   ```

   - `package.json`: rename it `@area/plugin-<service>`; keep `@area/plugin-sdk` (`workspace:*`) as its
     only dependency.
   - `src/index.ts`: export the plugin, built with `definePlugin`:

   ```ts
   import { definePlugin } from "@area/plugin-sdk";

   export const textPlugin = definePlugin({
       service: "text",
       nodeTypes: [
           {
               key: "text.uppercase",
               kind: "action",
               params: ["text"],
               publishes: ["text"],
               description: { fr: "Met le texte en majuscules", en: "Turns the text to upper case" },
               async execute(_ctx, params) {
                   return { outputs: { text: (params.text ?? "").toUpperCase() } };
               },
           },
       ],
   });
   ```

   The fields and their rules are in the [SDK README](packages/plugin-sdk/README.md). Call another
   service with `requestJson`, which sets the timeout and gives clear errors. A trigger
   (`kind: "trigger"`) also needs `poll(ctx, params, since)`, which returns its new events. A node
   that needs the user's token or webhook sets `credential: true` and reads it with
   `requireCredential`, as Discord and Gmail do: the workflow runner fills it. Never take a token or
   a webhook as a parameter.

   If a parameter has a format, add `validate`, which returns the names of the invalid ones: the
   workflow is then refused on save instead of failing when it runs.

   ```ts
   validate: (params) => (/^\d+$/.test(params.count ?? "") ? [] : ["count"]),
   ```
2. **Register it** in `server/src/plugins.ts`: import it and add it to the list `plugins()` returns.
   Then add the package to the server, which updates `server/package.json` and `pnpm-lock.yaml`:

   ```sh
   pnpm --filter server add "@area/plugin-<service>@workspace:*"
   ```

3. **Check it:** `pnpm -r build && pnpm --filter server lint && pnpm --filter server test`, plus the
   plugin's own tests if it has a `test` script (`pnpm --filter @area/plugin-<service> test`), then start
   the server. A plugin that breaks a rule stops the startup with `Plugins refused at startup:` and
   one line per problem. Once started, `GET /about.json` lists its node types, and
   `POST /workflows` accepts its keys and checks their parameters, kinds and published keys. The Dockerfile and the CI build every package the server
   depends on before the server: nothing to change there.
4. **Document it** in [docs/catalogue.md](docs/catalogue.md) if users are offered the component.

## Branches

| Branch | Holds | Receives |
| --- | --- | --- |
| `main` | What is delivered at each milestone | Pull requests from `dev` only |
| `dev` | Integrated work, the base of every branch | Pull requests from work branches |
| `<type>/<issue>-<topic>` | One change, e.g. `feat/21-validate-workflow` | Your commits |

Start every branch from an up-to-date `dev`, and open its pull request against `dev`. GitHub
proposes `main` by default: pick `dev`, or use `gh pr create --base dev`.

## Commits

[Conventional Commits](https://www.conventionalcommits.org/): `<type>(<scope>): <summary>`.

- Types: `feat`, `fix`, `docs`, `test`, `refactor`, `chore`.
- Scopes: `server`, `web`, `mobile`, `shared`, `docs`, `poc`. Leave it out if the change spans
  several.
- Summary in the imperative, lower case, no final period: `feat(server): validate workflow structure on save`.
- One change per commit. Commit as yourself: the history is used to assess each member's work.

## Checks

Every push runs the CI: lint, tests and build of `server`, `web` and `mobile`, and the tests of the
workspace packages each app uses (the plugin SDK, the plugins). The team has no
admin rights on the Epitech repository, so the workflows run on a public mirror the team owns,
<https://github.com/Epi-AREA-51/area>. It copies every branch and tag from the Epitech repository, usually within 5 to 15
minutes of a push. The results come back to the Epitech commit as three statuses, `ci/server`,
`ci/web` and `ci/mobile`, shown on the pull request. **Details** opens the log on the mirror.

- A pull request with a red or missing status is not merged. The reviewer checks the three
  statuses before approving.
- Never push to the mirror: each sync overwrites it with the Epitech repository.
- Run the same checks before pushing, from the root:

  ```sh
  pnpm -r lint && pnpm -r test && pnpm -r build
  (cd mobile && dart format --output=none --set-exit-if-changed lib test && flutter analyze && flutter test)
  ```

- Lint rules: `server/.oxlintrc.json`, `web/.oxlintrc.json`, `mobile/analysis_options.yaml`.
  Tests: `*.test.ts` and `*.test.tsx` next to the code they test, and `mobile/test/`.
- How the mirror is set up and maintained: [docs/ci.md](docs/ci.md).

## Pull requests

- Link the issue with `Closes #N` in the description. GitHub closes it when the change reaches
  `main`, through the next `dev` → `main` pull request.
- One approval from another member before merging, with the three checks green. The author merges.
- Into `dev`: squash and merge, with the pull request title written as a commit message (the
  squash commit takes it). Delete the branch after the merge.
- `dev` into `main`: **create a merge commit**, never squash, so both branches keep the same
  history. Opened before each milestone delivery, or when the team decides.
- Never push or force-push to `dev` or `main`.
