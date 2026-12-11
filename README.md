# kansoku-ui

The web analytics UI for [kansoku](mori://shinzui/kansoku), a first-party, ClickHouse-native
analytics service. The application is a TanStack Start server: it is the only caller of the
kansoku API, so service tokens stay on the server and never reach a browser.

The initiative is coordinated by
[`docs/masterplans/1-build-the-kansoku-analytics-ui.md`](docs/masterplans/1-build-the-kansoku-analytics-ui.md).

## Quickstart

```bash
nix develop                        # bun, node 22, just
bun install
bunx playwright install chromium   # once, for browser tests
bun run dev                        # http://localhost:3000
```

## Scripts

| Script                        | What it does                                                       |
| ----------------------------- | ------------------------------------------------------------------ |
| `bun run dev`                 | Start dev server on port 3000                                      |
| `bun run build`               | Build the production Node server to `apps/web/.output`             |
| `bun run start`               | Serve the production build                                         |
| `bun run check`               | Typecheck, lint, and format check                                  |
| `bun run test`                | Run vitest (always via `bun run`; bare `bun test` is bun's runner) |
| `bun run test:e2e`            | Run Playwright, which starts its own servers                       |
| `bun run test:e2e:production` | Smoke the production build against the fake kansoku                |
| `bun run fake`                | Start the fake kansoku on port 8090                                |

`apps/web/e2e/real/session.spec.ts` walks the UI against a real kansoku (`test:e2e:real` in
`apps/web`, with `PLAYWRIGHT_BASE_URL`, `KANSOKU_BASE_URL`, and `KANSOKU_SERVICE_TOKEN`). It creates and deletes
a cohort and a definition, so point it only at a disposable stack.

The `justfile` mirrors these. [`docs/user/deployment.md`](docs/user/deployment.md) covers
running it in production, the Nix package, and the container image.

## Connections

A connection is a named kansoku account. Connections are server-side configuration:

| Variable                                     | Meaning                                             |
| -------------------------------------------- | --------------------------------------------------- |
| `KANSOKU_CONNECTIONS`                        | JSON array of `{id, name, baseUrl, token}`          |
| `KANSOKU_CONNECTIONS_FILE`                   | Path of a JSON file with the same shape             |
| `KANSOKU_BASE_URL` + `KANSOKU_SERVICE_TOKEN` | Shorthand for a single connection with id `default` |

For development against the fake server, use `KANSOKU_BASE_URL=http://127.0.0.1:8090` and any
`KANSOKU_SERVICE_TOKEN`.

Optionally, `KANSOKU_UI_MEIBO_*` names users whose IDs are Shōmei subjects from a Meibo directory;
see "People from a Meibo directory" in [`docs/user/deployment.md`](docs/user/deployment.md).
