---
type: Friction Entry
title: "The real session's seed is not committed, so a fresh account cannot pass the full spec"
description: "apps/web/e2e/real/session.spec.ts expects a fuller seed (web vitals, experiments, cohorts) that lives in no committed script, so a fresh disposable account stops at the Health step and the remaining 39 steps never run."
generated:
  by: "claude-code/claude-opus-5-5"
  at: "2026-11-13T14:38:52Z"
frictionId: FRIC-11
status: logged
impact: detour
kind: tooling
origin: "mori://shinzui/kansoku-ui"
affects: "mori://shinzui/kansoku-ui"
plan: "docs/plans/36-analyse-retention-by-daily-weekly-or-monthly-cohorts-with-start-and-return-events.md"
workaround: "Ran the new weekly case and the neighbouring retention case with -g against the production build, as EP-33 M4 did; the full run stays with MasterPlan 7's release gate"
---
# The real session's seed is not committed, so a fresh account cannot pass the full spec

## Attempted

Run bun run test:e2e:real in full for EP-36 M4 against a fresh ep36 account seeded with weekly signups and returns

## Encountered

The serial spec failed at 'the Health tab's filters and session selection' waiting for report-tile-vital-lcp, and 39 steps did not run

```text
locator.innerText: Test timeout of 180000ms exceeded. waiting for getByTestId('report-tile-vital-lcp').first()
```

## Workaround

Ran the new weekly case and the neighbouring retention case with -g against the production build, as EP-33 M4 did; the full run stays with MasterPlan 7's release gate
