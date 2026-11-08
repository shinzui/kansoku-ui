---
type: Friction Entry
title: "Baseline browser verification needs independent dependency directories"
description: "Sharing node_modules with a temporary baseline checkout made Nitro generate a worker import relative to the wrong application root."
generated:
  by: "codex-cli/gpt-6.1-sol"
  at: "2026-11-08T18:33:22Z"
frictionId: FRIC-7
status: "accepted"
impact: detour
kind: tooling
origin: "mori://shinzui/kansoku-ui"
affects: "mori://shinzui/kansoku-ui"
plan: "docs/plans/26-show-today-s-partial-data-in-the-health-report.md"
workaround: "Install the frozen dependencies independently in the temporary baseline checkout; Bun reused its cache in under one second."
resolution: "Use an independent frozen Bun install for temporary baseline checkouts; generated Nitro worker files depend on the application root."
amended:
  - by: "codex-cli/gpt-6.1-sol"
    at: "2026-11-08T18:34:02Z"
    change: "Document independent dependencies as the baseline verification workaround."
---
# Baseline browser verification needs independent dependency directories

## Attempted

Run the baseline Reports segment test in an archived HEAD checkout using symlinked installed dependencies.

## Encountered

Nitro worker startup failed because its generated module-runner import combined the baseline and original checkout roots.

```text
Env runner failed after 3 retries: Cannot find module module-runner.js imported from node_modules/.nitro/vite/dev-worker.mjs
```

## Workaround

Install the frozen dependencies independently in the temporary baseline checkout; Bun reused its cache in under one second.
