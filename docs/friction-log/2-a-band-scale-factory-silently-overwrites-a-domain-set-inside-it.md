---
type: Friction Entry
title: "A band scale factory silently overwrites a domain set inside it"
description: "@tanstack/charts infers a positional scale factory's domain from the rows and discards a .domain() called inside the factory, which cost one wrong fix before the configured-instance form was found."
generated:
  by: "claude-code/claude-opus-5-5"
  at: "2026-11-05T05:17:01Z"
frictionId: FRIC-2
status: logged
impact: detour
kind: interface
origin: "mori://shinzui/kansoku-ui"
affects: "mori://TanStack/charts"
plan: "docs/plans/11-add-a-chart-kind-registry-composed-chart-inputs-and-a-chart-options-panel.md"
workaround: "Pass a configured instance, scale: scaleBand().domain(buckets).padding(p), which keeps its domain."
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
