---
type: Architecture Decision Record
title: Percentiles are kansoku's exact answers and are never combined
description: The UI shows a percentile only as kansoku answered it, for one bucket and group or for the whole range; it never sums, averages into a period percentile, weights or draws percentiles as parts of a whole, a report's period percentile comes from a whole-range query, and an explorer chart that reduces a bucketed percentile labels it as a bucket average and points to the whole-range grain.
docId: ADR-11
status: Accepted
date: 2026-11-08
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-11-08T05:48:00Z
---

# Percentiles are kansoku's exact answers and are never combined

## Context

[ADR-7](0007-what-the-ui-deliberately-does-not-do.md) excluded arbitrary percentiles because no answer held their data.
That is no longer true. Kansoku now computes exact percentiles of a declared numeric event property on
`/metrics/custom` (`aggregation=percentile&property=<name>&quantile=<q>`) and in saved simple definitions
(`mori://shinzui/kansoku/okf/adrs/concepts/ADR-20`, delivered for
`mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-7`). Each bucket and group is computed from its own samples
by linear interpolation, an empty bucket or group has no point, and `timeGrain=none` gives one exact percentile per
group over the whole range. Kansoku's query guide is explicit that combining daily percentiles does not produce a weekly
percentile.

The Health tab of the Reports page (`docs/masterplans/4-build-the-health-tab-of-the-reports-page.md`) rates Core Web
Vitals by their 75th percentile over a period, and the explorer offers the aggregation for any numeric property, so the
UI needs one rule for how a percentile may be shown.

## Decision

- **A percentile is shown only as kansoku answered it**: one value per bucket and group, or one per group for the whole
  range. The browser never sums percentiles, averages them into a "period percentile", weights them by sample counts,
  or draws them as parts of a whole (a treemap, a stacked area, a share).
- **A report's percentile for a period comes from a whole-range query.** A tile's headline is the `timeGrain=none`
  answer; its sparkline is a separate bucketed answer; neither is derived from the other.
- **Where an explorer chart reduces a bucketed percentile to one number** (a stat, a bar per group), it keeps the
  labelled bucket average that [ADR-3](0003-metricchart-is-the-single-chart-boundary.md)'s `reductionOf` already uses
  for averages, and the explorer shows a notice that this is not the range's percentile and that the Whole range grain
  gives the exact value.
- **A percentile beside its sample count is two answers joined under
  [ADR-8](0008-a-chart-may-combine-several-aggregate-answers.md)**: the count uses the same events, filters and groups
  plus `prop:<property>:set`, so it counts exactly the samples the percentile used. The count may decide which rows are
  shown (a minimum number of samples); it never changes a percentile's value.
- **A percentile is never a side of a ratio**, because kansoku rejects it there; forms do not offer it.
- Quantiles are carried as numbers strictly between 0 and 1 and named `p<100·q>` (`p75`, `p99.9`); forms offer p50,
  p75, p90, p95 and p99, and any other quantile kansoku accepts round-trips unchanged.

## Consequences

ADR-7's clause narrows to histograms and box plots, which stay excluded because no answer holds raw observations.
Percentile charts in the explorer can mislead only where a reduction is drawn, and that is where the notice appears. A
report that wants a period percentile per group asks for it directly with `timeGrain=none` rather than reusing a
monthly breakdown, which costs one more request per column.
