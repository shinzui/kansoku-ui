---
type: Friction Entry
title: "Date-dependent segment browser test assumes a ranked page is visible"
description: "The Reports browser suite times out on a fixed /pricing row that drops out of the ranked results as the default period changes."
generated:
  by: "codex-cli/gpt-6.1-sol"
  at: "2026-11-08T18:32:27Z"
frictionId: FRIC-6
status: "resolved"
impact: detour
kind: tooling
origin: "mori://shinzui/kansoku-ui"
affects: "mori://shinzui/kansoku-ui"
plan: "docs/plans/26-show-today-s-partial-data-in-the-health-report.md"
workaround: "Reproduce against baseline application source, then select an existing ranked row while retaining the page segment assertions."
resolution: "The same timeout was reproduced against archived HEAD; the test now chooses an existing page row and verifies that exact page, retaining every segment assertion."
amended:
  - by: "codex-cli/gpt-6.1-sol"
    at: "2026-11-08T18:34:01Z"
    change: "Remove the date-dependent fixed page rank assumption after baseline reproduction."
---
# Date-dependent segment browser test assumes a ranked page is visible

## Attempted

bun run test:e2e --project=reports

## Encountered

segment.spec.ts times out after 30 seconds waiting for the /pricing row in the default Pages table.

```text
locator.click: waiting for getByTestId('breakdown-pages').getByTestId('ranked-row').filter({ hasText: '/pricing' }).first()
```

## Workaround

Reproduce against baseline application source, then select an existing ranked row while retaining the page segment assertions.
