# Weighted decision matrix

Lock the criteria and weights as a team before scoring. Weight 3: failing it breaks a subject
requirement. 2: it costs real work. 1: nice to have.

Each member copies this file to `decision/matrix-<name>.md` and scores every option from 1 to 5
alone. Total = sum of weight x score. Any criterion where two members differ by more than 2
points goes in the last section.

## Persistence

| Criterion | Weight | PostgreSQL 18 | MongoDB 8 | SQLite 3 |
| --- | --- | --- | --- | --- |
| Atomic save of a workflow across tables | 3 | 5 | 2 | 4 |
| Cascade delete of a user (GDPR) | 3 | 5 | 1 | 2 |
| Several writers at once (API, hooks, workers) | 3 | 5 | 4 | 1 |
| Workers in their own containers | 2 | 5 | 5 | 1 |
| Auth and least privilege by default | 2 | 5 | 2 | 1 |
| Ease of running it in Compose and backing it up | 1 | 4 | 4 | 5 |
| **Total** (max 70) | | **69** | **39** | **30** |

## Front-end

| Criterion | Weight | React + Expo | Flutter |
| --- | --- | --- | --- |
| WCAG AA on the web (screen reader, zoom) | 3 | 5 | 2 |
| Android APK built in a container, no account | 3 | 4 | 5 |
| Same features on web and Android for little effort | 2 | 3 | 5 |
| Web security (strict CSP, no third-party hosts) | 2 | 5 | 2 |
| Builder libraries for the web | 2 | 5 | 2 |
| Page weight | 1 | 4 | 1 |
| **Total** (max 65) | | **57** | **40** |

## Divergences found

TODO, after everyone has scored.
