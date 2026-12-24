# Continuous integration (#42, #132)

The checks run in this repository on every push, on Epitech's self-hosted runners.

## How it works

**CI** (`.github/workflows/ci.yml`) starts three jobs in parallel for each pushed branch. A new push
to the same branch cancels the run in progress.

| Check | What it runs |
| --- | --- |
| `ci/server` | oxlint, Vitest with a PostgreSQL service, build, and the tests of the workspace packages it uses |
| `ci/web` | oxlint, Vitest, build, and the tests of the workspace packages it uses |
| `ci/mobile` | `dart format`, `flutter analyze`, `flutter test`, release APK |

The checks show on every pull request whose head is the tested commit. **Details** opens the log.

## The runners

`runs-on: self-hosted` picks one of the runners Epitech provides for the organization. Each job gets
a new Ubuntu 24.04 machine with Docker and `sudo`, but few tools: unlike GitHub's own runners, it has
no Android SDK, so the mobile job installs it. A tool a job needs must be installed by the workflow.

Each runner has **3 GB of memory**, and freezes instead of failing when a job fills it. The release APK
does not fit with the default settings, so the mobile job limits Gradle's memory and compiles the
Dart code before Gradle packages the app, instead of both at once.

The mobile job caches Flutter, the Android SDK and Gradle's downloads and build outputs. The caches
only skip work whose inputs are the same: the Dart code is compiled on every run. They are renewed
when `mobile/Dockerfile`, `mobile/pubspec.lock` or a `.gradle.kts` file changes, and that run is
slower.

The workflow uses no secret.

## Maintenance

| Situation | What to do |
| --- | --- |
| A job failed for a reason outside the code | Re-run it from **Details**, or `gh run rerun <id> --failed` |
| No check appears on a push | Check that the workflow is enabled: `gh workflow list --all`, then `gh workflow enable CI` |
| A branch shows skipped checks | It started before the CI moved here: merge `dev` into it |
| "The self-hosted runner lost communication with the server" | The job probably filled the runner's memory. Do not keep re-running it: reproduce it locally with `podman run --memory=2650m` and make the job lighter |
| A cache looks broken | Delete it with `gh cache delete <key>`, or change the start of its key in `ci.yml`, then run again |
| Flutter, the Android tools or Node change version | Change it in the Dockerfile: CI reads Flutter and the Android tools from `mobile/Dockerfile`, Node's version is in `ci.yml` |

## Limits

- **No enforcement:** without admin rights on the repository, a red check cannot block a merge. The
  rule in `HOWTOCONTRIBUTE.md` does.
- **Merges are not tested in advance:** the checks run on the branch, not on its merge with `dev`. Two
  green pull requests can break `dev` together, so look at the run on `dev` after merging.
