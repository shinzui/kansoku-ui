---
id: 17
slug: add-analytical-overlays-moving-average-cumulative-total-bands-and-annotations
title: "Add analytical overlays: moving average, cumulative total, bands, and annotations"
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
      at: 2026-11-05T06:47:27Z
      mode: "implement"
      note: "Implemented EP-17"
---

# Add analytical overlays: moving average, cumulative total, bands, and annotations

This ExecPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.
Record friction met while implementing in the friction-log bundle as it occurs (see FRICTION.md).


## Purpose / Big Picture

A daily series is noisy: weekends dip, a launch spikes, and the trend hides behind both. An
analyst reading one in this UI has the raw line and nothing to lay over it. They cannot
smooth it, cannot see the running total for the month, cannot mark the target they are
measured against or the week a campaign ran, and cannot leave a note saying "pricing page
launched" on the day the line jumped. They do these in a spreadsheet, after downloading the
CSV.

After this plan a metric tab's "Chart" section in the right sidebar has an "Overlays"
group, for the line, area, and column kinds. **Moving average** draws a smoothed line over
each series. **Cumulative total** turns the series into a running total, offered only for
metrics that can honestly be summed over time. **Reference lines** mark a value,
**bands** shade a value range or a date range, and **notes** put a dated label on the
chart. Everything is saved in the tab and its URL, so a copied link reproduces the
annotated chart, and all of it appears in the SVG and PNG downloads.

To see it: `bun run dev`, open Explore, run Events by day, and in the right sidebar under
Chart → Overlays set a 7-day moving average, add a note on a date, and add a band; reload
and find them still there. `bun run test:e2e --project explore` and `--project charts` pass.


## Progress

- [x] M1 — Moving average and cumulative total: both are chart options with controls in a
  new "Overlays" section; a window that contains an absent bucket yields no average; the
  cumulative switch appears only for additive metrics. Accepted when the transform tests
  pass, the `overlay-moving-average` and `overlay-cumulative` screenshots have been read,
  and the spec's first cases pass.
- [x] M2 — Reference lines and bands: lines mark values, bands shade a value range or a
  date range, each with an optional label, edited as lists and saved in the tab. Accepted
  when the `overlay-bands` screenshots have been read and the spec covers adding, reloading,
  and removing them.
- [x] M3 — Notes: dated notes drawn on the chart, added from the list or from a clicked
  point, present in the downloaded SVG. Accepted when
  `apps/web/e2e/explore/overlays.spec.ts` passes in full.


## Surprises & Discoveries

- 2026-11-05: the plan's first thought for a band, `rect` with bounds on one axis only, breaks in
  1.1.0: the missing channel falls back to a non-date value, and a time scale throws "A temporal
  scale factory requires Date channel values". `bandX` would leave seams between buckets. A date
  band instead runs to round numbers past the data, which decide the value axis's own domain, so it
  fills the plot's height. No test drew a band when this happened, so `metric-chart.test.tsx` now
  draws every overlay on every overlaid kind.
- 2026-11-05: reading the column chart showed a band's label hidden behind the bars. Labels are now
  drawn after the series; the shading stays behind them.
- 2026-11-05: `getByLabel("From")` in existing specs matched a new "Band from" input by substring.
  The input is "Band start" now, rather than weakening selectors that other pages rely on.


## Decision Log

- Decision: A moving average exists only where every bucket in its window has a value.
  Rationale: [ADR-3](../adr/0003-metricchart-is-the-single-chart-boundary.md) rules that
  absent data stays absent. Averaging the buckets that happen to be present would turn a
  gap into a number and change the window's meaning from bucket to bucket. Kansoku's
  ungrouped series are zero-filled, so they always have an average after the first window.
  Date: 2026-11-04

- Decision: Cumulative total is offered only where `reductionOf(query)` is `"sum"`, and an
  absent bucket carries the running total forward.
  Rationale: A running total of daily unique users counts a person once per day and is not
  a number kansoku ever answered. For additive counts, kansoku omits a group's bucket when
  that group had no events, so the total so far is unchanged there; before a series' first
  value there is nothing to show.
  Date: 2026-11-04

- Decision: Moving average and cumulative total are mutually exclusive; if a URL carries
  both, cumulative wins.
  Rationale: A moving average of a running total has no reading an analyst wants, and two
  transforms of one series on one chart need a rule.
  Date: 2026-11-04

- Decision: Overlays are tab state mirrored to the URL, with small limits (four lines, four
  bands, twelve notes of at most sixty characters).
  Rationale: [ADR-2](../adr/0002-the-shell-owns-layout-sheets-and-the-tab-workspace.md)
  makes the tab the source of truth and the URL the way an analysis is shared, and
  [ADR-7](../adr/0007-what-the-ui-deliberately-does-not-do.md) forbids a second store;
  kansoku has no annotation API. The limits keep a shared URL short. Annotations shared by
  a team would be a request to kansoku, not a feature here.
  Date: 2026-11-04

- Decision: A note is drawn as a vertical rule with its text written along it, not as a
  numbered marker with a list beside the chart.
  Rationale: The downloads serialize the chart's SVG only. Text inside the plot is exported
  with it; a list outside the SVG would be lost, leaving numbered markers nobody can read.
  Date: 2026-11-04

- Decision: No trend or regression line.
  Rationale: The library offers one, but ADR-7 keeps statistics the service did not compute
  out of the UI. A moving average is a transparent rearrangement of the answer; a fitted
  line with a confidence band is an inference.
  Date: 2026-11-04


## Outcomes & Retrospective

Complete on 2026-11-05. A metric tab's "Chart" section has an Overlays group for line, area, and
column: a moving average that is absent wherever its window holds a gap, a cumulative total offered
only for what can be summed, reference lines, value and date bands, and dated notes, added from a
list or a clicked point. Everything is tab state in the URL, so a copied link reproduces the chart,
and all of it is inside the SVG, so a download carries it. Other kinds ignore these options without
error, including `panels`, which was the soft dependency on
`docs/plans/14-add-multi-measure-charts-paired-panels-and-a-two-metric-scatter.md`. ADR-3 records the
rules for derived series. Every picture was read in both themes.

Limit: a note's text is drawn along its rule, so on a dense chart it crosses the data. That was the
plan's decision, because a list beside the chart would be lost from the downloads.


## Context and Orientation

**The repository.** A bun workspace: `apps/web` (a TanStack Start application),
`packages/api` (`@kansoku-ui/api`), `packages/charts` (`@kansoku-ui/charts`, every chart;
the only package that imports `@tanstack/charts`), `packages/ui`, and `packages/testing`
(a fake kansoku server and JSON fixtures). Run commands from the repository root inside the
Nix dev shell: `bun run check`, `bun run test` (vitest; never a bare `bun test`),
`bun run test:e2e` (Playwright; it starts the fake and the app), `bun run dev`.

**Answers, buckets, and gaps.** A kansoku answer is a `MetricResult`: `{metric, points:
[{bucket, group, value}]}`. A **bucket** is a UTC time bucket as text (`YYYY-MM-DD` for a
day, the Monday for a week, the first of the month for a month, `YYYY-MM-DD HH:00:00` for
an hour); the **grain** is the bucket size. An ungrouped series has every bucket; a grouped
one omits a group's bucket when it had nothing. `toSeries` in
`packages/charts/src/transform/series.ts` turns an answer into `Series` whose points have
`value: number | null`; `null` is a **gap**, drawn as a break in a line and as no bar.

**The chart code this plan extends.** `packages/charts/src/definitions/temporal.ts` builds
the line, area, and column kinds (and their stacked and normalized variants) in
`temporalDefinition(kind, context)`: `marksOf` returns the series marks, `comparisonMarks`
draws the previous period dashed, and `referenceMarks(options, labelX)` from
`definitions/shared.ts` draws horizontal rules from `options.referenceLines` (`{value,
label?}[]`), an option that exists but has no control anywhere. Line and area kinds use a
UTC time scale on x (`scaleUtc` from `d3-scale`, positions are `Date`s); column kinds use a
band scale whose positions are the bucket texts. With `options.facet`, the same marks are
drawn once per group value as small multiples. Rows are `SeriesRow` (`{rowKey, seriesKey,
label, bucket, date, value, series, pointIndex}`) from `rowsOf`. `ChartOptions` is in
`packages/charts/src/options.ts`. `packages/charts/src/metric-chart.tsx` builds the series
(`seriesFor`), the definition, and the captions under the chart; its `useMemo` lists the
option fields that shape a definition, and a new option must be added there or the chart
will not redraw. Downloads are `serializeSvg` and `toPng` in `packages/charts/src/export/`,
called from the toolbar in `apps/web/src/features/explore/result-panel.tsx`; `toCsv`
exports the raw answer.

**The explorer.** A metric tab's state is the query's flat fields plus chart fields, defined
by `chartState` in `apps/web/src/features/explore/search.ts`; `queryOfState` drops the chart
fields so they never reach the server or a cache key. `result-panel.tsx` turns state into
`ChartOptions`. `point-sheet.tsx` is the panel that opens when a point is clicked; it
updates the tab with `updateState(tab.id, nextState)`.

**What the foundation plan provides.** This plan requires
`docs/plans/11-add-a-chart-kind-registry-composed-chart-inputs-and-a-chart-options-panel.md`
to be complete. From it:

- A chart kind is a `ChartKindDefinition` object; line, area, column and their variants are
  registered in the array `temporalKinds` in `temporal.ts`, and `chartKind(id)` in
  `packages/charts/src/registry.ts` returns a kind's definition with its flags.
- The chart options panel: `apps/web/src/features/explore/chart-options/index.ts` exports
  `CHART_OPTION_SECTIONS`, an array of `{id, title, applies({kind, result, state, query}),
  Component({kind, result, state, query, onChange})}`; `ChartOptionsPanel` renders the
  applicable sections under "Chart" in the right sidebar (`data-testid="chart-options"`).
  Its first section, "Display", is in `chart-options/display.tsx` and is the pattern to
  follow. A plan adds one section file and one array entry.
- The tab-state keys `ma`, `cum`, `lines`, `bands`, and `notes` are reserved for this plan.
- `reductionOf(query)` from `@kansoku-ui/api` returns `"sum"` for metrics that can be added
  over time (events, page views, revenue, session counts, ad-hoc custom counts and sums),
  and `"average"` or `"last"` otherwise; `draw` contexts expose it as `context.reduction`.
- Gallery scenarios: entries `{name, build(fixtures) => {result, kind, options}}` in a file
  under `apps/web/src/routes/dev/-scenarios/`, spread into `SCENARIOS`, drawn at
  `/dev/charts?scenario=<name>`; `shootScenario(name)` in `apps/web/e2e/charts/fixtures.ts`
  screenshots one in light and dark.

**The library.** `@tanstack/charts` 1.x: `lineY`, `ruleX` and `ruleY` (rules always span the
whole plot), `rect` with `x1`, `x2`, `y1`, `y2`, `bandX` and `bandY` (a full-height or
full-width band at a position), `areaY` with `y1` and `y2`, and `text` with `rotate`,
`anchor`, `dx`, and `dy`. It also ships `rollingWindow` and `cumulative` row transforms;
this plan writes its own, because the rules about gaps are this repository's and tests pin
them. A mark's `fill` is static in this release. The local corpus
(`mori://TanStack/charts`, checked out at `/Users/shinzui/Keikaku/hub/tanstack/tanstack-charts-project/charts`; inside that checkout, see
`docs/examples/annotations-and-overlays.md` and `docs/reference/marks/bar-and-rect.md`)
follows a newer release than the pin, so confirm option names in
`packages/charts/node_modules/@tanstack/charts/dist/`.

**Decisions that bind this plan.** ADR-2, ADR-3, and ADR-7 as cited in the Decision Log, and
[ADR-5](../adr/0005-a-fake-kansoku-is-the-default-backend-and-a-real-one-gates-releases.md):
visual work is accepted by reading the screenshot. From kansoku:
`mori://shinzui/kansoku/okf/adrs/concepts/ADR-11` (missing is distinct from zero).


## Plan of Work

Overlays apply to the kinds `line`, `area`, and `column` and to nothing else: add a flag
`overlays: true` to those three definitions in `temporalKinds`, and read it wherever an
overlay is applied. Stacked and normalized kinds, and every non-temporal kind, ignore the
options without error. New transforms go in `packages/charts/src/transform/overlays.ts`
with tests beside it; new marks go in `packages/charts/src/definitions/overlays.ts`; the
controls go in `apps/web/src/features/explore/chart-options/overlays.tsx`, a section titled
"Overlays" whose `applies` is true when the kind has the flag and the answer is bucketed.

### Milestone 1 — moving average and cumulative total

Add to `ChartOptions`: `movingAverage?: number` (a window in buckets, 2 to 90) and
`cumulative?: boolean`. In `transform/overlays.ts`:

```typescript
/** A trailing mean per series; null wherever the window is incomplete or holds a gap. */
export function movingAverage(series: readonly Series[], size: number): Series[]
/** A running total per series: null before the first value, carried across later gaps. */
export function cumulativeSeries(series: readonly Series[]): Series[]
```

Both return series with the same keys, labels, and buckets as their input, and points
without a `source` (a derived value has no single answer behind it, so it cannot be
selected). In `metric-chart.tsx`, when the kind has the flag and `options.cumulative` is
true, replace the series (and the comparison's series) with `cumulativeSeries` before rows
are built; otherwise, when `options.movingAverage` is set, pass
`movingAverage(series, size)` to the definition as extra rows. In `temporal.ts`, draw those
rows as a `lineY` per series in the series' colour at full opacity and a heavier stroke,
over the time scale for line and area and over the band scale for column, and draw the raw
lines and areas at reduced opacity while an average is shown; bars keep their opacity. With
small multiples, each cell gets its own average. Extend the grouped tooltip: each series
line reads "web: 1,234 · 7-day average 1,180" (the word before "average" comes from the
grain), or "web: 12,340 so far" when cumulative. Under the chart, a caption states what is
drawn: "7-day moving average; no average where a day is missing" or "Running total over
the range". Add both option fields to the `useMemo` dependency list.

In `search.ts`, add `ma` (an integer from 2 to 90) and `cum` (a boolean) to `chartState`,
and map them to the options in `result-panel.tsx`. In the Overlays section: a number field
"Moving average" with preset buttons by grain (hour: 24; day: 7 and 28; week: 4; month: 3)
and an empty value meaning off, and a switch "Cumulative total" shown only when
`reductionOf(query) === "sum"`. Turning one on turns the other off.

Add the scenarios `overlay-moving-average` (the `events` fixture as a line with a window of
7), `overlay-grouped-average` (`events.grouped` with a window of 7), and
`overlay-cumulative` (`events` as an area, cumulative) in
`apps/web/src/routes/dev/-scenarios/overlays.ts`, and shoot them from a new
`apps/web/e2e/charts/overlays.spec.ts`.

### Milestone 2 — reference lines and bands

Add to `ChartOptions`:

```typescript
export type ChartBand =
  | { axis: "y"; from: number; to: number; label?: string }
  | { axis: "x"; from: string; to: string; label?: string } // YYYY-MM-DD, half-open

bands?: ChartBand[]
```

In `definitions/overlays.ts`, `bandMarks(context, kind)` draws each band behind the series
as a rectangle in `currentColor` at low opacity with its label inside the top-left corner:
a value band spans the plot's width between two y values; a date band spans the plot's
height between two dates on the time scale, or between the first and last buckets it
covers on a column chart's band scale. Clip a band to the visible range and skip one that
lies wholly outside it. Find the simplest mark in the installed declarations that spans the
full plot on the other axis (`rect` with only one axis' bounds, or `bandX`/`bandY`); if
none does, compute the other axis' extent from the rows. Bands and reference lines are not
drawn in small multiples, as reference lines are not today.

In `search.ts`, add `lines` (at most four `{value, label?}`) and `bands` (at most four),
with labels of at most 24 characters; map `lines` to the existing `options.referenceLines`
and `bands` to `options.bands`. In the Overlays section add two list editors: "Reference
lines" (a value and a label per row) and "Bands" (a choice of "Value range" or "Date
range", two bounds, a label), each with add and remove buttons that respect the limits and
refuse a band whose bounds are reversed. Add the scenario `overlay-bands` (the `events`
fixture with a value band, a date band over one week, and one reference line) and shoot it.

### Milestone 3 — notes

Add to `ChartOptions`: `annotations?: {at: string; text: string}[]`, `at` being a
`YYYY-MM-DD` date. In `transform/overlays.ts`, add `bucketOf(date, grain, buckets)`: the
bucket text that contains a date (the day itself, its Monday, its month's first day, or the
hour bucket at midnight), or `null` when that bucket is not in the answer. In
`definitions/overlays.ts`, `annotationMarks(context, kind)` draws, for each note whose
bucket is present, a `ruleX` at that position (dashed, `currentColor`, reduced opacity) and
a `text` mark at the top of the plot, rotated to read along the rule, with the note's text
cut to forty characters and an ellipsis. Notes outside the range stay in the tab's state
and are simply not drawn; the section's list shows them greyed with "outside the range".

In `search.ts`, add `notes` (at most twelve, text of 1 to 60 characters); map it to
`options.annotations`. In the Overlays section add a "Notes" list editor (a date and a text
per row). In `point-sheet.tsx`, when the tab's current kind has the overlays flag and the
point has a bucket, add a small form "Add a note on this date" that appends `{at: the
bucket's date, text}` with `updateState`. Add the scenario `overlay-notes` (two notes on the
`events` fixture, one of them longer than forty characters) and shoot it.

Write `apps/web/e2e/explore/overlays.spec.ts` against the fake at a fixed range
(`from=2026-07-01&to=2026-07-31`): on Events by day, the Overlays section is visible for
Line and absent for Table; setting the moving average to 7 adds a second line, puts `ma=7`
in the URL, and survives a reload; the cumulative switch is present for Events and absent
for Users; turning it on clears the moving average; adding a reference line, a date band,
and a note draws each and survives a reload; clicking a point and using "Add a note on this
date" adds a note at that day; choosing Download → SVG yields a file containing the note's
text (wait for the `download` event and read the file); and switching to Stacked column
draws the chart without overlays and without a console error. If the kind `panels` exists
(from
`docs/plans/14-add-multi-measure-charts-paired-panels-and-a-two-metric-scatter.md`), add a
case showing that a Stickiness tab in Panels with `ma=7` in its URL draws normally.

At completion, add to ADR-3 the rules for derived series: a moving average never spans a
gap, a running total exists only for additive metrics, and every derived series is named in
the tooltip and the caption.


## Concrete Steps

From the repository root, inside the dev shell:

```bash
bun run check
bun run test
bun run test:e2e --project charts
bun run test:e2e --project explore
```

All pass before any change. To look at the work:

```bash
bun run dev
```

Open `http://localhost:3000/dev/charts?scenario=overlay-moving-average`: the raw line is
faint and a heavier line of the same colour starts on the seventh day. For the `events`
fixture the first average is the mean of the values for 2026-07-01 through 2026-07-07;
compute it from `packages/testing/fixtures/events.json` and compare it with the tooltip.
Then `?scenario=overlay-cumulative`, `?scenario=overlay-bands`, and
`?scenario=overlay-notes`, each in both themes. New screenshot tests fail on their first
run while writing baselines; open the images under
`apps/web/e2e/charts/overlays.spec.ts-snapshots/`, read them, and run again.

For a manual check of the URL mirror, set a moving average and a note in a metric tab, copy
the address bar, and open it in a private window: the same tab appears with both. The
address the app writes is the authority on how the keys are encoded; do not hand-write one.

Commit at each milestone with Conventional Commits and both trailers:

```text
feat(explore): add a moving average and a cumulative total to time series

MasterPlan: docs/masterplans/2-expand-the-chart-library-with-cohort-analyses-and-richer-chart-forms.md
ExecPlan: docs/plans/17-add-analytical-overlays-moving-average-cumulative-total-bands-and-annotations.md
```


## Validation and Acceptance

M1: `movingAverage` tests cover a full window, the first `size − 1` buckets (no value), a
gap inside the window (no value until the gap has left it), and a zero-filled series;
`cumulativeSeries` tests cover a plain run, a gap carried forward, and nothing before the
first value. In the explorer, Users by day shows no cumulative switch; Events grouped by
Source with a 7-day average shows four faint lines and four heavier ones in matching
colours, and hiding a series in the legend hides both of its lines.

M2: the bands screenshot shows a horizontal band and a vertical band behind the line, each
with its label, legible in both themes; a reversed band is refused by the editor; five
bands cannot be added.

M3: `bucketOf` tests cover each grain and a date outside the answer. The notes screenshot
shows two vertical rules with text reading along them, the long one cut with an ellipsis.
`apps/web/e2e/explore/overlays.spec.ts` passes, including the downloaded SVG containing the
note's text.

All of `bun run check`, `bun run test`, and the `charts` and `explore` Playwright projects
pass, every new screenshot has been read in both themes, and the CSV download is unchanged
by any overlay (it is the raw answer).


## Idempotence and Recovery

Every step is additive and repeatable. Overlay options that a kind does not support are
ignored, so a URL carrying them never fails. If a state key must change after a milestone
has shipped, keep reading the old key: a copied URL is the only place an analysis is saved,
and breaking it loses someone's work. Update screenshot baselines one named test at a time
after reading them.


## Interfaces and Dependencies

Prerequisite: `docs/plans/11-add-a-chart-kind-registry-composed-chart-inputs-and-a-chart-options-panel.md`
complete (the registry, the chart options panel, `reductionOf`, scenarios).

This plan adds, in `@kansoku-ui/charts`: `ChartOptions.movingAverage`, `cumulative`,
`bands`, and `annotations`; the type `ChartBand`; the flag `overlays` on kind definitions;
and `movingAverage`, `cumulativeSeries`, and `bucketOf` in
`packages/charts/src/transform/overlays.ts`. In the explorer: the tab-state keys `ma`,
`cum`, `lines`, `bands`, and `notes`, and the "Overlays" section. These names are reserved
for this plan in
`docs/masterplans/2-expand-the-chart-library-with-cohort-analyses-and-richer-chart-forms.md`.
Soft dependency:
`docs/plans/14-add-multi-measure-charts-paired-panels-and-a-two-metric-scatter.md` adds the
`panels` kind, which does not take overlays; whichever plan is implemented second adds the
test that a panels chart ignores overlay options.
