---
type: Architecture Decision Record
title: A chart may combine several aggregate answers
description: One chart may be drawn from up to eight independent bounded kansoku answers joined in the browser on group values or buckets, provided each axis or series says which answer and which reduction it shows; histograms, box plots, and significance stay excluded.
docId: ADR-8
status: Accepted
date: 2026-11-04
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-11-05T05:16:59Z
---

# A chart may combine several aggregate answers

## Context

[ADR-7](0007-what-the-ui-deliberately-does-not-do.md) excludes chart kinds the aggregate API cannot feed, and
MasterPlan 1 counted two-metric scatter plots among them because one answer holds one value. Comparing cohorts on a
metric, drawing measures with different units on a shared time axis, and scattering two metrics across a dimension all
need more than one answer, and each of those answers is already something kansoku returns.

[ADR-1](0001-the-start-server-is-the-only-kansoku-caller.md) keeps kansoku behind the Start server, so several answers
mean several server-function calls. `mori://shinzui/kansoku/okf/adrs/concepts/ADR-9` bounds each answer to 366 days and
10,000 points, complete or an error.

## Decision

A chart may be drawn from several aggregate answers, on these terms:

- **Parts are independent bounded answers.** Each is its own cached query, validated on its own. A chart has at most
  eight, because every part is a request a person waits for and a cost kansoku bears.
- **Answers are joined in the browser, on group values or buckets.** Nothing is computed that no answer supports. A
  value absent from one part stays absent, per `mori://shinzui/kansoku/okf/adrs/concepts/ADR-11`.
- **Each axis or series says what it shows.** When a chart reduces a series, it names the answer and the reduction, such
  as "daily average", using the one rule in [ADR-3](0003-metricchart-is-the-single-chart-boundary.md).
- **Comparing is one slot.** A tab's `compose` state holds cohorts or metrics, not both, and is mirrored to the URL per
  [ADR-2](0002-the-shell-owns-layout-sheets-and-the-tab-workspace.md).

## Consequences

ADR-7's exclusion is narrower: a scatter of two aggregate answers joined on a group value is honest once each axis says
how its metric was reduced. Histograms, box plots, violins, and arbitrary percentiles stay excluded because no answer
holds raw observations or quantiles beyond a funnel's p50 and p90, and regression lines and significance stay excluded
because they invent statistics. Dual quantitative y-axes stay excluded; paired panels on a shared time axis replace them.

A composed chart can fail in part. The screen names the part that failed rather than drawing the rest as if they were
the whole answer.
