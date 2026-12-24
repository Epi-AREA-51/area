# Web client

React 19 + Vite single-page app ([ADR 0002](../docs/adr/0002-react-and-expo-for-clients.md)). It
only calls the application server, under `/api`: no business logic lives here.

## Run

From the repository root, once: `corepack enable && pnpm install`.

```bash
pnpm --filter web dev          # http://localhost:5173, /api forwarded to localhost:8080
pnpm --filter web build        # type check + production build in web/dist
```

In the full stack (`docker compose up`), nginx serves the build on <http://localhost:8081>.

With `pnpm --filter web dev`, start the server with `AUTH_PUBLIC_URL=http://localhost:5173`
(`server/.env.example`). Its session cookie and its OAuth callbacks are tied to that origin.

## Checks

| Command                       | What                                                                                                                               |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm --filter web lint`      | oxlint, with type-aware and jsx-a11y accessibility rules                                                                           |
| `pnpm --filter web typecheck` | TypeScript, translation keys included                                                                                              |
| `pnpm --filter web test`      | Unit tests (Vitest, Testing Library)                                                                                               |
| `pnpm --filter web test:e2e`  | Browser tests and axe accessibility checks (Playwright). Once: `pnpm --filter web exec playwright install chromium firefox webkit` |
| `pnpm --filter web format`    | Prettier                                                                                                                           |

## Browsers

| Browser                          | Oldest version | Tested with (`test:e2e`) |
| -------------------------------- | -------------- | ------------------------ |
| Chrome, Edge, other Chromium     | 111            | Playwright's Chromium    |
| Firefox                          | 128            | Playwright's Firefox     |
| Safari on macOS, any iOS browser | 16.4           | Playwright's WebKit      |

- The oldest versions are those of [Tailwind CSS 4](https://tailwindcss.com/docs/compatibility).
  `build.target` in `vite.config.ts` compiles the syntax for them. The tests only run on the version
  of each engine that Playwright ships, not on the oldest ones.
- Every test runs on the three engines. For one only: `pnpm --filter web test:e2e --project=firefox`.
- A newer CSS feature is allowed if the page stays usable without it, such as the scroll animation
  under `@supports (animation-timeline: view())`.
- Playwright's WebKit is built for Ubuntu and Debian. On another Linux, run it in Playwright's
  container (same version as `@playwright/test`), against a build served on the host:

  ```bash
  pnpm --filter web build && pnpm --filter web preview --port 4173   # in another terminal
  podman run --rm --network host --ipc host --userns keep-id --security-opt label=disable \
    -e HOME=/tmp -e PLAYWRIGHT_BASE_URL=http://localhost:4173 -v "$PWD:$PWD" -w "$PWD/web" \
    mcr.microsoft.com/playwright:v1.66.0-noble \
    node node_modules/@playwright/test/cli.js test --project=webkit
  ```

## Layout

```
src/
  main.tsx, router.tsx   entry point and the route table
  routes/                one file per page or layout
  components/ui/         shadcn components (generated, then owned by us)
  components/layout/     header, navigation, skip link, page title
  features/<feature>/    components, schemas and hooks of one feature (auth, builder…)
  i18n/                  locales, locale-aware Link and router, messages/fr.json and en.json
  lib/api/               typed API client and the generated schema.d.ts
e2e/                     Playwright tests
```

## Conventions

- **Routes**: every page is under `/fr/...` or `/en/...`. A path without a locale is sent to the
  browser's language, French by default. Use `Link` and `useRouter` from `@/i18n/navigation`, not
  the ones from `react-router`, so the locale is kept.
- **Texts**: every visible text goes in `src/i18n/messages/fr.json` and `en.json`. Keys are typed: a
  missing key fails the type check. Messages use the ICU format (`{count, plural, ...}`).
- **Page title**: each page renders `<PageTitle title={...} />`.
- **API**: call the server through `apiClient` (`@/lib/api/client`) inside TanStack Query hooks.
  `src/lib/api/schema.d.ts` is generated from `server/openapi.json`: run
  `pnpm --filter web generate:api` when the server's API changes, and never edit it by hand.
- **Forms**: react-hook-form + zod. Zod error messages are translation keys, translated when shown.
- **Components**: add a shadcn component with `pnpm --filter web exec shadcn add <name>`.
- **Heavy pages** (the builder, the auth forms) are loaded on demand in `router.tsx`.

## Workflow builder (#29)

`src/features/builder/`. A canvas in the style of node-based automation tools: each step is a card,
a "+" at the end of each branch opens a searchable list of steps, and clicking a step opens its
settings in a side panel. A value published by a previous step is inserted in a field as
`{{node.key}}`, from the menu next to the field.

Why this form:

- **It shows the structure.** A workflow is a chain with at most one condition and two branches
  (`docs/data-model.md`). Drawn left to right, the branches are visible at a glance, which a form or
  a wizard hides.
- **Invalid shapes cannot be built.** Positions are computed, not dragged, and links are never drawn
  by hand: the "+" only offers what the rules allow (one condition, branches that never merge).
  The server still validates on save.
- **It stays accessible.** Every step and every "+" is a button reachable with Tab, the side panel
  takes the focus when it opens, and the "List" view shows the same workflow as nested lists.

It follows the API contract (`server/openapi.json`): the edited workflow has the shape of
`NewWorkflow`, "Save" sends it to `POST /workflows`, `/workflows/<id>/builder` loads it with
`GET /workflows/{id}`, and the issues of a rejected save (400) are shown on the step their `path`
points to. The steps come from `GET /about.json` (#41), read by `lib/catalog.ts`. Still missing on
the server side: the contract has no `PUT`, so a saved workflow opens read only.

| File                             | Role                                                                        |
| -------------------------------- | --------------------------------------------------------------------------- |
| `lib/model.ts`                   | The workflow in the server's shape, and pure functions to edit and check it |
| `lib/layout.ts`                  | Positions computed from the structure                                       |
| `lib/use-workflow-editor.ts`     | Editor state: workflow, selected step, open picker                          |
| `components/workflow-canvas.tsx` | React Flow canvas                                                           |
| `components/workflow-list.tsx`   | The same workflow as nested lists                                           |
| `components/node-panel.tsx`      | Settings of the selected step                                               |
| `components/node-picker.tsx`     | Searchable list of the steps allowed at a place                             |
| `lib/api.ts`                     | `GET /workflows/{id}` and `POST /workflows`, with TanStack Query            |

## Workflow list (#19)

`/workflows` lists the saved workflows with `GET /workflows`, a page of 20 at a time (the server
gives the cursor of the next page). Each row opens the workflow in the builder, turns it on or off
with `PATCH /workflows/{id}` (the switch moves at once and goes back if the server refuses), and
deletes it with `DELETE /workflows/{id}` after a confirmation. The code is in `src/features/workflows/`;
`e2e/workflows.spec.ts` answers these routes like the server's contract.

## Accounts and services (#12, #14)

- **Sign-in and sign-up** call the server's Better Auth routes (`/api/auth/*`, described in
  `server/src/auth/README.md`) with `fetch`. They are not in the OpenAPI contract. The session is an
  HTTP-only cookie, and `useSession()` (`src/features/auth/lib/session.ts`) reads it.
- **Signed-in pages**: `AppLayout` sends a visitor without a session to `/login?next=<page>`, and the
  form brings them back there. `next` is only ever a path of this site.
- **`/services`** lists the services with `GET /connections`:
  - GitHub, Gmail and Google Calendar are connected with OAuth: the browser goes to the provider and
    comes back to `/services?connected=<service>`. The list then says whether it worked;
  - Discord is connected with the URL of a channel webhook;
  - every service can be disconnected.

  The credentials never reach the browser.

- `e2e/session.ts` answers the auth routes in the Playwright tests. Every test of a signed-in page
  calls `signedIn(page)` first.
