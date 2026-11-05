---
id: 16
slug: add-part-to-whole-and-change-charts-treemap-diverging-lifecycle-and-waterfall
title: "Add part-to-whole and change charts: treemap, diverging lifecycle, and waterfall"
kind: exec-plan
created_at: 2026-11-05T03:19:50Z
intention: intention_01m6n0hr0rex1bbp51e8jh1wcx
master_plan: "docs/masterplans/2-expand-the-chart-library-with-cohort-analyses-and-richer-chart-forms.md"
provenance:
  created_by:
    model: "claude-fable-5-1"
    harness: "claude-code"
    at: 2026-11-05T03:19:50Z
  revisions:
    - model: "claude-opus-5-5"
      harness: "claude-code"
      at: 2026-11-05T06:19:19Z
      mode: "implement"
      note: "Implemented EP-16"
---

# Add part-to-whole and change charts: treemap, diverging lifecycle, and waterfall

This ExecPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.
Record friction met while implementing in the friction-log bundle as it occurs (see FRICTION.md).


## Purpose / Big Picture

Three questions are badly served by the charts this UI has. "How does the total divide by
source, and within each source by plan?" has only a donut, which shows one dimension and is
unreadable past six slices. "Is the user base growing or shrinking?" is what kansoku's
lifecycle answer is for — each day's new, returning, and resurrecting users, and the dormant
ones who dropped away — but the UI stacks all four upward, so people leaving make the bar
taller. And "events went from 40,000 to 46,000; which sources did that?" has no chart at
all: the analyst reads two tables.

After this plan the explorer offers three more chart kinds. A **treemap** fills a rectangle
with one tile per group, sized by value; with two grouping dimensions the tiles nest, plan
inside source. **Diverging** is the new default for lifecycle: new, returning, and
resurrecting users stack above the axis, dormant users hang below it, and a line traces the
net change. A **waterfall** shows what made a number change: for lifecycle, new plus
resurrecting minus dormant equals the net change over the range; for any additive metric
grouped by one dimension, it starts at the previous period's total, steps up or down by
each group's change, and lands on this period's total.

To see it: `bun run dev`, open Explore; group Events by Source and then by a property and
choose Treemap; choose the Lifecycle metric; choose Waterfall on Lifecycle and on Events
grouped by Source. The overview page's lifecycle panel also draws diverging.
`bun run test:e2e --project charts`, `--project explore`, and `--project overview` pass.


## Progress

- [x] M1 — Treemap: the kind is registered for answers grouped by one or two dimensions,
  sizes tiles by the value reduced over the range, nests the second dimension inside the
  first, and says when groups can overlap. Accepted when its transform tests pass and the
  `treemap-two-dimensions` screenshots have been read.
- [x] M2 — Diverging lifecycle: the kind is registered as the default for ungrouped
  lifecycle answers, draws dormant below the axis and a net line, and the overview's
  lifecycle panel uses it. Accepted when its tests pass, the `diverging-lifecycle`
  screenshots have been read, and the overview suite passes.
- [x] M3 — Waterfall: the kind is registered for lifecycle answers and, with the previous
  period, for additive answers grouped by one dimension. Accepted when its tests pass, the
  `waterfall-lifecycle` and `waterfall-sources` screenshots have been read, and
  `apps/web/e2e/explore/part-to-whole.spec.ts` passes.


## Surprises & Discoveries

- 2026-11-05: on `@tanstack/charts` 1.1.0 a tile a rounding error past the plot's edge throws, which
  fractional values such as `revenue.grouped` reach, and which would take the result panel with it.
  The MasterPlan notes 1.2.0 fixes this but it is under the seven-day gate until 2026-11-08, so
  `paddingOuter: 1` keeps every tile a pixel inside; `metric-chart.test.tsx` stresses it with awkward
  fractions. A later pin move can drop that option.
- 2026-11-05: `MetricChart` printed "Dashed: previous period" under any kind given a comparison, so
  the sources waterfall claimed a dashed line it does not draw, and so did every stacked kind with
  the Compare switch on, since MasterPlan 1. Reading the screenshot found it. A definition now
  declares `dashedComparison`, set for line, area, and column, the kinds that draw one.


## Decision Log

- Decision: Dormant users are negated only for drawing. The tooltip, the table, and the CSV
  show kansoku's positive counts.
  Rationale: Kansoku reports `dormant` as a non-negative count
  (`mori://shinzui/kansoku/okf/adrs/concepts/ADR-14`). The chart places it below the axis
  because it is a loss; the number itself is not negative and must not be exported as one.
  Date: 2026-11-04

- Decision: The contribution waterfall is offered only for metrics that are additive across
  groups, as `isAdditiveAcrossGroups(query)` reports.
  Rationale: The steps must add up from the previous total to the current one. That holds
  for events, page views, revenue, and session counts, where each event belongs to one
  group. It does not hold for unique users by channel, where a person can appear in two
  groups; a waterfall there would show steps that do not sum, and the kind is withheld.
  Date: 2026-11-04

- Decision: The treemap is offered for unique-count metrics too, with a notice that groups
  can overlap, and is withheld for rates and durations.
  Rationale: Comparing the sizes of groups is useful even when they overlap, as long as the
  chart does not claim they sum to a whole. A tile sized by a bounce rate or a duration
  compares nothing meaningful.
  Date: 2026-11-04

- Decision: A lifecycle answer grouped by a dimension keeps today's kinds; diverging and the
  lifecycle waterfall are for the ungrouped answer.
  Rationale: Four statuses times several groups in one diverging stack is unreadable, and
  small multiples of it are a later refinement nobody asked for.
  Date: 2026-11-04


## Outcomes & Retrospective

Complete on 2026-11-05. A treemap divides a total across one or two dimensions, with the second
nested in the first, and says so when its groups overlap or when it was reduced. Lifecycle now opens
in Diverging, in the explorer and on the overview, with dormant users below the axis and a net line;
the table, the CSV, and the tooltip keep kansoku's positive counts. A waterfall shows lifecycle's net
change, and for an additive metric walks from the previous period's total to the current one, with
the current total asserted to equal the sum of the steps. Rates and durations get neither kind, and
unique counts get a treemap with its overlap notice but no waterfall, because their steps would not
add up. Every picture was read in both themes.


## Context and Orientation

**The repository.** A bun workspace: `apps/web` (a TanStack Start application),
`packages/api` (`@kansoku-ui/api`), `packages/charts` (`@kansoku-ui/charts`, every chart;
the only package that imports `@tanstack/charts`), `packages/ui`, and `packages/testing`
(a fake kansoku server and JSON fixtures). Run commands from the repository root inside the
Nix dev shell: `bun run check`, `bun run test` (vitest; never a bare `bun test`),
`bun run test:e2e` (Playwright; it starts the fake and the app), `bun run dev`.

**Answers.** A kansoku answer is a `MetricResult`: `{metric, points: [{bucket, group,
value}]}`; `bucket` is a UTC time bucket or `null`, and `group` holds the dimensions the
query grouped by (up to two) plus keys a route adds itself. `/metrics/lifecycle` returns,
for each day, four points whose `group.status` is `new` (first active that day),
`returning` (active that day and the day before), `resurrecting` (active that day after an
inactive day, with earlier activity), or `dormant` (active the day before, inactive that
day). All four are non-negative counts; new plus returning plus resurrecting is that day's
active users, so new plus resurrecting minus dormant is the change in active users from
the day before. An answer is **additive
across groups** when every event or session falls in exactly one group value, so the groups
sum to the ungrouped total.

**The chart package.** Screens render `MetricChart` with a result, a kind, and
`ChartOptions`. `toSeries` in `packages/charts/src/transform/series.ts` groups points into
series and folds everything past `topN` into `(other)`. Builders live under
`packages/charts/src/definitions/`: `temporal.ts` shows stacked columns (`barY` with
`layout: stack({order})` over a band scale of buckets, a `ruleY([0])`, and a line drawn
over the same band scale for the comparison), `categorical.ts` the donut and bar, and
`interactions.ts` `seriesColor(index)` (the eight categorical colour tokens) and
`seriesColorScale(labels, hidden, setHidden)` (a colour scale with a toggling legend).
`groupValueLabel` in `format.ts` prints a missing group value as `(missing)` and an empty
one as `(empty)`. The overview page's panels are declared in
`apps/web/src/features/overview/queries.ts` (`OVERVIEW_PANELS`); its lifecycle panel names
the kind `column-stacked`.

**What the foundation plan provides.** This plan requires
`docs/plans/11-add-a-chart-kind-registry-composed-chart-inputs-and-a-chart-options-panel.md`
to be complete. From it:

- A chart kind is a `ChartKindDefinition`: `{id, label, family, order, when?, requires?,
  draw, height?, brush?, select?, notice?}`, in an array exported from a file under
  `packages/charts/src/definitions/` and spread into `KIND_DEFINITIONS` in
  `packages/charts/src/registry.ts`; the id is also appended to `CHART_KINDS` in
  `packages/charts/src/kinds.ts`. `order` maps a **result shape** to the kind's position
  among that shape's kinds, lowest first and the lowest being the default. The shapes used
  here: `"lifecycle"` (today line 10 through column-normalized 70, heatmap 80, table 1000),
  `"grouped-series"` (the same kinds), and `"values"` (unbucketed with groups: bar 10,
  donut 20, table 1000). `when(context)` is a further condition; `context` has the
  `result`, the `query` when the screen passed one, and `comparison`.
- `requires(context)` may return `{comparison: true}`: the explorer then loads the range of
  equal length just before the tab's range and passes it as `options.comparison = {result,
  label}`; until it arrives `MetricChart` shows a waiting placeholder, and the kind is
  offered only where the screen can compare.
- `draw(context)` receives the series, rows, options, grain, value kind, the result, the
  query, the comparison, `reduction` (`"sum"`, `"average"`, or `"last"`: how a bucketed
  answer honestly collapses to one number per group, from `reductionOf(query)` in
  `@kansoku-ui/api`), and `additive` (`isAdditiveAcrossGroups(query)`; true when no query
  was passed). `reduceResult(result, reduction)` and `reductionLabel(reduction, grain)` are
  in `packages/charts/src/transform/reduce.ts`; `dimensionsOf(result)` lists the grouping
  dimensions without structural keys.
- The chart options panel's "Series limit" sets `options.topN`.
- Gallery scenarios: entries `{name, build(fixtures) => {result, kind, options, query?}}`
  in a file under `apps/web/src/routes/dev/-scenarios/`, spread into `SCENARIOS`, drawn at
  `/dev/charts?scenario=<name>`; `shootScenario(name)` in `apps/web/e2e/charts/fixtures.ts`
  screenshots one in light and dark. The fixture `events.grouped.previous` is the period
  before `events.grouped`.

**The library.** `@tanstack/charts` 1.x. `treemap` from `@tanstack/charts/hierarchy/treemap`
lays out a hierarchy given either a `path` with a `delimiter` or a `nodeId` and `parentId`
per row, plus a `value`; it takes `method` (squarify by default), `paddingInner`,
`paddingOuter`, `label`, and `color`. `stack()` defaults to a diverging offset, so negative
values stack downward from zero. `barY` accepts `y1` and `y2` for a floating bar, which is
how a waterfall step is drawn; the library also ships a `waterfall` row transform
(`@tanstack/charts/transform/waterfall`). Release 1.2.0 fixed treemap rounding at the
plot's edges; the pin and when it moves are the foundation plan's. The local corpus
(`mori://TanStack/charts`, checked out at `/Users/shinzui/Keikaku/hub/tanstack/tanstack-charts-project/charts`; inside that checkout, see
`docs/reference/transforms.md` and the hierarchy examples) follows a newer release than the
pin, so confirm option names in `packages/charts/node_modules/@tanstack/charts/dist/`.

**Decisions that bind this plan.**
[ADR-3](../adr/0003-metricchart-is-the-single-chart-boundary.md): screens never author a
definition; colour follows the series and is never the only carrier; a table is one click
away. [ADR-5](../adr/0005-a-fake-kansoku-is-the-default-backend-and-a-real-one-gates-releases.md):
visual work is accepted by reading the screenshot.
[ADR-7](../adr/0007-what-the-ui-deliberately-does-not-do.md): a chart must be honest about
the data behind it, which is why the two honesty rules in the Decision Log exist. From
kansoku: `mori://shinzui/kansoku/okf/adrs/concepts/ADR-14` (the lifecycle statuses).


## Plan of Work

The three kinds go in one new file, `packages/charts/src/definitions/part-to-whole.ts`,
exporting `partToWholeKinds`, with transforms in
`packages/charts/src/transform/part-to-whole.ts` and tests beside it. None of the three is
offered for a composed answer, one whose points carry a reserved `@` key because several
answers were combined (`partKeyOf(result)` from the foundation plan returns that key):
every `when` below also requires `partKeyOf(context.result)` to be undefined. A lifecycle
answer compared across cohorts has no grouping dimension, and without this rule the
diverging chart would stack every cohort's statuses into one bar.

### Milestone 1 — treemap

`toTreemap(result, reduction, topN)` reduces the answer with `reduceResult` (an unbucketed
answer passes through), drops groups whose value is not positive and counts them, and
returns `{nodes, total, dropped}`. With one dimension the nodes are a root and one leaf per
group value. With two, the first dimension's values are parents and each leaf is a pair;
build ids from the group values' positions (`"1"`, `"1.3"`), never from their text, because
values such as `/pricing` contain the characters a path delimiter would use. Each leaf has
`{id, parentId, label, top, value, share}`, where `top` is its first-dimension label and
`share` its part of the total. Keep the `topN` largest first-dimension groups (default 12)
and fold the rest into `(other)`.

`treemapDefinition(context)` passes the nodes to `treemap` with `nodeId` and `parentId`,
colours tiles by `top` through a scale whose range is `seriesColor(index)`, labels a tile
with its label and formatted value where the tile is large enough (the library's `label`
option decides; do not shrink text below the chart's base size), and gives a tooltip
"web › pro: 1,234 (12.3%)". Register `treemap`: label `Treemap`, family `share`, `order:
{"grouped-series": 110, values: 25}`, `select: false`, and `when` one or two dimensions,
at least two positive leaves, and, when the context has a query, a metric that is a
magnitude: not `conversion`, not `sessions` with the measure `bounce_rate` or
`average_duration_seconds`, not `custom` with the aggregation `average` or `ratio`, and not
a saved custom metric. `notice` returns, joined: "Each tile is the {total | daily average}
over the range." for a bucketed answer; "Groups can overlap, so tiles compare sizes and do
not sum to a whole." when `context.additive` is false; and "{n} groups with no positive
value are not drawn." when any were dropped.

Add the `treemap` row to the grouped and grouped-values fixtures in
`packages/charts/src/kinds.test.ts`, the scenario `treemap-two-dimensions` over
`events.grouped2` in `apps/web/src/routes/dev/-scenarios/part-to-whole.ts`, and its
screenshots in a new `apps/web/e2e/charts/part-to-whole.spec.ts`.

### Milestone 2 — diverging lifecycle

`toLifecycle(result)` returns `{rows, net}`: a row per point, `{rowKey, bucket, date,
status, value, signed, point}`, with `signed` equal to `value` except for `dormant`, where
it is `-value`; and a `net` row per bucket, `new + resurrecting − dormant`.
`divergingDefinition(context)` draws `barY` over a band scale of buckets with `y: "signed"`,
`color: "status"`, and `layout: stack({order: ["returning", "new", "resurrecting",
"dormant"]})`, a `ruleY([0])`, and a `lineY` of the net over the same band scale in
`currentColor`. The colour scale is `seriesColorScale` over the four statuses in a fixed
order, so each status keeps its colour and the legend toggles them. The y-axis prints
absolute values. The grouped tooltip for a day lists "New 35", "Returning 146",
"Resurrecting 25", "Dormant 55", and "Net +5", with dormant positive. Register `diverging`:
label `Diverging`, family `change`, `order: {lifecycle: 5}`, `brush: "band"`, `when` the
answer has no grouping dimension (`dimensionsOf(result).length === 0`). A click on a bar
selects its point; a filled or net row has none.

Change the lifecycle panel in `apps/web/src/features/overview/queries.ts` to the kind
`diverging`, update the lifecycle row of the matrix in `kinds.test.ts` (Diverging first),
add the scenario `diverging-lifecycle` over the `lifecycle` fixture, and shoot it. Run the
`overview` and `explore` Playwright projects and correct, knowingly, any expectation that
lifecycle opens as a line or a stacked column.

### Milestone 3 — waterfall

`toWaterfall` has two forms, both returning ordered rows `{key, label, start, end, delta,
kind}` with `kind` one of `"increase"`, `"decrease"`, or `"total"`. For a lifecycle answer:
sum each status over the buckets, then "New" (up from zero), "Resurrecting" (up),
"Dormant" (down), and "Net change" (a total bar from zero to the running value);
"Returning" is left out and the notice says why: "Returning users neither join nor leave."
For a grouped answer with a comparison: reduce both periods with `"sum"`, treat a group
absent from one period as zero there, and produce "Previous" (a total at the previous
sum), one step per group ordered by the size of its change, keeping the `topN` largest
(default 8) and folding the rest into `(other)`, and "Current" (a total, which must equal
the previous total plus every step; the test asserts it).

`waterfallDefinition(context)` draws `barY` with `x: "label"` over a band scale in row
order, `y1: "start"`, `y2: "end"`, and `color: "kind"` through a three-entry scale
(increase and decrease from two categorical tokens, total from the foreground at reduced
opacity), a `ruleY([0])`, a thin `link` from each bar's end to the next bar's start, and a
`text` label above each step with its signed change ("+1,234", "−321") and above each total
with its value, so direction never rests on colour alone. Register `waterfall`: label
`Waterfall`, family `change`, `order: {lifecycle: 95, "grouped-series": 120, values: 40}`,
`select: false`, `requires` returning `{comparison: true}` except for the lifecycle shape,
and `when`: for lifecycle, no grouping dimension; otherwise exactly one dimension and a
metric that is additive across groups (`isAdditiveAcrossGroups(context.query)`, or true
when the context has no query, as in the gallery).

Add the scenarios `waterfall-lifecycle` (the `lifecycle` fixture) and `waterfall-sources`
(`events.grouped` with `events.grouped.previous` as `options.comparison`), shoot them, and
write `apps/web/e2e/explore/part-to-whole.spec.ts` against the fake at fixed ranges: Events
grouped by Source then by `prop:plan` offers Treemap and draws tiles; Lifecycle opens in
Diverging with bars below the axis; Waterfall on Lifecycle shows four bars; Events grouped
by Source offers Waterfall, shows the waiting placeholder, then bars from "Previous" to
"Current"; Users grouped by Source does not offer Waterfall but does offer Treemap with the
overlap notice.


## Concrete Steps

From the repository root, inside the dev shell:

```bash
bun run check
bun run test
bun run test:e2e --project charts
bun run test:e2e --project explore
bun run test:e2e --project overview
```

All pass before any change. To look at the work:

```bash
bun run dev
```

Open `http://localhost:3000/dev/charts?scenario=treemap-two-dimensions`,
`?scenario=diverging-lifecycle`, `?scenario=waterfall-lifecycle`, and
`?scenario=waterfall-sources`, each in both themes. For the lifecycle fixture, 2026-07-01
has 35 new, 146 returning, 25 resurrecting, and 55 dormant users, so that day's bar reaches
206 above the axis and 55 below, and its net is +5. New screenshot tests fail on their
first run while writing baselines; open the images under
`apps/web/e2e/charts/part-to-whole.spec.ts-snapshots/`, read them, and run again.

Commit at each milestone with Conventional Commits and both trailers:

```text
feat(charts): draw lifecycle with dormant users below the axis

MasterPlan: docs/masterplans/2-expand-the-chart-library-with-cohort-analyses-and-richer-chart-forms.md
ExecPlan: docs/plans/16-add-part-to-whole-and-change-charts-treemap-diverging-lifecycle-and-waterfall.md
```


## Validation and Acceptance

M1: `toTreemap` tests cover one dimension, two dimensions with a value containing `/`, a
missing and an empty group value kept distinct, a non-positive value dropped, and folding
past the limit. The screenshot shows four coloured blocks, one per source, each divided by
plan, with legible labels on the large tiles in both themes.

M2: `toLifecycle` tests assert the signs and the net for the first fixture day (+5). The
screenshot shows dormant below the axis in its own colour and a net line crossing the
bars; the tooltip prints dormant as a positive number. The overview's lifecycle panel draws
the same form.

M3: `toWaterfall` tests assert that the lifecycle steps end at new plus resurrecting minus
dormant, that the contribution form's current total equals the previous total plus the
steps, and that a group present in one period only becomes a full step.
`apps/web/e2e/explore/part-to-whole.spec.ts` passes.

All of `bun run check`, `bun run test`, and the `charts`, `explore`, and `overview`
Playwright projects pass, and every new screenshot has been read in both themes.


## Idempotence and Recovery

Every step is additive and repeatable, except two deliberate changes: lifecycle's default
kind and the overview panel's kind. If tiles at the plot's edge are visibly misrounded and
the pin is still 1.1.0, record it under Surprises & Discoveries with the screenshot; moving
the pin follows the foundation plan's rule (the newest 1.x release at least seven days old,
with every charts screenshot re-verified), and is not required for this plan's acceptance.
If a kind must be withdrawn, remove its id from `CHART_KINDS` and its definition together;
a tab or panel that names it falls back to the shape's default. Update screenshot baselines
one named test at a time after reading them.


## Interfaces and Dependencies

Prerequisite: `docs/plans/11-add-a-chart-kind-registry-composed-chart-inputs-and-a-chart-options-panel.md`
complete (registry and shapes, the comparison requirement, reductions and additivity,
scenarios, the `events.grouped.previous` fixture).

This plan adds, in `@kansoku-ui/charts`: the kinds `treemap`, `diverging`, and `waterfall`;
and `toTreemap`, `toLifecycle`, and `toWaterfall` in
`packages/charts/src/transform/part-to-whole.ts`. It adds no chart option and no tab-state
key. It changes one consumer outside the chart package: the lifecycle panel in
`apps/web/src/features/overview/queries.ts`.
