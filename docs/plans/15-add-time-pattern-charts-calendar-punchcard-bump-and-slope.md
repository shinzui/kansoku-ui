---
id: 15
slug: add-time-pattern-charts-calendar-punchcard-bump-and-slope
title: "Add time-pattern charts: calendar, punchcard, bump, and slope"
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
      at: 2026-11-05T06:28:20Z
      mode: "implement"
      note: "Implemented EP-15"
---

# Add time-pattern charts: calendar, punchcard, bump, and slope

This ExecPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.
Record friction met while implementing in the friction-log bundle as it occurs (see FRICTION.md).


## Purpose / Big Picture

A line chart shows how much, and when. It is poor at four questions analysts ask about
time. Which days of the week are busy, across a whole quarter? At what hours do people use
the product? Which source was first last month, and who overtook whom? And for each
channel, did this period beat the previous one, and by how much? Today the metric explorer
answers these with a line, a column, or a heatmap of bucket by group, and the analyst does
the rest in their head.

After this plan the explorer offers four more chart kinds when an answer fits them. A
**calendar** lays a daily series out as weeks across and weekdays down, each day shaded by
its value, so weekly rhythm and odd days stand out. A **punchcard** folds an hourly series
into a seven-by-twenty-four grid of weekday by hour of day. A **bump** chart draws each
group's rank over time, first place on top, so crossings show who overtook whom. A
**slope** chart draws, for each group, a line from its value in the previous period to its
value in this one, labelled with the change.

To see it: `bun run dev`, open Explore; on Page views over the last 90 days choose
Calendar; set the grain to Hour over 14 days and choose Punchcard; group Events by Source
and choose Bump, then Slope. `bun run test:e2e --project charts` and `--project explore`
pass.


## Progress

- [x] M1 — Calendar and punchcard: both kinds are registered, the calendar is offered for
  an ungrouped daily series of at least fourteen days and the punchcard for an ungrouped
  hourly series of at least two days, absent days and hours are blank, and the punchcard
  says how it combined weeks. Accepted when their transform tests pass and the
  `calendar-quarter` and `punchcard-hourly` screenshots have been read.
- [x] M2 — Bump: the kind is registered for grouped time series, ranks each bucket, breaks a
  line where a group has no value, and labels each line at its end. Accepted when its tests
  pass and the `bump-sources` screenshots have been read.
- [x] M3 — Slope: the kind is registered, makes the explorer load the previous period, and
  draws one labelled line per group. Accepted when its tests pass, the `slope-sources`
  screenshots have been read, and `apps/web/e2e/explore/time-patterns.spec.ts` passes.


## Surprises & Discoveries

- 2026-11-05: this plan's "Darker is more; the darkest day is {max}" is false on the dark theme,
  where the strongest colour is the brightest. Reading the dark baseline found it during the release
  gate. The notice now reads "A stronger colour is more; the highest day is {max}."
- 2026-11-05: a line drawn only through present rows bridges a missing bucket, which would claim a
  rank nobody answered. `toBump` still returns no row for an absent bucket, as its tests pin, and
  the definition adds a null row for the line alone, so it breaks there and a lone point keeps its
  dot.
- 2026-11-05: a punchcard's "total" favours a weekday the range has more of: on `events.hourly`,
  Wednesday and Thursday read darker because July 2026 has five of each. The rule is the one this
  plan decided, and the caption's "up to 5 weeks" says so, but an analyst should read that caption.
  An average of the hours observed would remove the effect for additive metrics if it proves
  misleading; that is a decision for the owner, not a defect.


## Decision Log

- Decision: Calendar and punchcard are for ungrouped answers only.
  Rationale: Each needs the whole plot for one series. An analyst who wants one group
  filters to it; a grid per group is the existing heatmap's job.
  Date: 2026-11-04

- Decision: The punchcard combines weeks by the rule `reductionOf(query)` gives — a total
  for additive metrics, an average of the hours observed otherwise — and its caption says
  which, and that hours are UTC.
  Rationale: Kansoku's hour buckets are UTC and it has no time-zone parameter. Summing
  unique users across weeks would count a person once per week; the foundation plan's rule
  already knows which metrics may be summed.
  Date: 2026-11-04

- Decision: Weeks start on Monday in both grids.
  Rationale: Kansoku's week buckets are Mondays, so the calendar's columns match what a
  weekly query of the same data would show.
  Date: 2026-11-04

- Decision: The slope chart compares the tab's range with the range of equal length just
  before it, the same definition "Compare with previous period" already uses.
  Rationale: One definition of "previous period" across the explorer; the slope kind
  declares that it requires the comparison and the explorer loads it.
  Date: 2026-11-04


## Outcomes & Retrospective

Complete on 2026-11-05. A calendar lays a daily series out as weeks by weekday, a punchcard folds an
hourly one by weekday and UTC hour and says how it combined weeks, a bump ranks grouped series with
first place on top and breaks at gaps, and a slope compares each group across two periods, loading
the previous one itself with the Compare switch still off. Each kind is offered only where its
answer fits. Every picture was read in both themes, and no existing fixture changed.


## Context and Orientation

**The repository.** A bun workspace: `apps/web` (a TanStack Start application),
`packages/api` (`@kansoku-ui/api`), `packages/charts` (`@kansoku-ui/charts`, every chart;
the only package that imports `@tanstack/charts`), `packages/ui`, and `packages/testing`
(a fake kansoku server and JSON fixtures). Run commands from the repository root inside the
Nix dev shell: `bun run check`, `bun run test` (vitest; never a bare `bun test`),
`bun run test:e2e` (Playwright; it starts the fake and the app), `bun run dev`.

**Answers and buckets.** A kansoku answer is a `MetricResult`: `{metric, points: [{bucket,
group, value}]}`. A **bucket** is a UTC time bucket as text: `YYYY-MM-DD` for a day, the
Monday's date for a week, the first of the month for a month, and `YYYY-MM-DD HH:00:00`
(a space, no zone) for an hour. The **grain** is the bucket size (`"hour" | "day" | "week" |
"month"`), carried by the query as `timeGrain`. `parseBucket`, `formatBucket`, and
`formatValue` are in `packages/charts/src/format.ts`. An ungrouped series from kansoku has
every bucket; a grouped one omits a group's bucket when it had nothing, and the charts keep
that absence (a gap, never a zero).

**The chart package.** Screens render `MetricChart` with a result, a kind, and
`ChartOptions`. `toSeries(result, options)` in `packages/charts/src/transform/series.ts`
groups points into `Series` (`{key, label, group, total, points: [{bucket, date, value,
source}]}`), ranked by total, folding everything past `topN` (default 12) into one series
labelled `(other)` whose points have no `source`. Builders live under
`packages/charts/src/definitions/`; `categorical.ts` has the existing heatmap and the
theme-following paint for intensity grids: `intensityLevel(share)` maps a share from 0 to 1
to one of ten levels and `intensityColor` is the colour scale for them (`color-mix` against
a CSS token, so it follows light and dark). `interactions.ts` has
`seriesColorScale(labels, hidden, setHidden)`, the colour scale with the toggling legend.
`temporal.ts` shows how a UTC time axis is built (`scaleUtc` from `d3-scale`) and how the
previous period arrives: `options.comparison = {result, label}`.

**What the foundation plan provides.** This plan requires
`docs/plans/11-add-a-chart-kind-registry-composed-chart-inputs-and-a-chart-options-panel.md`
to be complete. From it:

- A chart kind is a `ChartKindDefinition`: `{id, label, family, order, when?, requires?,
  draw, height?, select?, notice?}`, in an array exported from a file under
  `packages/charts/src/definitions/` and spread into `KIND_DEFINITIONS` in
  `packages/charts/src/registry.ts`; the id is also appended to `CHART_KINDS` in
  `packages/charts/src/kinds.ts`. `order` maps a **result shape** to the kind's position
  among that shape's kinds, lowest first. The shapes used here: `"series"` (bucketed,
  ungrouped: line 10, area 20, column 50, stat 900, table 1000), `"grouped-series"`
  (bucketed with groups: line 10 through column-normalized 70, heatmap 80, table 1000), and
  `"values"` (unbucketed with groups: bar 10, donut 20, table 1000). `when(context)` is a
  further condition; `context` has the `result`, the `query` when the screen passed one,
  and `comparison`.
- `requires(context)` may return `{comparison: true}`. The explorer then loads the previous
  period whether or not its "Compare with previous period" switch is on, and passes it as
  `options.comparison`; until it arrives `MetricChart` shows a waiting placeholder. Such a
  kind is offered only where the screen can compare (the explorer calls
  `supportedKinds(result, query, {canCompare: true})`; the gallery does not).
- `draw(context)` receives the series, rows, options, grain, the result, the query, the
  comparison, and `reduction` — `"sum"`, `"average"`, or `"last"`, from `reductionOf(query)`
  in `@kansoku-ui/api`: how a bucketed answer honestly collapses to one number per group.
  `reduceResult(result, reduction)` and `reductionLabel(reduction, grain)` ("total", "daily
  average", "latest") are in `packages/charts/src/transform/reduce.ts`.
- The chart options panel's "Series limit" sets `options.topN`.
- Gallery scenarios: entries `{name, build(fixtures) => {result, kind, options, query?}}`
  in a file under `apps/web/src/routes/dev/-scenarios/`, spread into `SCENARIOS`, drawn at
  `/dev/charts?scenario=<name>`; `shootScenario(name)` in `apps/web/e2e/charts/fixtures.ts`
  screenshots one in light and dark.

**The library.** `@tanstack/charts` 1.x: the `cell` mark over two band scales (the existing
heatmap), `lineY`, `dot`, `text`, and `link` (a segment from `x1`, `y1` to `x2`, `y2`), and
`scalePoint` from `@tanstack/charts/scales/point` for two labelled positions. It also ships
a `rank` transform (`@tanstack/charts/transform/rank`) and time binning; this plan writes
its own small transforms instead, because the rules about absent buckets are this
repository's, and tests pin them. The local corpus
(`mori://TanStack/charts`, checked out at `/Users/shinzui/Keikaku/hub/tanstack/tanstack-charts-project/charts`; inside that checkout, see
`docs/examples/heatmaps-and-densities.md` and `docs/examples/annotations-and-overlays.md`)
follows a newer release than the pin, so confirm option names in
`packages/charts/node_modules/@tanstack/charts/dist/`.

**Decisions that bind this plan.**
[ADR-3](../adr/0003-metricchart-is-the-single-chart-boundary.md): absent data stays absent;
paint follows the theme through CSS; colour is never the only carrier; a table is one click
away. [ADR-5](../adr/0005-a-fake-kansoku-is-the-default-backend-and-a-real-one-gates-releases.md):
visual work is accepted by reading the screenshot. From kansoku:
`mori://shinzui/kansoku/okf/adrs/concepts/ADR-9` (an answer has at most 10,000 points and
366 days, so an hourly series can cover a year) and
`mori://shinzui/kansoku/okf/adrs/concepts/ADR-11` (missing is distinct from zero).


## Plan of Work

All four kinds go in one new file, `packages/charts/src/definitions/time-patterns.ts`,
exporting `timePatternKinds`, with transforms in
`packages/charts/src/transform/time-patterns.ts` and tests beside it. Add a helper
`grainOf(context)` there: the query's `timeGrain` when there is a query; otherwise inferred
from the buckets (text longer than ten characters is an hour; otherwise the spacing of the
first two distinct buckets: one day, seven days, or more).

### Milestone 1 — calendar and punchcard

`toCalendar(result)` returns `{rows, weeks, maximum}`: one row per point, `{rowKey, bucket,
date, week, weekday, weekdayLabel, value, level, point}`, where `week` is the ISO date of
the Monday on or before the day (UTC), `weekday` is 0 for Monday through 6 for Sunday, and
`level` is `intensityLevel(value / maximum)`; `weeks` lists every Monday from the first
row's week to the last, including weeks with no data, so columns stay in order.
`calendarDefinition(context)` draws `cell` marks over a band scale of weeks on x and of
weekday labels (Mon to Sun, top to bottom) on y, painted with `intensityColor`; x ticks
appear only at the first week that starts in each month and read "Jul"; the tooltip reads
"Tue, Jul 14 2026: 1,234" with the value formatted by `context.valueKind`. A day kansoku
did not return has no cell. Register `calendar`: label `Calendar`, family `pattern`,
`order: {series: 60}`, `when` the grain is `day` and there are at least fourteen buckets, a
fixed `height` of about 200, and a `notice` of "Darker is more; the darkest day is {max}."
A clicked cell selects its point as other kinds do.

`toPunchcard(result, reduction)` returns `{rows, weeks}`: one row per weekday and hour that
has at least one bucket, `{rowKey, weekday, weekdayLabel, hour, hourLabel, value, count,
level}`, where `value` is the sum of that slot's buckets for `"sum"` and their mean
otherwise, `count` is how many buckets contributed, and `weeks` is the largest `count`.
`punchcardDefinition(context)` draws cells over hours `00` to `23` on x and weekdays on y.
Register `punchcard`: label `Punchcard`, family `pattern`, `order: {series: 70}`, `when` the
grain is `hour` and there are at least forty-eight buckets, `select: false` (a cell combines
several points), and a `notice` of "Hours are UTC. Each cell is the {total | average} over
up to {weeks} weeks."

Add fixtures to `SUCCESS_REQUESTS` in `packages/testing/src/scripts/requests.ts`:
`q("events.hourly", "/metrics/events", "&timeGrain=hour")` and a raw entry `{name:
"events.quarter", path: "/metrics/events?from=2026-05-01&to=2026-07-31"}`. Generate them
and extend the matrix in `packages/charts/src/kinds.test.ts`: every ungrouped daily fixture
now also offers `calendar` between `column` and `stat`, and `events.hourly` offers
`punchcard`. Add scenarios `calendar-quarter` and `punchcard-hourly` in
`apps/web/src/routes/dev/-scenarios/time-patterns.ts` and shoot them from a new
`apps/web/e2e/charts/time-patterns.spec.ts`.

### Milestone 2 — bump

`toBump(series)` takes the series `MetricChart` already built and returns rows `{rowKey,
label, bucket, date, rank, value, series, pointIndex}`: within each bucket, the series that
have a value there are ranked from 1 by descending value, ties broken by series key; a
series with no value in a bucket gets no row, so its line breaks; the folded `(other)`
series is left out because it is not a group. `bumpDefinition(context)` draws `lineY` and
`dot` over the UTC date and the rank, with the y scale reversed so rank 1 is at the top and
integer ticks, coloured by label through `seriesColorScale` (use `color` alone to split
series, never a separate `z`), a `text` label with the series name after each line's last
point, and a grouped tooltip listing "1. web: 1,234" in rank order. Register `bump`: label
`Bump`, family `trend`, `order: {"grouped-series": 90}`, `when` at least two series and two
buckets. Default the series limit to 8 for this kind when the analyst has not set one. Add
the `bump` row to the grouped fixtures in `kinds.test.ts`, the scenario `bump-sources` over
`events.grouped`, and its screenshots.

### Milestone 3 — slope

`toSlope(result, comparison, reduction, topN)` reduces both answers with `reduceResult`,
joins them on the series key, and returns rows `{key, label, previous, current, delta,
change}` (`previous` or `current` is `null` when a group exists in only one period;
`change` is `delta / previous`, `null` when `previous` is zero or absent), keeping the
`topN` groups by the larger of the two values. `slopeDefinition(context)` uses a point
scale with two positions on x, labelled with the two ranges, and the reduced value on y:
a `link` per group present in both periods, `dot`s at each end, a `text` label on the
right reading "web 1,234 (+12.3%)" and the previous value on the left, and a tooltip with
both values and the change. The y-axis label is `reductionLabel(reduction, grain)`.
Register `slope`: label `Slope`, family `compare`, `order: {"grouped-series": 100, values:
30}`, `requires: () => ({comparison: true})`, `when` at least two groups, `select: false`.

Add the scenario `slope-sources`, whose `build` passes the fixture
`events.grouped.previous` (the period before `events.grouped`, added by the foundation
plan) as `options.comparison` beside `events.grouped`.
Write `apps/web/e2e/explore/time-patterns.spec.ts` against the fake, at fixed ranges so
values do not move with the calendar: Page views from 2026-05-01 to 2026-07-31 offers
Calendar and draws cells; Events over fourteen days at hour grain offers Punchcard with its
UTC caption; Events grouped by Source offers Bump and Slope; choosing Slope shows the
waiting placeholder, then one line per source, with the "Compare with previous period"
switch still off; the URL carries `kind=slope` and a reload redraws it.


## Concrete Steps

From the repository root, inside the dev shell:

```bash
bun run check
bun run test
bun run test:e2e --project charts
bun run test:e2e --project explore
```

All pass before any change. After adding the fixtures:

```bash
bun run --filter @kansoku-ui/testing fixtures
git status --short packages/testing/fixtures
```

```text
?? packages/testing/fixtures/events.hourly.json
?? packages/testing/fixtures/events.quarter.json
```

No existing fixture may change. To look at the work:

```bash
bun run dev
```

Open `http://localhost:3000/dev/charts?scenario=calendar-quarter` (fourteen columns of
weeks, seven rows, weekends lighter because the fake runs weekends at sixty per cent),
`?scenario=punchcard-hourly`, `?scenario=bump-sources`, and `?scenario=slope-sources`, in
both themes. New screenshot tests fail on their first run while writing baselines; open the
images under `apps/web/e2e/charts/time-patterns.spec.ts-snapshots/`, read them, and run
again.

Commit at each milestone with Conventional Commits and both trailers:

```text
feat(charts): add calendar and punchcard kinds

MasterPlan: docs/masterplans/2-expand-the-chart-library-with-cohort-analyses-and-richer-chart-forms.md
ExecPlan: docs/plans/15-add-time-pattern-charts-calendar-punchcard-bump-and-slope.md
```


## Validation and Acceptance

M1: `toCalendar` tests cover a range that starts mid-week (the first column is partly
empty), a missing day (no row), and a year boundary; `toPunchcard` tests cover a sum and an
average, and a slot with no buckets. The calendar screenshot shows Monday at the top, month
labels, and visibly lighter weekends; the punchcard shows twenty-four columns and its
caption. In the explorer, Calendar is not offered for a grouped answer, a weekly grain, or
a ten-day range, and Punchcard is not offered at day grain.

M2: `toBump` tests cover a crossing, a tie, and a group missing from one bucket. The
screenshot shows four lines that cross, rank 1 at the top, and a name at the end of each
line; hiding a series in the legend does not recolour the others.

M3: `toSlope` tests cover a group present in only one period, a previous value of zero,
and an average reduction. `apps/web/e2e/explore/time-patterns.spec.ts` passes. By hand:
Slope on Users grouped by Source labels its axis "daily average", because unique users are
not summed.

All of `bun run check`, `bun run test`, and the `charts` and `explore` Playwright projects
pass, and every new screenshot has been read in both themes.


## Idempotence and Recovery

Every step is additive and repeatable; fixture generation is deterministic. The matrix in
`kinds.test.ts` changes on purpose (the calendar and bump rows); change it knowingly, kind
by kind. If a kind must be withdrawn, remove its id from `CHART_KINDS` and its definition
together; a tab whose URL names it falls back to the shape's default. Update screenshot
baselines one named test at a time after reading them.


## Interfaces and Dependencies

Prerequisite: `docs/plans/11-add-a-chart-kind-registry-composed-chart-inputs-and-a-chart-options-panel.md`
complete (registry and shapes, the comparison requirement, reductions, scenarios).

This plan adds, in `@kansoku-ui/charts`: the kinds `calendar`, `punchcard`, `bump`, and
`slope`; `toCalendar`, `toPunchcard`, `toBump`, `toSlope`, and `grainOf` in
`packages/charts/src/transform/time-patterns.ts`. It adds no chart option and no tab-state
key. No other plan consumes these.
