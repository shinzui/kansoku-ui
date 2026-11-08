---
id: 23
slug: add-percentile-aggregation-to-the-api-package-the-fake-kansoku-and-the-explorer
title: "Add percentile aggregation to the API package, the fake kansoku and the explorer"
kind: exec-plan
created_at: 2026-11-08T01:14:56Z
intention: "intention_01m6wbcbmee7f8jj69g45ymgnn"
master_plan: "docs/masterplans/4-build-the-health-tab-of-the-reports-page.md"
provenance:
  created_by:
    model: "claude-opus-5-5"
    harness: "claude-code"
    at: 2026-11-08T01:14:56Z
  revisions:
    - model: "claude-opus-5-5"
      harness: "claude-code"
      at: 2026-11-08T05:48:18Z
      mode: "implement"
      note: "M1-M4 implemented; ADR-11 written"
---

# Add percentile aggregation to the API package, the fake kansoku and the explorer

This ExecPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.
Record friction met while implementing in the friction-log bundle as it occurs (see FRICTION.md).


## Purpose / Big Picture

A *percentile* of a set of numbers is the value below which a given share of them fall: the
75th percentile (written *p75*) of page load times is the time that three loads in four beat.
For latency-like numbers (how long a page took to paint, how long a checkout took) a percentile
says far more than an average, which one very slow sample can drag anywhere. Kansoku, the
analytics service this UI reads, now computes exact percentiles of any declared numeric event
property, on its custom-metric route and in saved metric definitions. This UI cannot ask for
them yet: its typed query model, its fake kansoku and its forms know only count, unique count,
sum, average and ratio.

After this plan an analyst can open the explorer, choose the Custom route, pick events and a
numeric property, choose the aggregation **Percentile** and a quantile (p50, p75, p90, p95 or
p99), and see the percentile per day, per group, or over the whole range. They can save that
question as a metric definition from the saved-metrics form or from the explorer, reopen it
with its quantile intact, and run it by name. The Health tab of the Reports page
(`docs/plans/25-show-core-web-vitals-and-the-slowest-pages-on-the-health-tab.md`) is built on
these queries.

To see it working: run the fake kansoku and the app (commands under Concrete Steps), open
`http://localhost:3000/explore`, choose Custom, events `web_vital`, aggregation Percentile,
property `value`, quantile p75, and read a line of daily p75 values; switch the grain to
"Whole range" and read one number. Then open `/saved-metrics/new`, save a p75 definition, and
see it listed as "p75 of value over web_vital".

This plan is a child of `docs/masterplans/4-build-the-health-tab-of-the-reports-page.md`. It has
no prerequisites inside that MasterPlan.


## Progress

- [x] M1 — The query model, wire encoding, explorer search schema, pre-flight checks and saved
  definition schema in `packages/api` carry `aggregation: "percentile"` and `quantile`, with the
  helpers `isPercentileQuery`, `percentileLabel` and `QUANTILE_PRESETS`. Accepted when the new
  cases in `packages/api/src/query/query.test.ts` and `packages/api/src/wire/wire.test.ts` pass.
  Done 2026-11-08: `bunx vitest run` in `packages/api`, 105 passed.
- [x] M2 — The fake kansoku answers ad-hoc and saved percentiles and rejects what kansoku
  rejects. Accepted when the new cases in `packages/testing/src/fake/server.test.ts` pass.
  Done 2026-11-08: the four `percentiles` cases pass (107 in the package).
- [x] M3 — The explorer offers Percentile with a quantile, labels the result, never treats a
  percentile as a size, and says when a bucketed percentile is reduced; ADR-11 records the rule.
  Accepted when the new case in `apps/web/e2e/explore/build-query.spec.ts` passes and ADR-11
  validates strictly.
  Done 2026-11-08: `playwright test --project=explore build-query -g percentile` passes; `okf
  validate docs/adr --strict …` reports 11 concepts.
- [x] M4 — Saved definitions hold a quantile: the form offers Percentile for a simple
  definition, "Save as metric" from a percentile exploration keeps it, and the list and detail
  describe it. Accepted when the new case in `apps/web/e2e/saved/definitions.spec.ts` passes.
  Done 2026-11-08: `playwright test --project=saved definitions` 9 passed; `bun run test` 693
  passed; `bun run check` clean (lint warnings only, all pre-existing).


## Surprises & Discoveries

- 2026-11-08: kansoku decodes `quantile` as a `Maybe Double` Servant query parameter
  (`kansoku-core/src/Kansoku/Metrics/Handler.hs`, `customHandler`) and validates it in
  `kansoku-core/src/Kansoku/Metrics/Custom.hs` (`adHocDefinition`, `validateCustom`). Its messages
  ("percentile requires a finite quantile strictly between zero and one", "quantile is only
  supported for percentile", "percentile and quantile are unsupported in ratios") are copied into
  the fake verbatim. Malformed text fails decoding before the handler; the fake answers it with
  `invalid_query_parameter`, its usual code for malformed values. kansoku also rejects
  `metric=<name>` with `denominatorAggregation`, which the fake did not check before; it does now.
- 2026-11-08: the fake's seed hashes every query parameter, so p75 and p95 of one question would
  have had unrelated values and gaps. `percentilePoints` seeds from the query without `quantile`
  (`seedWithout`), which makes p50 < p75 < p95 in every bucket and group.


## Decision Log

- Decision: Offer five quantile presets (p50, p75, p90, p95, p99) in forms, but carry any
  quantile kansoku accepts (a number strictly between 0 and 1) through URLs and definitions, and
  name it `p<100·q>` (for example `p80`, `p99.9`).
  Rationale: the presets cover every report this initiative needs, a free numeric field invites
  typos, and a definition saved by another client with an unusual quantile must still round-trip
  without being rewritten.
  Date: 2026-11-08
- Decision: A percentile is never summed, weighted or drawn as a share of a whole in the
  browser. Where an existing chart reduces a bucketed series to one number per group (stat tile,
  treemap, ranked bars), it keeps the labelled bucket average it already uses for averages, and
  the explorer adds a notice that this is not the range's percentile and that the Whole range
  grain gives the exact one. Reports figures take every percentile headline from kansoku's
  whole-range answer.
  Rationale: kansoku's guide states that combining daily percentiles does not produce a weekly
  percentile; refusing to draw these kinds at all would make the explorer inconsistent with how
  it already treats averages and daily unique counts, which it labels rather than forbids.
  Date: 2026-11-08
- Decision: Percentile is offered only for simple definitions and ad-hoc custom queries, never
  for either side of a ratio.
  Rationale: kansoku rejects a percentile or a quantile in either ratio component.
  Date: 2026-11-08


## Outcomes & Retrospective

Completed 2026-11-08. An explorer tab asks for `percentile` of a numeric property with a quantile
(p50 to p99 offered, any (0, 1) value round-trips), titles it "Custom · p75 of value", and under a
bucketing grain says that a whole-range number is an average of bucket percentiles; the Whole
range grain gives kansoku's exact value. Saved simple definitions keep their quantile through the
form, "Save as metric", the list and the detail. `packages/api` exports `QUANTILE_PRESETS`,
`percentileLabel` and `isPercentileQuery` for EP-25. The fake answers percentiles with values that
grow with the quantile and rejects every case kansoku's `Custom.hs` rejects. ADR-11 records the
display rule and narrows ADR-7.

The explorer's Property field is a plain input rather than the definition form's datalist; the
browser test types `value`. No friction entries were recorded: every surface behaved as
documented.


## Context and Orientation

The repository is a Bun workspace (root `package.json`) with an application and three
packages. `apps/web` is a TanStack Start application (a React framework with a server); its
server is the only code that calls kansoku. `packages/api` (`@kansoku-ui/api`) is the typed
model of kansoku's HTTP API: zod schemas for what kansoku returns, the `MetricQuery` type for
what the UI asks, and the functions that turn a query into URL parameters. `packages/testing`
(`@kansoku-ui/testing`) holds a deterministic **fake kansoku**: an HTTP server, started with
`bun run fake`, that answers every route kansoku documents with seeded, made-up numbers and
rejects malformed requests with the same problem codes kansoku uses. Every automated test runs
against it. `packages/charts` (`@kansoku-ui/charts`) draws results.

Kansoku lives in the sibling checkout `../kansoku` (`mori://shinzui/kansoku`). Every metric
route answers one shape, a `MetricResult`: `{metric, points: [{bucket, group, value}]}`, where
`bucket` is a time bucket (or `null` for a whole-range answer) and `group` maps each grouping
dimension to its value. The custom-metric route, `GET /metrics/custom`, aggregates any events:
ad hoc with `events`, `aggregation` and (for numeric aggregations) `property`, or by name with
`metric=<saved definition name>`. Saved definitions live at `/metric-definitions`.

What kansoku does for percentiles, from `../kansoku/docs/guides/query-metrics.md` ("Percentiles
and sample counts" and "Saved definitions"; kansoku's IR-7, implemented by its plan 55):

- An ad-hoc percentile is `aggregation=percentile&property=<numeric property>&quantile=<q>`.
  The quantile is required, finite and strictly between 0 and 1, with no default. Malformed
  numeric text is a decoding error; an out-of-range quantile is 400 `invalid_metric`. Every
  other aggregation rejects `quantile`, and both components of a ratio reject percentile and
  quantile. `metric=<name>` combined with `quantile` (or any ad-hoc parameter) is rejected with
  `invalid_metric` ("metric cannot be combined with ad-hoc definition parameters").
- The value is exact (inclusive interpolation, R-7): samples 10, 20, 30, 40 give p50 = 25,
  p75 = 32.5, p95 = 38.5. Each bucket and group is computed from its own samples; "combining
  daily percentiles does not produce a weekly percentile". Empty buckets and groups produce no
  point, never a zero. `timeGrain=none` gives one exact percentile per group over the whole
  range.
- A saved simple definition carries `"aggregation": "percentile"`, `"aggregationProperty"` and
  `"quantile": 0.75`; POST, GET and PUT preserve it, older definitions without `quantile` stay
  valid, and changing it means replacing the definition with PUT.
- The guide recommends pairing a percentile with a `count` request with the same filters plus
  `filter=prop:<property>:set` to know how many samples it rests on. That pairing is a report
  concern (EP-25); this plan only makes the percentile askable.

The files this plan changes, by package:

`packages/api/src/wire/definition.ts` declares `aggregation`, a zod enum of `count`,
`unique_count`, `sum`, `average`, `ratio`, used both for queries and for saved definitions, and
`metricDefinition`, the zod schema of a saved simple definition (`name`, `description`,
`eventNames`, `aggregation`, `aggregationProperty`, `filters`, `groupBy`, `timeGrain`).
`ratioMetric` nests two `metricDefinition`s; `customDefinition` is their union; `savedMetric`
wraps one with an `id` and timestamps.

`packages/api/src/query/model.ts` declares `MetricQuery`, a union with one variant per route;
the `custom` variant has `metric`, `events`, `aggregation`, `property`, `denominatorEvents` and
`denominatorAggregation`. `ROUTE_CAPABILITIES` says `custom` accepts the whole-range grain, and
`acceptsWholeRange` refuses it only for ratios.

`packages/api/src/query/wire.ts`'s `appendRouteOptions` writes each route's own options into
URL parameters (`setText`, `setList`, `setNumber` helpers); `toWireParams` builds the whole
parameter set.

`packages/api/src/query/search.ts` holds `metricQuerySearchSchema`, the zod schema of a query as
it appears in the explorer's URL (a discriminated union by `route`), and `toSearch`/`fromSearch`.
`packages/api/src/query/normalize.ts` builds the stable key that caches answers; it drops only
empty values and documented defaults, so a new `quantile` field flows through it unchanged (but
is worth a test, because two different quantiles must not share a cache entry).

`packages/api/src/query/bounds.ts`'s `checkCustom` is the pre-flight check the explorer shows
before sending a query ("Sum and average need a numeric property.").

`packages/api/src/query/reduction.ts`'s `reductionOf` decides how a bucketed series collapses to
one number per group (`sum`, `average` or `last`); `isAdditiveAcrossGroups` says whether groups
add up. A `custom` query is additive only for ad-hoc `count` and `sum`, so a percentile is
already non-additive and reduces by `average`; this plan keeps that and labels it.

`packages/testing/src/fake/query.ts` parses the common query contract; its `ACCEPTED` table lists
the parameters each route accepts and rejects any other with 400 `unsupported_query_parameter`.
`packages/testing/src/fake/metrics/custom.ts` answers `/metrics/custom`: `AGGREGATIONS` lists
the known aggregations, `custom()` validates ad-hoc parameters and dispatches, `fromDefinition()`
runs a saved one, and `shapedSeries()` produces values (an `average` gets values between 1 and
100 with a mean over the whole range; others get counts). `packages/testing/src/fake/store.ts`
validates and stores definitions in memory (`validateSimple`, `validateDefinition`), cleared by
`POST /__fake/reset`. `packages/testing/src/fake/metrics/shared.ts` has `seriesPoints`, whose
`wholeRange` option (`"sum" | "distinct" | "mean"`) says how a whole-range point relates to the
daily ones. The fake's event catalog `packages/testing/contracts/events.json` is kansoku's
catalog version 5 and already declares `web_vital` v1 with a numeric `value` property, so the
property picker offers `value` for `web_vital`.

In `apps/web/src/features/explore/` (the explorer, one query per tab, state in the URL):
`query-panel.tsx` renders the Custom route's ad-hoc fields (an `EventPicker`, an "Aggregation"
`SimpleSelect` over the five aggregations, a "Property" input shown for sum and average, and
denominator events for ratio); `routes.ts` describes each route (`custom` has `valueKind:
"count"`); `composition.ts` declares `metricVariantSchema`, the shape of a second metric composed
into one chart, which repeats the custom fields and so needs `quantile` too;
`compose-metrics.tsx` builds those variants; `result-panel.tsx` draws the answer and is where a
notice about the result belongs; `search.ts` is the tab's search schema built on
`metricQuerySearchSchema`.

In `apps/web/src/features/definitions/`: `definition-schemas.ts` holds the form value
(`ComponentValue` with `aggregation: SimpleAggregation`, `aggregationProperty`; the form value
adds `kind: "simple" | "ratio"` and both ratio sides), its validation (`checkComponent`), the
conversions `toWireDefinition`/`fromWireDefinition`, and `describeDefinition` ("sum of amount
over payment_completed by prop:plan, daily"). `definition-form.tsx` renders it (`AGGREGATIONS`
list, `ComponentEditor`, `PropertyField` with a datalist of the numeric properties the selected
events declare). `from-query.ts`'s `definitionFromQuery` turns an exploration into a form value
for "Save as metric". `packages/charts/src/definitions/part-to-whole.ts`'s `isMagnitude` decides
whether a treemap may draw a result as areas; it already excludes `average` and `ratio`.

Tests: unit tests use Vitest (`bun run test` at the root runs every package). Browser tests use
Playwright from `apps/web` (`bun run test:e2e --project <name>`); the `explore` project's specs
are in `apps/web/e2e/explore/` (fixtures in `apps/web/e2e/explore/fixtures.ts`) and the `saved`
project's in `apps/web/e2e/saved/` (`definitions.spec.ts`). Each test resets the fake first.

ADRs relevant to this work, in `docs/adr/` (an OKF bundle governed by `docs/adr/profile.dhall`;
new records take the next `ADR-N` handle, are listed in `docs/adr/index.md` and logged in
`docs/adr/log.md`):

- [ADR-7](../adr/0007-what-the-ui-deliberately-does-not-do.md) lists what the UI does not do. Its
  clause "histograms, box plots, and arbitrary percentiles stay excluded because no answer holds
  their data" is no longer true for percentiles: kansoku now answers them exactly. This plan
  supersedes that clause with ADR-11 and amends ADR-7's sentence to point at it, the same way
  [ADR-8](../adr/0008-a-chart-may-combine-several-aggregate-answers.md) narrowed ADR-7 for
  scatters.
- [ADR-3](../adr/0003-metricchart-is-the-single-chart-boundary.md): `reductionOf` is the one rule
  for collapsing a series, and charts must be honest about the data behind them.
- [ADR-5](../adr/0005-a-fake-kansoku-is-the-default-backend-and-a-real-one-gates-releases.md):
  the fake must reject what kansoku rejects, so tests catch a malformed query before a release.
- [ADR-1](../adr/0001-the-start-server-is-the-only-kansoku-caller.md): queries reach kansoku only
  through the Start server; nothing here changes that.

Cross-repository: `mori://shinzui/kansoku/okf/adrs/concepts/ADR-20` (custom metric definitions
and bounded OR filters; kansoku's record of saved definitions, including the percentile
aggregation and its quantile).


## Plan of Work


### Milestone 1: percentiles in the API package

At the end of this milestone the typed model can express a percentile query and a percentile
definition, encode it on the wire, carry it in an explorer URL, and pre-check it.

In `packages/api/src/wire/definition.ts`, add `"percentile"` to the `aggregation` enum and fix
its comment (ratio is custom-only; a saved simple definition uses the other five). Add
`quantile: z.number().nullish()` to `metricDefinition`, so a definition read from kansoku keeps
it and an older one without it still parses. In `packages/api/src/query/model.ts`, add
`quantile?: number` to the `custom` variant of `MetricQuery`. In
`packages/api/src/query/wire.ts`, write it with `setNumber(params, "quantile", query.quantile)`
after `property`. In `packages/api/src/query/search.ts`, add `quantile: z.number().gt(0).lt(1)
.optional()` to the custom variant of `metricQuerySearchSchema`, so a URL with a bad quantile is
rejected on parse rather than sent.

In `packages/api/src/query/bounds.ts`'s `checkCustom`, when `aggregation` is `percentile`
require a property ("A percentile needs a numeric property.") and a quantile strictly between 0
and 1 (field `quantile`, "Choose a quantile between 0 and 1, for example 0.75 for p75."); when
it is anything else and `quantile` is set, report the `quantile` field ("Only a percentile takes
a quantile."); and add `quantile` to the list of ad-hoc fields a saved `metric` cannot be
combined with.

Add a small module, `packages/api/src/query/percentile.ts`, exported through
`packages/api/src/query/index.ts` and the package root, with three exports the explorer, the
definitions form and EP-25 share:

```typescript
/** The quantiles forms offer, in order; any other kansoku accepts still round-trips. */
export const QUANTILE_PRESETS: readonly number[] = [0.5, 0.75, 0.9, 0.95, 0.99]

/** "p75" for 0.75, "p99.9" for 0.999: the quantile as a percentile name, without float noise. */
export function percentileLabel(quantile: number): string

/** Whether a query asks kansoku for an ad-hoc percentile (a saved metric's aggregation is unknown). */
export function isPercentileQuery(query: MetricQuery): boolean
```

`percentileLabel` must turn 0.75 into `p75`, 0.9 into `p90`, 0.999 into `p99.9` and 0.5 into
`p50` (round `q * 100` to at most three decimals and drop trailing zeros, so 0.07 does not read
`p7.000000000000001`).

Acceptance: extend `packages/api/src/query/query.test.ts` with the wire parameters of a
percentile query (`aggregation=percentile&property=value&quantile=0.75`), the pre-flight
problems above (missing property, missing quantile, quantile 0 and 1, quantile on `sum`,
`metric` with `quantile`), that `normalizeQuery` keys of p75 and p95 differ, that a search object
with `quantile: 1.5` fails `metricQuerySearchSchema`, and `percentileLabel` for the four values
above. Extend `packages/api/src/wire/wire.test.ts` (or its fixtures in
`packages/api/src/wire/__fixtures__/`) with a saved definition body carrying `"quantile": 0.75`
and one without the key, both parsing. Run `bun run test` and `bun run typecheck`; the
typecheck will point at every exhaustive use of `Aggregation` that now needs a decision (for
example the definitions form's `SimpleAggregation` mapping), which Milestones 3 and 4 make.


### Milestone 2: the fake answers percentiles

At the end of this milestone the fake kansoku answers `aggregation=percentile` ad hoc and by
saved name, and rejects every case kansoku rejects, so later browser tests exercise the real
contract.

In `packages/testing/src/fake/query.ts`, add `"quantile"` to the custom route's `ACCEPTED` list.
In `packages/testing/src/fake/metrics/custom.ts`, add `percentile` to `AGGREGATIONS` and read
`quantile` in `custom()`. Validate in kansoku's order and with its codes: a `metric` together
with `quantile` is 400 `invalid_metric` with the existing "metric cannot be combined with
ad-hoc definition parameters" message; a percentile without `property` is `invalid_metric`; a
percentile without `quantile`, or with a quantile that is not finite or not strictly between 0
and 1, is `invalid_metric`; text that is not a number (for example `quantile=abc`) is 400
`invalid_query_parameter`, the fake's code for malformed values (confirm against kansoku's
`kansoku-core/src/Kansoku/Metrics/Handler.hs`, which decodes `quantile` as a number before
compiling, and record what it returns in Surprises & Discoveries if it differs); a `quantile`
on any other aggregation is `invalid_metric`; `aggregation=ratio` or `denominatorAggregation`
equal to `percentile`, or a quantile alongside `denominatorEvents`, is `invalid_metric`.

Give a percentile values that behave like one. In `shapedSeries`, add a branch for
`percentile` that uses `seriesPoints` with non-integer values whose level comes from the seed
and grows with the quantile, for example `level = between(200, 3000, query.seed, "percentile")
* (0.5 + quantile)`, so that for the same query p50 < p75 < p95 in every bucket and group (tests
and screenshots can rely on that ordering), and `wholeRange: "mean"` so the whole-range value
sits among the daily ones as a real p75 would. EP-25 later makes `web_vital` values plausible
per vital through the fake's `prop:metric` vocabulary; this plan does not.

In `packages/testing/src/fake/store.ts`'s `validateSimple`, accept `percentile`: require
`aggregationProperty` and a `quantile` strictly between 0 and 1, reject `quantile` on other
aggregations, and in `validateDefinition` reject a percentile or a quantile on either ratio
component. `fromDefinition` in `custom.ts` passes the stored `quantile` to `shapedSeries`.

Acceptance: extend `packages/testing/src/fake/server.test.ts` with an ad-hoc p75 by day (points
present, non-integer, every value of p95 above p75 for the same parameters), a whole-range p75
(one `bucket: null` point per group), each rejection above with its code, and a saved percentile
definition created with `POST /metric-definitions`, read back with its `quantile`, and run with
`metric=<name>`; plus `metric=<name>&quantile=0.95` rejected. Every answer must still pass the
production wire schema the tests already apply. Run `bun run test`.


### Milestone 3: percentiles in the explorer, and ADR-11

At the end of this milestone an analyst can ask for a percentile in the explorer and read it
correctly labelled.

In `apps/web/src/features/explore/query-panel.tsx`, add `percentile` to the aggregation options
(label "percentile"); show the Property input for `percentile` as for sum and average; and when
`percentile` is chosen show a "Quantile" `SimpleSelect` over `QUANTILE_PRESETS` labelled with
`percentileLabel`, defaulting to 0.75 the moment Percentile is chosen (set it in the same
`onChange`, so the URL never holds a percentile without a quantile). If the state's quantile is
not a preset (it came from a URL), include it as an extra option so it stays selected. Choosing
another aggregation drops `quantile` from the state. Add `quantile: z.number().optional()` to
`metricVariantSchema` in `composition.ts` and carry it wherever `compose-metrics.tsx` copies
`property`, so a composed percentile keeps its quantile.

Wherever the explorer names a custom query for a title, legend or axis (search
`apps/web/src/features/explore/` for `aggregation` and `property`; the result panel and the
composed-metric labels), name an ad-hoc percentile `p75 of value`, using `percentileLabel`.

In `packages/charts/src/definitions/part-to-whole.ts`'s `isMagnitude`, treat `percentile` like
`average` and `ratio` (not a size), so a treemap never draws percentiles as areas.

In `apps/web/src/features/explore/result-panel.tsx`, when `isPercentileQuery(query)` and the
grain is a bucketing grain (not whole range), show one notice under the chart: "Each point is a
p75 of that day's samples. A number shown for the whole range is their average, not the range's
p75; choose Whole range for the exact value." (use the tab's grain and `percentileLabel` in the
text). Reuse whatever notice component the panel already uses for chart notes.

Write ADR-11 in `docs/adr/` (allocate the handle with `okf id next docs/adr --profile
docs/adr/profile.dhall ADR`; file `0011-percentiles-are-kansokus-exact-answers-and-are-never-combined.md`,
status Accepted), titled "Percentiles are kansoku's exact answers and are never combined". Its
context: kansoku computes exact percentiles per bucket and group (kansoku ADR-20, IR-7), so
ADR-7's reason for excluding them no longer holds. Its decision: the UI shows a percentile only
as kansoku answered it, for one bucket and group or for the whole range; it never sums,
averages into a "period percentile", weights, or draws percentiles as parts of a whole; a
report's percentile for a period comes from a whole-range query; where an explorer chart
reduces a bucketed percentile it is labelled as a bucket average and a notice points to the
whole-range grain; a percentile beside its sample count is two answers joined under ADR-8.
Histograms and box plots stay excluded. Amend ADR-7's sentence to read that histograms and box
plots stay excluded and that percentiles are shown as ADR-11 says, update `docs/adr/index.md`
and add an **Addition** line to today's section of `docs/adr/log.md`.

Acceptance: a new test in `apps/web/e2e/explore/build-query.spec.ts` (use its existing fixtures)
opens `/explore`, chooses Custom, events `web_vital`, aggregation percentile, property `value`
(offered by the property datalist), sees the Quantile select read p75, and asserts that the
chart draws a line (assert the kind that drew, as the other explorer specs do), that the URL's
search holds `"quantile":0.75`, that the notice is shown, and that switching to the whole-range
grain hides the notice and shows one value per group. A second assertion chooses p95 and checks
the request the page makes (or the URL) carries `quantile=0.95`. Run
`bun run test:e2e --project explore` and the ADR validation under Concrete Steps.


### Milestone 4: saved percentile definitions

At the end of this milestone a percentile can be saved, read and run by name.

In `apps/web/src/features/definitions/definition-schemas.ts`, add `"percentile"` to
`SimpleAggregation` and a `quantile: number` to `ComponentValue` (default 0.75 in
`emptyComponent`). `checkComponent` requires a property for percentile as for sum and average,
and requires a quantile strictly between 0 and 1. `componentToWire` writes `aggregationProperty`
for percentile and writes `quantile` only for percentile; `componentFromWire` reads
`definition.quantile ?? 0.75`. `checkComponent` for either side of a ratio rejects percentile
("A ratio's sides cannot be percentiles."), although the form never offers it there.
`describeDefinition` describes a percentile as `p75 of value over web_vital` (with the existing
grouping and grain suffixes).

In `apps/web/src/features/definitions/definition-form.tsx`, add Percentile to `AGGREGATIONS`
for the simple kind only (the ratio sides' `ComponentEditor` gets the list without it), show
`PropertyField` for it, and show a Quantile select over `QUANTILE_PRESETS` (plus the current
value if it is not a preset). In `from-query.ts`, carry `query.quantile` into the simple form
value when the exploration's aggregation is percentile.

Any screen that shows a saved definition's aggregation (the saved-metrics list and detail sheet;
search `apps/web/src/features/definitions/` and `apps/web/src/routes/_shell/saved-metrics/` for
`describeDefinition` and `aggregation`) uses `describeDefinition`, so it follows.

Acceptance: a new test in `apps/web/e2e/saved/definitions.spec.ts` creates a definition named
`web_vital_p75` (events `web_vital`, aggregation Percentile, property `value`, quantile p75) in
`/saved-metrics/new`, sees it listed as "p75 of value over web_vital", reopens it and sees p75
selected, changes it to p95, saves, and reads the fake's `GET /metric-definitions` (through the
page or the fake's API) with `"quantile": 0.95`; then opens it in the explorer by name and sees a
chart. A second test saves a percentile exploration with "Save as metric" and finds the quantile
in the form. Unit tests in `apps/web/src/features/definitions/definitions.test.ts` cover
`toWireDefinition`/`fromWireDefinition` round-trips with and without `quantile` and the ratio
rejection. Run `bun run test`, `bun run test:e2e --project saved` and `bun run check`.


## Concrete Steps

From `/Users/shinzui/Keikaku/bokuno/kansoku-project/kansoku-ui`:

```bash
bun run fake        # terminal 1: the fake kansoku
bun run dev         # terminal 2: http://localhost:3000
bun run test
bun run typecheck
bun run test:e2e --project explore
bun run test:e2e --project saved
bun run check
okf validate docs/adr --strict --profile docs/adr/profile.dhall --profile-enforce --log-enforce
```

To see a percentile from the fake by hand while it runs (it listens on port 8090 unless
`FAKE_PORT` or `--port` says otherwise):

```bash
curl --get "http://127.0.0.1:8090/metrics/custom" -H "Authorization: Bearer ksk_s_fake" \
  --data-urlencode from=2026-10-01 --data-urlencode to=2026-10-08 \
  --data-urlencode events=web_vital --data-urlencode aggregation=percentile \
  --data-urlencode property=value --data-urlencode quantile=0.75
```

Expect a `MetricResult` with seven daily points; the same request with `quantile=1` returns 400
with `"code":"invalid_metric"`.

Commit at each accepted milestone with Conventional Commits and the trailers:

```text
feat(api): ask kansoku for percentiles of a numeric property

MasterPlan: docs/masterplans/4-build-the-health-tab-of-the-reports-page.md
ExecPlan: docs/plans/23-add-percentile-aggregation-to-the-api-package-the-fake-kansoku-and-the-explorer.md
Intention: intention_01m6wbcbmee7f8jj69g45ymgnn
```


## Validation and Acceptance

The plan is accepted when, against the fake kansoku: an explorer tab with Custom, `web_vital`,
Percentile, `value`, p75 draws a daily line labelled "p75 of value", says that a range number
is an average of daily p75s, and shows one exact value per group at the Whole range grain; the
URL round-trips the quantile; a saved p75 definition is listed as "p75 of value over web_vital",
reopens with p75 selected, saves p95 and is stored with `"quantile": 0.95`, and runs by name;
the pre-flight checks, the fake and the definition form refuse a percentile without a property
or quantile, a quantile outside (0, 1), a quantile on another aggregation, and a percentile in a
ratio, with kansoku's codes where kansoku answers. All existing unit and browser tests still
pass (`bun run test`, `bun run test:e2e`), and ADR-11 validates strictly.

The representative producer/consumer check for the MasterPlan's "Percentile queries"
integration point is Milestone 3's explorer test: it exercises `MetricQuery`, `toWireParams`,
the Start server's call and the fake's answer together. EP-25 consumes the same path.

The real-kansoku comparison of a p75 is part of the MasterPlan's release gate, not of this plan.


## Idempotence and Recovery

Every change is additive: new enum values, optional fields and new branches. Definitions saved
before this plan have no `quantile` and keep parsing. Tests reset the fake before each case, so
reruns are clean; saved definitions created by hand in the fake vanish on `POST /__fake/reset`
or a restart. If a milestone is abandoned halfway, the typecheck lists every place the new
`percentile` value is not yet handled; finishing those or reverting the enum change returns the
tree to green.


## Interfaces and Dependencies

No new library is needed (zod, Vitest and Playwright are already in use).

This plan defines, for `docs/plans/25-show-core-web-vitals-and-the-slowest-pages-on-the-health-tab.md`
and any later consumer:

- `Aggregation` in `packages/api/src/wire/definition.ts` includes `"percentile"`;
  `MetricDefinition` has `quantile?: number | null`.
- The `custom` variant of `MetricQuery` in `packages/api/src/query/model.ts` has
  `quantile?: number`, sent as the `quantile` URL parameter; a whole-range percentile is
  `timeGrain: "none"` (already accepted for non-ratio custom queries).
- `QUANTILE_PRESETS`, `percentileLabel(quantile)` and `isPercentileQuery(query)` exported from
  `@kansoku-ui/api` (module `packages/api/src/query/percentile.ts`).
- The fake kansoku answers `aggregation=percentile` with values that grow with the quantile and
  validates as kansoku does; per-vital realism for `web_vital` is EP-25's to add in the fake's
  vocabulary.
- ADR-11, "Percentiles are kansoku's exact answers and are never combined", which EP-25's figures
  follow (period headlines from whole-range queries).

Prerequisites: none inside `docs/masterplans/4-build-the-health-tab-of-the-reports-page.md`.
Externally it relies on kansoku's delivered
`mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-7` (percentile aggregation, kansoku
plan 55), whose contract is in `../kansoku/docs/guides/query-metrics.md`.
