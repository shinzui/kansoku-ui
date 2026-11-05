---
type: Friction Entry
title: "A band scale factory silently overwrites a domain set inside it"
description: "@tanstack/charts infers a positional scale factory's domain from the rows and discards a .domain() called inside the factory, which cost one wrong fix before the configured-instance form was found."
generated:
  by: "claude-code/claude-opus-5-5"
  at: "2026-11-05T05:17:01Z"
frictionId: FRIC-2
status: "accepted"
impact: detour
kind: interface
origin: "mori://shinzui/kansoku-ui"
affects: "mori://TanStack/charts"
plan: "docs/plans/11-add-a-chart-kind-registry-composed-chart-inputs-and-a-chart-options-panel.md"
workaround: "Pass a configured instance, scale: scaleBand().domain(buckets).padding(p), which keeps its domain."
resolution: "A band axis over buckets passes a configured instance, which keeps its domain; ADR-3 records the rule."
amended:
  - by: "claude-code/claude-opus-5-5"
    at: "2026-11-05T05:31:30Z"
    change: "The factory form behaves as designed, so this is accepted rather than promoted."
---
# A band scale factory silently overwrites a domain set inside it

## Attempted

Giving a grouped column chart a time-ordered x domain with scale: () => scaleBand().domain(buckets)

## Encountered

The domain was replaced by first-seen row order, and the brush threw that its values must map to strictly monotone positions.

```text
TypeError: The x-axis interaction values must map to strictly monotone positions
```

## Workaround

Pass a configured instance, scale: scaleBand().domain(buckets).padding(p), which keeps its domain.
