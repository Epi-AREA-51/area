# How to contribute

## Layout

| Folder | Content |
| --- | --- |
| `server/` | application server |
| `web/` | web client (React + Vite) |
| `mobile/` | Android client (Flutter) |
| `shared/` | files used by more than one app |
| `docs/` | technical documentation, `docs/adr/` for decisions |
| `decision/` | tech selection recommendation and matrix |
| `poc/` | throwaway spike code, never imported by the product |

A folder is created by the first pull request that puts code in it.

## Workspace

`server/` and `web/` are one pnpm workspace. Run `corepack enable` once, then `pnpm install` at
the root: `packageManager` in `package.json` fixes the pnpm version and `pnpm-lock.yaml` every
dependency version. To run the whole product, see the [README](README.md).

`mobile/` is a Flutter project. Install the Flutter version set by `FLUTTER` in
`mobile/Dockerfile`, then run `flutter pub get` in `mobile/`. How to run it against the stack:
[mobile/README.md](mobile/README.md).

The API is described in `server/openapi.json`, which `pnpm --filter server openapi` writes from
the server code. Both clients follow it; the server serves it at `/openapi.json`.

- Add a dependency with `pnpm --filter <folder> add <package>`, or `flutter pub add <package>` in
  `mobile/`. Say why in [docs/dependencies.md](docs/dependencies.md), in the same commit.
- pnpm refuses a package published less than a day ago. Wait, or take the previous version.
- A new workspace folder, such as `shared/`, is listed in `pnpm-workspace.yaml` and copied by the
  Dockerfile of each app that uses it.
- The web client calls the server under `/api`. In the stack nginx forwards it, and
  `pnpm --filter web dev` forwards it to `localhost:8080`.
- `docker compose build --build-arg ABIS=android-arm64 mobile` builds the APK for phones only,
  which is faster than the default that also covers the x86_64 emulator.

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

Every push runs the CI: lint, tests and build of `server`, `web` and `mobile`. The team has no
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
