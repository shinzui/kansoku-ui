---
type: Friction Entry
title: "Tailwind does not scan the chart package, so its own classes are silently dropped"
description: "packages/ui/src/styles/globals.css lists Tailwind sources for packages/ui and apps/ only, so a class written only in packages/charts generates no CSS and the element renders unstyled without any warning."
generated:
  by: "claude-code/claude-opus-5-5"
  at: "2026-11-06T15:31:59Z"
frictionId: FRIC-3
status: "resolved"
impact: detour
kind: tooling
origin: "mori://shinzui/kansoku-ui"
affects: "mori://shinzui/kansoku-ui"
plan: "docs/plans/18-build-the-reports-page-and-its-web-tab.md"
workaround: "Added @source \"../../../charts/src/**/*.{ts,tsx}\" to packages/ui/src/styles/globals.css"
resolution: "packages/ui/src/styles/globals.css now lists packages/charts/src as a Tailwind source, and ADR-6 records that every package drawing UI must be listed there."
amended:
  - by: "claude-code/claude-opus-5-5"
    at: "2026-11-06T15:36:45Z"
    change: "Resolved in EP-18: the chart package is scanned, and the rule is recorded in ADR-6"
---
# Tailwind does not scan the chart package, so its own classes are silently dropped

## Attempted

Drawing the ranked table's share bar with Tailwind classes in packages/charts/src/ranked-table.tsx

## Encountered

The bar had a transparent background and zero height; bg-primary/15 and inset-y-1 had no generated CSS

```text
computed style: bg rgba(0, 0, 0, 0), height 0, class 'absolute inset-y-1 right-0 rounded-sm bg-primary/15'
```

## Workaround

Added @source "../../../charts/src/**/*.{ts,tsx}" to packages/ui/src/styles/globals.css
