---
type: Friction Entry
title: "The Start dev server replays a closed page's aborted request as an error on the next page"
description: "Under Playwright, TanStack Start's Vite dev server reports a request aborted by a closing page as an internal server error and replays it to the next page as an overlay and console error, failing an unrelated test."
generated:
  by: "claude-code/claude-opus-5-5"
  at: "2026-11-06T18:52:02Z"
frictionId: FRIC-4
status: logged
impact: detour
kind: tooling
origin: "mori://shinzui/kansoku-ui"
affects: "mori://TanStack/router"
affectedVersion: "unknown"
plan: "docs/plans/18-build-the-reports-page-and-its-web-tab.md"
workaround: "apps/web/vite.config.ts disables server.hmr.overlay when VITE_HIDE_DEVTOOLS=1 (set by the Playwright config), and apps/web/e2e/shell/fixtures.ts ignores exactly that replayed console message."
tags:
  - "e2e"
  - "dev-server"
---
# The Start dev server replays a closed page's aborted request as an error on the next page

## Attempted

bun run test:e2e --project reports (and --repeat-each=3) after adding whole-range Visitors queries to the Reports pages

## Encountered

A segment-page test failed in every repetition of the full project but passed alone: a <vite-error-overlay> intercepted its click; with the overlay disabled, the console fixture saw '[vite] Internal Server Error aborted at abortIncoming (node:_http_server)'.

```text
[vite] Internal Server Error
aborted
    at abortIncoming (node:_http_server:838:17)
    at socketOnClose (node:_http_server:832:3)
```

## Workaround

apps/web/vite.config.ts disables server.hmr.overlay when VITE_HIDE_DEVTOOLS=1 (set by the Playwright config), and apps/web/e2e/shell/fixtures.ts ignores exactly that replayed console message.
