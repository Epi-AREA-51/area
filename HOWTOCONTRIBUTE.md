# How to contribute

## Layout

| Folder | Content |
| --- | --- |
| `server/` | application server |
| `web/` | web client (React + Vite) |
| `mobile/` | Android client (React Native + Expo) |
| `shared/` | code used by both clients: API types, translations |
| `docs/` | technical documentation, `docs/adr/` for decisions |
| `decision/` | tech selection recommendation and matrix |
| `poc/` | throwaway spike code, never imported by the product |

A folder is created by the first pull request that puts code in it.

## Branches

`main` only receives pull requests. Name a branch `<type>/<issue>-<topic>`, for example
`feat/21-validate-workflow` or `fix/28-duplicate-events`.

## Commits

[Conventional Commits](https://www.conventionalcommits.org/): `<type>(<scope>): <summary>`.

- Types: `feat`, `fix`, `docs`, `test`, `refactor`, `chore`.
- Scopes: `server`, `web`, `mobile`, `shared`, `docs`, `poc`. Leave it out if the change spans
  several.
- Summary in the imperative, lower case, no final period: `feat(server): validate workflow structure on save`.
- One change per commit. Commit as yourself: the history is used to assess each member's work.

## Pull requests

- Link the issue with `Closes #N` in the description.
- One approval from another member before merging. The author merges.
- Squash and merge, with the pull request title written as a commit message (the squash commit
  takes it). Delete the branch after the merge.
- Never force-push to `main`.
