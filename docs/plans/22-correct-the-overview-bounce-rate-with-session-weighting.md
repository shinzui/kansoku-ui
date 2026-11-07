---
id: 22
slug: correct-the-overview-bounce-rate-with-session-weighting
title: "Correct the Overview bounce rate with session weighting"
kind: exec-plan
created_at: 2026-11-07T15:54:02Z
provenance:
  created_by:
    model: "gpt-6-astra"
    harness: "codex-cli"
    at: 2026-11-07T15:54:02Z
  revisions:
    - model: "gpt-6.1-sol"
      harness: "codex-cli"
      at: 2026-11-07T16:03:13Z
      mode: "implement"
      note: "Implement weighted Overview recipes, query integration, and regression coverage"
---


# Correct the Overview bounce rate with session weighting


This ExecPlan is a living document. Keep Progress, Surprises & Discoveries, Decision Log, and Outcomes & Retrospective current during implementation. Follow `agents/skills/exec-plan/PLANS.md`, use the provenance scripts for later authorship events, and record implementation friction according to `agents/skills/exec-plan/FRICTION.md`.

## Purpose / Big Picture


The Overview's Bounce rate should show the share of sessions that bounced over its thirty complete UTC days, agreeing with Reports for the same account and dates. Its comparison should use the same calculation for the previous thirty days. The small daily trend chart (the sparkline) should retain the daily rates.

This fixes [BUG-2](../bug-reports/2-the-overview-bounce-rate-averages-daily-rates-counting-days-without-sessions-as-zero.md). A day with one session must not carry the weight of a day with one hundred sessions, and a day without sessions must not pull the period's rate down. For daily rates 100%, 50%, and 0% with session counts 1, 100, and 0, the headline must be 50.5%, rather than the current 50.0% or the 75.0% obtained by dropping the zero-session day and averaging the rest.

## Progress


- [x] Milestone 1 (2026-11-07): Overview has a session-weighted headline recipe preserving the daily series and other reductions. The four focused suites pass with 36 tests, including unequal traffic, empty/missing/zero denominators, bucket ordering, cache-compatible queries, and Reports agreement.
- [x] Milestone 2 (2026-11-07): Server HTML and hydrated Overview show the weighted recipe and comparison. Five focused suites pass (45 tests); all six Overview Playwright tests pass, including exact fake-derived server/browser values, Reports agreement, sparkline and daily Explorer navigation. `bun run check` and `git diff --check` pass (existing lint warnings remain).

Implementation is complete. The numerical regression first failed on the old calculation: received 0.5 instead of 0.504950495049505 (precision 10). The new fixture renders 50.5% and +102.0% vs previous 30 days. Creation's 24-test baseline is superseded by the acceptance evidence above.

## Surprises & Discoveries


## Decision Log


On 2026-11-07, choose the report's existing `weightedReduce(rate, sessions)` calculation, using daily session counts for both periods. It already has the needed bucket matching and zero-denominator behavior, and the Overview's Sessions tile already requests those counts. Matching query keys allow the same cached answer to serve both tiles. This avoids introducing a separate whole-period query or changing the backend contract.

On 2026-11-07, scope the correction to Overview's bounce headline and comparison plus their query/loading integration. Preserve the current relative percentage delta, daily sparkline, and daily Explorer query. Keep Active users' daily average and the generic chart aggregation API unchanged; changing those semantics or prohibiting averages for every ratio is separate work.

## Outcomes & Retrospective


Completed on 2026-11-07. Bounce headlines and comparisons now weight daily rates by sessions, sharing the Sessions cache entry for each period. The daily trend and Explorer query remain unchanged, as do sum and Active users average semantics. Component coverage verifies pending and failed denominators, including errors with stale cached data, null values, legitimate zero rates, and true-zero prior behavior. Browser coverage independently calculates the expected rate from the deterministic fake and checks server HTML, hydration, Reports, and navigation. No dependency or backend change was needed, and no material implementation friction met the recording threshold. The real-service release gate remains separate under ADR-5.

The distillation pass clarified [ADR-3](../adr/0003-metricchart-is-the-single-chart-boundary.md): a period rate headline uses its denominator through the existing chart reducer and explicit headline API, and waits for all required answers. No other architectural boundary changed.

## Context and Orientation


The Overview is the `/` route. `apps/web/src/features/overview/queries.ts` defines six `OVERVIEW_TILES`, each with one `query(period)` and an `aggregate` of sum or average. `overviewRange(today)` returns two adjacent thirty-day intervals. Dates use `[from, to)`: include `from`, exclude `to`. For `today = 2026-11-04`, current is October 5 through November 3, and previous is September 5 through October 4. Preserve this convention rather than copying the incident's date labels into new range logic.

`apps/web/src/features/overview/overview-page.tsx` has a `Tile` component that fetches current and previous answers and passes `statAggregate` to `StatTile`. `apps/web/src/routes/_shell/index.tsx` prefetches each current tile query before rendering HTML. Prefetch means loading an answer into the shared query cache; here failures are local to the tile rather than failing the route. `apps/web/src/lib/queries.ts` builds connection-scoped query keys and calls the server through `metricQuery`.

`packages/charts/src/stat-tile.tsx` uses `headlineOf` to reduce a daily series unless `options.statHeadline` explicitly supplies current and previous values. Its comparison is `(current - previous) / abs(previous)`, formatted as a relative percentage, not a difference in percentage points. A null value displays an em dash; a null prior headline hides the delta; a genuine prior zero displays “no prior data”. `statHeadline` already separates the number from the sparkline without a chart-package change.

`packages/charts/src/transform/reduce.ts` exports `weightedReduce`. It joins points by bucket and group, sums daily rate times daily session count, and divides by the sum of matched session counts. It returns null when total weight is zero. A zero rate on a day with sessions is valid and contributes that day's sessions to the denominator. Do not filter rates simply because they equal zero. An omitted matching point is ignored according to this existing helper; do not change its shared semantics in this fix.

`apps/web/src/features/reports/figures.ts` already uses this helper in `sessionRate` for Bounce rate. `apps/web/src/features/reports/headline-strip.tsx` demonstrates fetching several answers, waiting for the complete set, and passing `statHeadline`. These are implementation precedents; Overview should not import Reports' presentation components. [Plan 9](9-build-the-overview-page-and-event-catalog.md) introduced Overview; [Plan 18](18-build-the-reports-page-and-its-web-tab.md) introduced the weighted Reports figures and explicit headline values. All needed behavior exists in the working tree.

ADR discovery scanned the local filenames and headings and consulted [ADR-1](../adr/0001-the-start-server-is-the-only-kansoku-caller.md), [ADR-3](../adr/0003-metricchart-is-the-single-chart-boundary.md), [ADR-5](../adr/0005-a-fake-kansoku-is-the-default-backend-and-a-real-one-gates-releases.md), and [ADR-8](../adr/0008-a-chart-may-combine-several-aggregate-answers.md). Their relevant constraints are: service calls stay behind the Start server with connection-scoped caching; chart code owns reduction and presentation; automated tests use the deterministic fake; and a chart may combine bounded answers but must not present an incomplete set as complete. Two queries for bounce are within ADR-8's eight-answer limit. No new architectural decision is required at creation. At completion, consider whether ADR-3 needs a clarification about rate headlines; if changing an ADR, follow `agents/skills/exec-plan/ADR.md`, including the profile at `docs/adr/profile.dhall` and strict validation.

## Plan of Work


### Milestone 1: A weighted Overview recipe with numerical regression coverage


In `apps/web/src/features/overview/queries.ts`, retain `query(period)` as the primary daily series and Explorer query. Extend the tile definition to express a session-weighted reduction with a required `weightQuery(period)` alongside the existing sum/average variants. Prefer a discriminated union, so a session-weighted tile cannot omit its denominator query. Set Bounce rate to that variant and request sessions with `measure: "count"`, daily grain, the same dates, and empty filters. Its serialized query must match the existing Sessions tile's query for each period.

Add exported pure helpers `overviewTileQueries(tile, period)` and `combineOverviewTile(tile, results)` in that file. The first returns the primary query followed by its weight query when required. The second returns `{ series, headline }`: keep the first result as the daily series, use `weightedReduce` for the weighted variant, and use `headlineOf` with the existing sum or average for the others. A missing required answer must never invoke an unweighted fallback. The UI will call the combiner only after all answers arrive; a defensive direct call without a weight answer should yield a null headline.

Extend `apps/web/src/features/overview/queries.test.ts` to validate every generated query for current and previous periods, including the additional count query. Assert that the count query matches Sessions and that the primary bounce query stays daily. Test unequal traffic, zero-session days, legitimate zero rates with positive counts, all-zero counts, empty answers, and differently ordered points. Assert the daily series is retained. Compare the Overview and Reports bounce combiners on the same fixture to protect their shared meaning. Preserve sum and Active users average expectations. Milestone acceptance is the focused numerical suite passing, with assertions that would fail for the former unweighted calculation.

### Milestone 2: Correct rendering, comparison, and server prefetch


In `apps/web/src/features/overview/overview-page.tsx`, fetch the current and previous query arrays independently using the existing `metricQuery` mechanism and the multiple-answer pattern in Reports' `useAnswers`. Keep the Overview implementation local unless a small shared hook extraction clearly reduces duplication. Only combine a period when every required answer has data and no error. For current answers, show the existing skeleton while incomplete and the existing tile-local `ErrorState` if either query fails. When previous answers are pending or fail, retain the complete current value and omit the delta; never substitute an unweighted previous rate or show a stale failed comparison.

Pass the combined current series to `StatTile` and always pass `statHeadline: { current, previous }` from the combined numbers. Include the comparison label “previous 30 days” only with a complete prior result. Preserve the primary daily query for “Open Bounce rate in explorer”. Add a short explanation in the Overview sidebar that the bounce headline is weighted by sessions over the period while its trend shows daily rates.

Change the loader in `apps/web/src/routes/_shell/index.tsx` to prefetch all current `overviewTileQueries` before returning. Use the same helper as the component, preserving connection scoping and `retry: false`. The Sessions tile and bounce denominator should share a normalized cache key; do not invent a second cache namespace. Previous-period loading can remain in the browser.

Add `apps/web/src/features/overview/overview-page.test.tsx` to exercise the real tile wiring with controlled query answers, following this repository's component-test patterns. Verify the exact displayed value and delta, retained daily trend, current denominator loading/failure, prior denominator loading/failure, null headline, and true zero rate. Use query-result stubs or a controlled query cache to isolate these cases without adding a global fake-server override API. Keep unrelated tiles visible when a weighted tile fails.

Extend `apps/web/e2e/overview/overview.spec.ts` with a numerical check of the bounce headline in both the initial server HTML and the hydrated browser. Obtain daily rates and counts from the fake for the exact same UTC ranges and compute the expected value independently as sum(rate times count) divided by sum(count). The default fake's rates are synthetic; unequal/zero-traffic semantics belong in the controlled unit fixtures. Assert that Reports with explicit matching `from` and `to` dates and no filters agrees, that the daily sparkline is still present, and that opening Bounce rate in Explorer preserves `route=sessions`, `measure=bounce_rate`, and daily grain. The existing server-HTML test only checks for titles and a stat-value marker, so strengthen it to check this tile's number. Milestone acceptance is the focused component and browser checks plus repository type, lint, and format checks.

## Concrete Steps


Run commands from the repository root, `/Users/shinzui/Keikaku/bokuno/kansoku-project/kansoku-ui`. The checked-in `README.md` describes the environment: enter `nix develop` if the required Bun and Node tools are unavailable, then use `bun install --frozen-lockfile` if dependencies are absent. For browser tests, install Chromium once with `bunx playwright install chromium`. Do not upgrade dependencies for this fix.

Before and during Milestone 1, run the existing focused suites:

```bash
bun run test apps/web/src/features/overview/queries.test.ts apps/web/src/features/reports/figures.test.ts packages/charts/src/stat-tile.test.tsx packages/charts/src/transform/reduce.test.ts
```

The creation baseline was:

```text
Test Files  4 passed (4)
Tests       24 passed (24)
```

Add the regression assertions before changing the calculation where practicable, observe the numerical failure, and then make them pass. A new helper being absent is not the intended numerical regression evidence.

After wiring Milestone 2, run:

```bash
bun run test apps/web/src/features/overview/queries.test.ts apps/web/src/features/overview/overview-page.test.tsx apps/web/src/features/reports/figures.test.ts packages/charts/src/stat-tile.test.tsx packages/charts/src/transform/reduce.test.ts
bun run --filter @kansoku-ui/web test:e2e --project=overview
bun run check
git diff --check
```

Expect all selected tests to pass, all check commands to exit zero, and no whitespace errors. Playwright's configuration starts the fake on port 8090 and the application on port 3000, using its fake connection configuration. Ensure those ports are available or already running that same test configuration; do not stop unrelated processes. The browser suite's HTML, hydration, Reports comparison, and Explorer assertions supply the end-to-end acceptance, beyond compilation.

For a manual fake-backed check, run these in two terminals at the repository root:

```bash
bun run fake
```

```bash
KANSOKU_BASE_URL=http://127.0.0.1:8090 KANSOKU_SERVICE_TOKEN=ksk_s_fake bun run dev
```

Open `http://localhost:3000/`, inspect Bounce rate and its daily trend, then open `/reports` with the same explicit dates and no filters. Compare the displayed bounce percentages. The corrected headline should already be in the HTML before browser hydration.

## Validation and Acceptance


Use controlled current points with rates `[1, 0.5, 0]` and counts `[1, 100, 0]`, matched by three daily bucket strings. The current headline is `51 / 101`, displayed as `50.5%`. Reordering the count points must not change it. Appending more zero-count, zero-rate days must not change it. Use previous rates `[1, 0, 0]` and counts `[1, 3, 0]`, producing `0.25`; the rendered delta must be `+102.0% vs previous 30 days`. The old daily averages give current `0.5` and previous `1 / 3`, and therefore the wrong `+50.0%` delta. These expectations exercise both parts of the original bug.

If all counts are zero or there are no matching points, the headline is null and displays `—`, with no delta for an absent current or previous value. A rate of zero with a positive session count displays `0.0%`, not `—`. A genuine zero prior rate with positive counts retains StatTile's existing “no prior data” behavior. A pending current denominator must not briefly display an arithmetic average; a failed current denominator produces a local error, and a pending or failed previous denominator suppresses the comparison.

The browser check must compare the same connection, half-open date bounds, and filters on Overview and Reports. It must demonstrate a numerical result, preserve the sparkline, and check the initial server response. Other headline aggregations, panel queries, and Explorer navigation retain their current behavior. The deterministic regression suite is required for this fix; the intranet incident's 65.4% is evidence in BUG-2, not a value to hard-code or a result reproduced during plan creation. A real-service release gate remains governed by ADR-5 and is separate from this plan's fake-backed implementation acceptance.

## Idempotence and Recovery


These are local source and test changes with no migrations or saved-resource writes. Focused tests and checks can be rerun. Keep existing work intact and undo only edits introduced for this plan if a different approach is needed. The fake's existing reset helper isolates browser scenarios. Do not alter production data or the shared fake generator just to force the numerical fixture.

When implementation is complete, record evidence against both milestones, triage any implementation friction, and fill Outcomes & Retrospective. Distill only durable decisions into the existing ADR corpus. If committing implementation, use Conventional Commits with an `ExecPlan: docs/plans/22-correct-the-overview-bounce-rate-with-session-weighting.md` trailer. No Intention ID is currently associated with this plan.

## Interfaces and Dependencies


The intended Overview-only interface in `apps/web/src/features/overview/queries.ts` keeps the existing tile identifiers, titles, value kinds, and primary `query(period)`. Sum/average tiles need one answer; the new `aggregate: "session-weighted"` variant also requires `weightQuery(period)`. The exported helpers have this contract:

```typescript
function overviewTileQueries(tile: OverviewTile, period: Period): MetricQuery[]
function combineOverviewTile(
  tile: OverviewTile,
  results: readonly MetricResult[],
): { series: MetricResult; headline: number | null }
```

`MetricQuery` and `MetricResult` come from `@kansoku-ui/api`; `weightedReduce`, `headlineOf`, and `StatTile` come from `@kansoku-ui/charts`. `ChartOptions.statHeadline` already accepts `{ current: number | null; previous: number | null }`. No public chart or wire API extension, dependency version change, backend release, or parent MasterPlan prerequisite is needed. Use Mori before inspecting external dependency APIs if implementation requires more than the established repository patterns.
