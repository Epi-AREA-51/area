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

## Checks

| Command                       | What                                                                                                                |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `pnpm --filter web lint`      | oxlint, with type-aware and jsx-a11y accessibility rules                                                            |
| `pnpm --filter web typecheck` | TypeScript, translation keys included                                                                               |
| `pnpm --filter web test`      | Unit tests (Vitest, Testing Library)                                                                                |
| `pnpm --filter web test:e2e`  | Browser tests and axe accessibility checks (Playwright). Once: `pnpm --filter web exec playwright install chromium` |
| `pnpm --filter web format`    | Prettier                                                                                                            |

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
