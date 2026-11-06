---
type: Architecture Decision Record
title: One component package on React Aria, with Paper Mono as the only typeface
description: Screens import primitives only from @kansoku-ui/ui, generated from shadcn's React Aria base in the aria-nova style; Paper Mono is vendored as the single typeface, and the theme is held in a cookie so the server renders it correctly.
docId: ADR-6
status: Accepted
date: 2026-11-04
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-11-06T15:38:00Z
---

# One component package on React Aria, with Paper Mono as the only typeface

## Context

The family's frontends share a component model (`mori://shinzui/keiro-ui/okf/adrs/concepts/ADR-8`), and a dense
analytics tool benefits from one typographic voice where numbers align.

## Decision

- **`@kansoku-ui/ui` is the only place primitives come from.** It is generated from shadcn/ui's React Aria base in
  the `aria-nova` style, and `react-aria-components` is a dependency of that package alone.
- **Generated components may be corrected in place.** `Switch` differs from the generated source: its track is a
  child of the root, because the generated root is the track and paints any label on top of it. Re-generating a
  component means carrying such corrections over, so compare before overwriting.
- **Paper Mono is the only typeface.** The variable font is vendored at a tag with its licence and a checksum, because
  it has no npm distribution, and both `--font-sans` and `--font-mono` resolve to it.
- **The theme lives in a cookie.** The server renders the right `class` on first paint, which `localStorage` cannot.
  Light is the default, and `system` is an explicit choice.

## Consequences

- A screen cannot drift to another component library without adding a dependency a reviewer will see.
- Third-party surfaces that set their own type need overriding, as `packages/charts/src/theme.css` does for the chart
  legend, whose style the library writes inline.
- Tailwind generates CSS only for the sources `packages/ui/src/styles/globals.css` lists with `@source`: this package,
  `apps/`, and `packages/charts/src`. A class written only in a package missing from that list is silently dropped, as
  the ranked table's share bar was before the chart package was added (EP-18). Every package that draws UI with
  Tailwind classes must be listed there.
