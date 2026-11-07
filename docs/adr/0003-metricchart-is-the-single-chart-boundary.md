---
type: Architecture Decision Record
title: MetricChart is the single chart boundary
description: Screens render a kansoku result by passing it and a chart kind to MetricChart, never by authoring a chart definition; the package owns the kind registry, the rule that absent data stays absent, and a palette that follows the theme.
docId: ADR-3
status: Accepted
date: 2026-11-04
timestamp: 2026-11-07T16:05:00Z
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-11-05T06:47:25Z
---

# MetricChart is the single chart boundary

## Context

The explorer, the behavioural analyses, and the overview all draw the same kansoku `MetricResult`. If each
authored its own TanStack Charts definition, theme, accessibility, and interaction behaviour would drift. Kansoku
also draws distinctions a chart can silently erase (`mori://shinzui/kansoku/okf/adrs/concepts/ADR-11`): `null`, `""`,
and the literal `other` are different group values, and an immature retention offset is absent rather than zero.

## Decision

`@kansoku-ui/charts` is the only module that imports `@tanstack/charts`. A screen passes `MetricChart` a `result`,
a `ChartKind`, and `ChartOptions`; `supportedKinds(result, query?, {canCompare?})` says which kinds a result's shape
can render, and its first answer is the default.

- **A kind is a registered definition, declared against result shapes.** `shapeOf` classifies an answer once
  (`packages/charts/src/shape.ts`), and each entry of `KIND_DEFINITIONS` (`packages/charts/src/registry.ts`) states its
  position per shape, how it draws, and its behaviour flags. Lower order is that shape's default, so a shape's default
  changes by choosing a lower number, not by editing a list.
- **A chart fed by several answers receives one result.** `composeResults` tags each part's points with a reserved
  group key starting with `@`, which no kansoku key can. Every series kind, the table, and CSV work on a composed
  answer unchanged, and only a kind that must tell parts apart looks at the key. What that permits is
  [ADR-8](0008-a-chart-may-combine-several-aggregate-answers.md).
- **One rule collapses a series.** `reductionOf(query)` says how a bucketed answer reduces to one number per group
  (sum, average, or last) and `isAdditiveAcrossGroups(query)` whether group values may be added. No chart reduces on
  its own, because summing daily unique users or averaging totals produces a number kansoku never answered.

- **A rate headline may need its denominator.** Overview and Reports keep the daily bounce rates as the
  sparkline but compute the period headline with `weightedReduce(rate, sessions)`: sum rate times sessions
  divided by sum sessions, matched by bucket and group. Zero total sessions yields an absent headline;
  a zero rate with sessions is valid. Screens pass the result through `statHeadline`, including the same
  calculation for the prior period, and wait for every required answer without using an unweighted fallback.
  The generic single-series reduction API remains unchanged.
- **A derived series says what it is.** A moving average never spans a gap, a running total exists only for metrics
  `reductionOf` says may be summed, and each is named in the tooltip and a caption. Neither is a fitted line: a
  regression or forecast is an inference, which [ADR-7](0007-what-the-ui-deliberately-does-not-do.md) keeps out.
- **Absent data stays absent.** A missing bucket is a gap (`null`), never the neighbouring value. Only stacked and
  normalized kinds use zeros, because a stack cannot hold a gap; `toSeries`'s `fillMissing` makes that explicit. A
  retention cell kansoku omitted is drawn as nothing, and `null` and `""` become the labels `(missing)` and `(empty)`.
- **Colour follows the series, not the set of visible ones.** Colour scales have every series in their domain, so
  hiding one neither recolours the rest nor changes position domains. Marks use `color` alone, without `z`, because a
  separate `z` makes an interactive legend's toggles paint-only. Visibility is held as the hidden set, because each
  kind has its own series.
- **Paint follows the theme through CSS.** Eight categorical tokens in `packages/ui/src/styles/globals.css` are one
  chosen palette, the same in both themes, with a floor of 2.2:1 contrast against the background and an oklch distance
  of 0.07 between pairs (`theme.test.ts`). Those floors are set by the palette's look rather than by 3:1, so the legend
  and the table, not colour alone, identify a series.
  Intensity is `color-mix` against a token, in ten levels of an ordinal scale, because a mark's `fill` is static and a
  D3 colour scale needs concrete colours that would not follow the toggle.
- **A table is one click away.** `table` is a `ChartKind`, and `stat` an HTML tile, so a screen switches every view
  through one value. There are no dual quantitative axes, and funnel timing is either labels or its own bars. Measures
  with different units are drawn as paired panels: stacked plots with their own y-axes and one shared time axis.
- **Problems are guidance.** `ErrorState` renders a `KansokuError` verbatim, labels it retryable or permanent, and
  hints at what to change for the bounds of `mori://shinzui/kansoku/okf/adrs/concepts/ADR-9`.

## Consequences

A new chart form is an id in `CHART_KINDS`, one definition, and a transform here, and every screen gets it; a test
fails if a listed kind is not registered. `MetricChart`'s dispatch, the result panels' labels, and the kind picker are
not edited to add one.

A band x-axis over buckets must pass a configured scale instance, not a factory. The library infers a factory's domain
from the rows in first-seen order and overwrites a `.domain()` set inside it, so a gap in the top series would put
buckets out of time order, which a brush refuses by throwing.

`/dev/charts` renders every kind over every fixture in development and is the contract check between the fake's shapes
and these transforms; the production build excludes the fixtures and answers that route with 404.
