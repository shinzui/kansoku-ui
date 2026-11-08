---
type: Improvement Request
title: Show today's partial data in the Health report
description: Let Health display diagnostics from the current UTC day, clearly labeled as partial, without misleading comparisons or weakening other reports' closed-day requirements.
requestId: IR-1
status: proposed
origin: mori://tan/tan-ng-labs/plans/19-enable-browser-health-telemetry-across-labs-sdk-consumers
generated:
  by: process:codex
  at: "2026-11-08T18:01:07Z"
reviews:
  - kind: model
    reviewer: process:codex
    reviewed_at: "2026-11-08T18:01:56Z"
    document_timestamp: "2026-11-08T18:01:07Z"
    scope: content-and-metadata
    outcome: commented
    provider: OpenAI
    model: GPT-6 (exact serving identifier unavailable)
    effort: unspecified
    context: Author self-review against the Reports period resolver, period control, layout copy, Health query builders, original Reports plan, and the rollout investigation. This is not independent verification or implementation evidence.
acceptanceCriteria:
  - id: AC-1
    statement: Health offers a Today selection and supports ranges including the current UTC day. Its effective query range includes today's existing diagnostics without waiting for midnight; future calendar days remain unavailable.
    verification: With a controlled UTC clock and fixtures containing diagnostics only today, verify Today uses the half-open date range [today, tomorrow), an including-today range is honored, and future dates are rejected or explicitly clamped.
  - id: AC-2
    statement: Every Health view covering today visibly identifies the period as in progress, states the UTC boundary, and uses accurate period and empty-state copy. Existing complete-day presets retain their meaning.
    verification: Inspect rendered Today, including-today, empty, and complete-day states; verify displayed ranges agree with requested ranges and the shared explanatory copy.
  - id: AC-3
    statement: Partial periods do not show ordinary period-over-period deltas as though both periods were complete. Complete-day comparison behavior remains available.
    verification: Render a partial period with unequal elapsed coverage and verify comparison deltas are hidden or explicitly unavailable; verify a complete-day fixture still renders its existing comparison.
  - id: AC-4
    statement: All supported Health figures use the same effective selected period and preserve current bot exclusion, filters, aggregation semantics, and sample thresholds. Metrics requiring closed days are handled explicitly without silently substituting another period.
    verification: Inspect Health requests and rendered results with human and bot fixtures, filters, sparse samples, and unsupported metric states; verify closed-day validation is preserved for routes that require it.
  - id: AC-5
    statement: Date resolution, Health rendering, and URL navigation behave consistently across UTC midnight and when moving between Health and reports requiring complete days.
    verification: Add deterministic tests covering today-only human errors and vitals, excluded bot diagnostics, empty prior days, immediately before and after UTC midnight, URL round trips, and tab navigation.
---

# Show today's partial data in the Health report

## Problem

After browser health collection was enabled across the Labs sites on 2026-11-08,
the Health tab appeared empty even though diagnostics were arriving that day.
The deployment and investigation originate in
`mori://tan/tan-ng-labs/plans/19-enable-browser-health-telemetry-across-labs-sdk-consumers`.
An operator checking a new instrumentation rollout should be able to inspect the
current day's eligible data immediately.

Reports currently share a complete-day period. In
[`search.ts`](../../apps/web/src/features/reports/search.ts), `defaultPeriod`
ends at today, exclusive, and `resolvePeriod` clamps a later end back to today.
Consequently, today's data is excluded even through an explicit URL range.
[`PeriodControl`](../../apps/web/src/features/reports/period-control.tsx) offers
complete-day presets, and the
[`layout copy`](../../apps/web/src/features/reports/reports-layout.tsx) promises
complete UTC days and comparisons for every number.

This was intentional for consistency: the original
[Reports plan](../plans/18-build-the-reports-page-and-its-web-tab.md) specifies
closed days throughout. Some analytics metrics need that restriction, but it
also prevents Health from showing newly collected diagnostics. The investigation
confirmed that current-day diagnostic queries can return data independently of
the UI cutoff. Automated error probes being excluded by bot filtering are a
separate, expected behavior.

## Requested behavior

Offer **Today** and a way to include today in a Health range. For the current
date-based API contract, Today is `[today, tomorrow)` in UTC; the displayed data
is incomplete until that day closes. Label it **In progress**, explain the UTC
boundary, and update shared date descriptions and empty states accordingly.
Do not silently replace the selected range with an earlier period.

Suppress ordinary previous-period deltas while the selected period is partial.
Keep existing complete-day presets and comparisons. Preserve bot exclusion,
active filters, identity semantics, percentile calculations, and minimum sample
thresholds; low volume must remain distinguishable from no instrumentation.

Choose a compatible shared-period design or a Health-specific period as part of
implementation. Either approach must make tab navigation and URL behavior
predictable. Do not globally relax validation on metrics that require closed
days or display tiles from different effective periods under one period label.
If a Health metric cannot support the partial range, show that limitation
explicitly.

This request covers inspecting data already ingested. It does not require live
streaming, a polling mechanism, SDK changes, or production test-event injection.
