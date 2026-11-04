---
type: Architecture Decision Record
title: MetricChart is the single chart boundary
description: Screens render a kansoku result by passing it and a chart kind to MetricChart, never by authoring a chart definition; the package owns the kind matrix, the rule that absent data stays absent, and a palette that follows the theme.
docId: ADR-3
status: Accepted
date: 2026-11-04
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-11-04T18:00:00Z
---

# MetricChart is the single chart boundary

## Context

The explorer, the behavioural analyses, and the overview all draw the same kansoku `MetricResult`. If each
authored its own TanStack Charts definition, theme, accessibility, and interaction behaviour would drift. Kansoku
also draws distinctions a chart can silently erase (`mori://shinzui/kansoku/okf/adrs/concepts/ADR-11`): `null`, `""`,
and the literal `other` are different group values, and an immature retention offset is absent rather than zero.

## Decision

`@kansoku-ui/charts` is the only module that imports `@tanstack/charts`. A screen passes `MetricChart` a `result`,
a `ChartKind`, and `ChartOptions`; `supportedKinds(result, query?)` says which kinds a result's shape can render, and
its first answer is the default.

- **Absent data stays absent.** A missing bucket is a gap (`null`), never the neighbouring value. Only stacked and
  normalized kinds use zeros, because a stack cannot hold a gap; `toSeries`'s `fillMissing` makes that explicit. A
  retention cell kansoku omitted is drawn as nothing, and `null` and `""` become the labels `(missing)` and `(empty)`.
- **Colour follows the series, not the set of visible ones.** Colour scales have every series in their domain, so
  hiding one neither recolours the rest nor changes position domains. Marks use `color` alone, without `z`, because a
  separate `z` makes an interactive legend's toggles paint-only. Visibility is held as the hidden set, because each
  kind has its own series.
- **Paint follows the theme through CSS.** Eight categorical tokens in `packages/ui/src/styles/globals.css` have a
  3:1 contrast against the background and an oklch distance of at least 0.12 between pairs (`theme.test.ts`).
  Intensity is `color-mix` against a token, in ten levels of an ordinal scale, because a mark's `fill` is static and a
  D3 colour scale needs concrete colours that would not follow the toggle.
- **A table is one click away.** `table` is a `ChartKind`, and `stat` an HTML tile, so a screen switches every view
  through one value. There are no dual quantitative axes, and funnel timing is either labels or its own bars.
- **Problems are guidance.** `ErrorState` renders a `KansokuError` verbatim, labels it retryable or permanent, and
  hints at what to change for the bounds of `mori://shinzui/kansoku/okf/adrs/concepts/ADR-9`.

## Consequences

A new chart form is a new `ChartKind` and transform here, with a row in `supportedKinds`, and every screen gets it.
`/dev/charts` renders every kind over every fixture in development and is the contract check between the fake's shapes
and these transforms; the production build excludes the fixtures and answers that route with 404.
