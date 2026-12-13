# Continuous integration (#42, #132)

The team has no admin rights on the Epitech repository, so the checks run on a mirror the team
owns: <https://github.com/Epi-AREA-51/area>. The Epitech repository stays the only source: nobody pushes to the mirror.

## How it works

```
Epitech repository ──(every 5 min: Mirror workflow)──▶ mirror ──(push)──▶ CI workflow
        ▲                                                                     │
        └──────────── commit statuses ci/server, ci/web, ci/mobile ───────────┘
```

1. **Mirror** (`.github/workflows/mirror.yml`) runs on the mirror every 5 minutes. It clones the
   Epitech repository and pushes every branch and tag to the mirror, with `--prune` so deleted
   branches disappear too. Commits keep their hashes.
2. The push triggers **CI** (`.github/workflows/ci.yml`) on the mirror for each updated branch.
   Three jobs run in parallel: `server` and `web` (oxlint, Vitest, build) and `mobile`
   (`dart format`, `flutter analyze`, `flutter test`, release APK).
3. Each job marks its status `pending` on the Epitech commit when it starts, then `success`,
   `failure` or `error` when it ends (`.github/actions/commit-status`). The status shows on every
   Epitech pull request whose head is that commit, and **Details** links to the run on the mirror.

Both workflows run only where `SOURCE_REPOSITORY` is set. In the Epitech repository they are also
disabled, so they leave no skipped runs or checks there:

```sh
gh workflow disable CI --repo EpitechPGE3-2026/G-YEP-500-PAR-5-1-area-21
gh workflow disable Mirror --repo EpitechPGE3-2026/G-YEP-500-PAR-5-1-area-21
```

## Credentials

| Name | Kind, on the mirror | What it allows | Created by |
| --- | --- | --- | --- |
| `SOURCE_REPOSITORY` | Variable | `EpitechPGE3-2026/G-YEP-500-PAR-5-1-area-21` | Anyone with admin on the mirror |
| `SOURCE_TOKEN` | Secret | Read the Epitech repository, write its commit statuses | A member with write access to the Epitech repository |
| `MIRROR_DEPLOY_KEY` | Secret, with its public half as a write deploy key | Push to the mirror, workflow files included | Anyone with admin on the mirror |

`SOURCE_TOKEN` is a fine-grained personal access token: resource owner `EpitechPGE3-2026`, only
the AREA repository, permissions **Contents: read** and **Commit statuses: write**, expiring after
the last milestone. If the organization refuses fine-grained tokens, use a classic token with the
`repo` scope. The statuses then appear as posted by that member.

A push made with the workflow's own `GITHUB_TOKEN` would not start the CI, and cannot change
workflow files. That is why the mirror is pushed with a deploy key.

## One-time setup

From a clone of the Epitech repository, with `gh` logged in as an owner of the team organization.
`MIRROR` is the mirror, as `owner/name`.

1. Create the mirror, public and empty, and seed it with `dev`, which holds the workflows. This
   is the only manual push; the first sync brings every other branch and tag:

   ```sh
   gh repo create "$MIRROR" --public --description "CI mirror of the AREA Epitech repository"
   git fetch origin && git push "git@github.com:$MIRROR.git" origin/dev:refs/heads/dev
   ```

2. Give it the deploy key, then delete the local copy:

   ```sh
   ssh-keygen -t ed25519 -N '' -C mirror -f mirror_key
   gh repo deploy-key add mirror_key.pub --repo "$MIRROR" --allow-write --title mirror
   gh secret set MIRROR_DEPLOY_KEY --repo "$MIRROR" < mirror_key
   rm mirror_key mirror_key.pub
   ```

3. Add the source repository and its token (`gh secret set` asks for the token):

   ```sh
   gh variable set SOURCE_REPOSITORY --repo "$MIRROR" --body EpitechPGE3-2026/G-YEP-500-PAR-5-1-area-21
   gh secret set SOURCE_TOKEN --repo "$MIRROR"
   ```

4. Run the first sync and watch it:

   ```sh
   gh workflow run Mirror --repo "$MIRROR"
   gh run watch --repo "$MIRROR"
   ```

5. Add every member to the organization with write access to the mirror, so all of them can read
   the logs and re-run jobs.
6. Once the workflows are on the Epitech `dev`, make it the mirror's default branch, which runs
   the schedule (`gh repo edit "$MIRROR" --default-branch dev`), and disable both workflows in the Epitech
   repository (see above).

## Maintenance

| Situation | What to do |
| --- | --- |
| A change needs checking now | `gh workflow run Mirror --repo "$MIRROR"` |
| A job failed for a reason outside the code | Re-run it from **Details**, or `gh run rerun <id> --failed --repo "$MIRROR"` |
| Statuses stop appearing | `SOURCE_TOKEN` expired or its owner lost access: create a new one and run `gh secret set SOURCE_TOKEN` again |
| The Mirror workflow fails on push | Replace the deploy key (step 2) |
| Flutter or Node changes version | Change it in the Dockerfile: CI reads Flutter's version from `mobile/Dockerfile`, Node's is in `ci.yml` |

## Limits

- **Delay:** GitHub starts scheduled workflows late under load, so a push can wait 5 to 15
  minutes, sometimes more, before its checks start. `gh workflow run Mirror` skips the wait.
- **Public code:** the mirror is public, so the project code is readable by anyone. Its Actions
  minutes are free.
- **Secrets and branches:** every branch pushed to the Epitech repository runs its own version of
  the workflows on the mirror, with the mirror's secrets. Anyone who can push to the Epitech
  repository can read them. That is why `SOURCE_TOKEN` only reads code and writes statuses.
- **No enforcement:** without admin rights on the Epitech repository, a red status cannot block a
  merge. The rule in `HOWTOCONTRIBUTE.md` does.
