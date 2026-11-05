---
id: 14
slug: add-multi-measure-charts-paired-panels-and-a-two-metric-scatter
title: "Add multi-measure charts: paired panels and a two-metric scatter"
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
      at: 2026-11-05T06:10:02Z
      mode: "implement"
      note: "Implemented EP-14"
---

# Add multi-measure charts: paired panels and a two-metric scatter

This ExecPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.
Record friction met while implementing in the friction-log bundle as it occurs (see FRICTION.md).


## Purpose / Big Picture

Some questions need two measures at once. Kansoku's stickiness answer carries three per day:
daily active users, 30-day active users, and their ratio. This UI draws all three on one
axis, so the ratio — a number near 0.25 beside counts in the hundreds — is a flat line on
the floor, and the chart's main point is invisible. An analyst who wants sessions beside
bounce rate, or revenue beside paying users, opens two tabs and compares them by eye. And
nothing answers "across channels, do the ones with more sessions bounce more?".

After this plan there are two new chart kinds. **Panels** stacks small charts that share a
time axis and each have their own y-axis and units: stickiness opens as two panels, the two
counts above and the ratio (as a percentage) below. In the metric explorer, "Compare →
Metrics" adds up to two more metrics to a tab; each becomes a panel under the first, over
the same range, grain, grouping, and filters. **Scatter** takes two metrics and one grouping
dimension and draws one dot per group value, the first metric on x and the second on y,
each axis saying how its metric was reduced over the range ("Sessions (total)", "Bounce
rate (daily average)").

There are no dual y-axes: two scales on one plot make unrelated movement look related, and
this repository's ADR-3 rejects them. Panels are the replacement.

To see it: `bun run dev`, open Explore, choose the Stickiness metric and see two panels;
choose Sessions, group by Channel, then Compare → Metrics → add Sessions with the Bounce
rate measure, and switch between Panels and Scatter.


## Progress

- [x] M1 — Prototype (kept or discarded on stated criteria): a stickiness answer drawn as two
  vertically stacked panels with independent y-axes and one shared time axis, by the first of
  three mechanisms that meets every criterion. Accepted when the chosen mechanism and the
  evidence are recorded in the Decision Log.
- [x] M2 — The `panels` kind: registered, the default for stickiness, with per-series value
  kinds; the explorer passes the stickiness ratio as a ratio. Accepted when its unit tests
  pass, the `panels-stickiness` screenshots have been read, and a Stickiness tab opens in
  panels.
- [x] M3 — Metrics composition in the explorer: "Compare → Metrics" adds up to two metrics,
  each a panel; an incompatible metric is refused with a reason. Accepted when
  `apps/web/e2e/explore/multi-measure.spec.ts` passes its panels cases.
- [x] M4 — The `scatter` kind: registered for two composed metrics and one dimension, with
  labelled reductions on both axes. Accepted when its unit tests, its screenshots, and the
  spec's scatter case pass.


## Surprises & Discoveries

- 2026-11-05: as first written, the control could not reach the plan's own flow. On a Sessions tab,
  choosing Sessions as the added metric was refused as identical to the base before its Bounce rate
  measure could be picked. `firstDistinctVariant` now lands a route on its first form that differs.
- 2026-11-05: the fake gave every group the same bounce rate per bucket, so a scatter of channels
  drew a vertical stack. It now varies a grouped measure per group; an ungrouped answer's values are
  untouched, and `sessions.bounce-rate.json` stayed byte-identical.
- 2026-11-05: the stickiness ratio panel draws a flat line on the fixture, because the fake derives
  rolling from daily by one constant. The panel is right; the fixture must stay byte-identical, so
  this stays until a real kansoku shows it moving at the release gate.


## Decision Log

- Decision: Panels are built on the `facet` mark, with one column, a fixed margin per cell, and the
  interactive legend on the outer definition. `composeViews` and separate hosts were not needed.
  Rationale: M1's prototype met every criterion: one column at full width; a y-axis per panel in its
  own value kind; time axes aligned to the pixel, which a fixed left margin guarantees where an
  automatic one fitted to each panel's ticks would not (`multi-measure.spec.ts` measures it); a
  tooltip in the hovered panel; the legend toggling a series in whichever panel holds it; and one SVG
  through `serializeSvg`. A facet's child takes `color` itself, static, and hidden series are removed
  from its rows, because the outer legend's visibility does not reach into cells.
  Date: 2026-11-05

- Decision: Only the last panel draws the time axis.
  Rationale: One axis at the foot of the stack is what "shared" means, and the upper panels get the
  height back. It follows whichever panel is last when the legend hides a whole panel.
  Date: 2026-11-05

- Decision: `custom` cannot be added as a metric, beside the three the plan names.
  Rationale: A custom variant needs events or a saved metric to be valid, and `RouteOptions` has no
  controls for those. The slot's schema still carries the fields, so a later plan can add the control
  without changing any shipped URL.
  Date: 2026-11-05

- Decision: Measures with different units are drawn in separate panels on a shared time
  axis, never on two y-axes of one plot.
  Rationale: [ADR-3](../adr/0003-metricchart-is-the-single-chart-boundary.md) states "there
  are no dual quantitative axes", and TanStack Charts' own guide says dual axes "often make
  unrelated movement look related. Prefer aligned small multiples". The library supports
  them; this plan does not use that.
  Date: 2026-11-04

- Decision: A scatter's value for a group is the metric reduced over the whole range by the
  rule `reductionOf(query)` gives, and the axis says which rule.
  Rationale: Kansoku's bucketed routes cannot return one unbucketed value per group, so a
  per-group number must be derived from the daily answer. Summing is right for events,
  sessions, and revenue; it is wrong for unique users (a user active on two days is counted
  twice) and for rates. The foundation plan owns the rule; this plan must label what it
  used.
  Date: 2026-11-04

- Decision: A metric added through "Compare → Metrics" inherits the tab's range, grain,
  grouping, and filters and carries only its own route and route options.
  Rationale: Panels and a scatter are only readable when the parts cover the same days and
  the same groups. It also keeps the URL small: the tab-state slot holds a route and a few
  options per added metric, as the foundation plan defines.
  Date: 2026-11-04

- Decision: Stickiness, lifecycle, and signup conversion cannot be added as a second metric,
  and a tab whose first metric is stickiness or lifecycle cannot add one.
  Rationale: Stickiness and lifecycle answers already hold several series per bucket, and
  conversion has no time buckets. Mixing them into panels by part would need rules this
  plan does not need to invent.
  Date: 2026-11-04


## Outcomes & Retrospective

Complete on 2026-11-05. Stickiness opens in two panels, the two counts above and the ratio below as
a percentage. "Compare → Metrics" adds up to two metrics as panels over the tab's own range, grain,
grouping, and filters, and refuses one its grain cannot draw or that is already on the chart, saying
why. With one dimension, Scatter draws a dot per value, each axis naming its reduction, as in
"Sessions (total)" and "Bounce rate (daily average)". `ADR-3` now names paired panels as how this UI
shows measures with different units.

The mechanism question took one prototype, and `facet` answered it. Every new picture was read in
both themes.


## Context and Orientation

**The repository.** A bun workspace: `apps/web` (a TanStack Start application whose server is
the only caller of the kansoku analytics service), `packages/api` (`@kansoku-ui/api`),
`packages/charts` (`@kansoku-ui/charts`, every chart; the only package that imports
`@tanstack/charts`), `packages/ui`, and `packages/testing` (a fake kansoku server and JSON
fixtures). Run commands from the repository root inside the Nix dev shell: `bun run check`,
`bun run test` (vitest; never a bare `bun test`), `bun run test:e2e` (Playwright; it starts
the fake and the app), `bun run dev`.

**Answers and kinds.** A kansoku answer is a `MetricResult`: `{metric, points: [{bucket,
group, value}]}`. `/metrics/stickiness` returns, per day, three points whose `group.measure`
is `daily_active`, `rolling30_active`, or `ratio` (daily divided by rolling, between 0 and
1). `/metrics/sessions` takes `measure=count | bounce_rate | average_duration_seconds` and
returns one of them per request. A **value kind** says how to print a number: `ValueKind =
"count" | "ratio" | "seconds" | "amount"` with `formatValue(value, kind)` in
`packages/charts/src/format.ts`. The explorer decides a route's value kind in
`apps/web/src/features/explore/routes.ts` (`routeCapabilities`, `valueKindFor(route,
measure)`); stickiness is declared `"count"`, which is why its ratio prints as `0.26`.

**The chart package.** Screens render `MetricChart` (`packages/charts/src/metric-chart.tsx`)
with a result, a kind, and `ChartOptions` (`packages/charts/src/options.ts`). Time-series
kinds are built in `packages/charts/src/definitions/temporal.ts`: a private `marksOf(kind,
rows, context)` returns the marks for line, area, and column, `scalesOf` the scales, and
`temporalDefinition` assembles them, using the library's `facet` mark for small multiples
(`facet(rows, {by, axes: "cell", label, chart: (cell) => ({marks, scales})})`), where each
cell has its own scales. Series come from `toSeries` (`transform/series.ts`) and are
flattened to rows by `rowsOf` (`definitions/shared.ts`); colours come from
`seriesColorScale(labels, hidden, setHidden)` in `interactions.ts`, whose domain is every
series so hiding one does not recolour the rest.

**What the foundation plan provides.** This plan requires
`docs/plans/11-add-a-chart-kind-registry-composed-chart-inputs-and-a-chart-options-panel.md`
to be complete. From it:

- A chart kind is a `ChartKindDefinition` (`{id, label, family, order, when?, draw, height?,
  brush?, select?, …}`) in an array exported from a file under
  `packages/charts/src/definitions/` and spread into `KIND_DEFINITIONS` in
  `packages/charts/src/registry.ts`; its id is also appended to `CHART_KINDS` in
  `packages/charts/src/kinds.ts`. `order` maps a **result shape** (from `shapeOf` in
  `shape.ts`) to the kind's position among that shape's kinds; the lowest is the default.
  Stickiness answers have the shape `"measures"`, where today line is 10 and the other
  series kinds follow. `draw(context)` receives the series, rows, options, grain, the
  result, and the query.
- A chart fed by several answers receives one `MetricResult` whose points carry a reserved
  group key. For several metrics the key is `@metric` (`METRIC_PART_KEY`), its value is the
  part's label, and the result's shape is `"composed-metrics"`, which until this plan offers
  only the table. `splitParts(result, METRIC_PART_KEY)` returns the parts again;
  `ChartOptions.partMeta` carries, per part label, `{valueKind, reduction, axisLabel}`.
- `reductionOf(query)` in `@kansoku-ui/api` returns `"sum"`, `"average"`, or `"last"`;
  `reduceResult(result, reduction)` and `reductionLabel(reduction, grain)` in
  `@kansoku-ui/charts` collapse a bucketed answer to one value per group and name the rule
  ("total", "daily average", "latest").
- In `apps/web/src/features/explore/composition.ts`, a metric tab's state has the slot
  `compose?: … | {by: "metrics", metrics: MetricVariant[]}` (one or two variants; a variant
  is a route and that route's own options, with no range, grain, grouping, or filters).
  `registerComposition("metrics", {label, resolve, Control})` plugs in this plan's logic:
  `resolve({compose, query, labels})` returns part queries `{id, label, query, valueKind,
  reduction}`; `Control({state, query, onChange})` is rendered in the query panel's
  "Compare" section. `useMetricResults(parts)` runs each part as its own cached query and
  composes them. "Compare with previous period" is disabled while a composition is active.
- Gallery scenarios: entries `{name, build(fixtures) => {result, kind, options}}` in a file
  under `apps/web/src/routes/dev/-scenarios/`, spread into `SCENARIOS` in its `index.ts`,
  drawn at `/dev/charts?scenario=<name>`; `shootScenario(name)` in
  `apps/web/e2e/charts/fixtures.ts` screenshots one in light and dark.

**The library.** `@tanstack/charts` 1.x. Three mechanisms can stack panels: the `facet` mark
already used here; `composeViews({views, layout, links})` with `grid`, `shareX`, and
`alignX` from `@tanstack/charts/view`, which builds one host from several definitions but
whose child definitions cannot carry tooltips, selection, or controls; and separate `Chart`
hosts that share a cursor (`createChartCursor()` and `cursorHost` from
`@tanstack/charts/cursor`, used as `cursor: {use: cursorHost, controller, mode: "focus",
match: "x"}`), where each chart paints its own crosshair and tooltip. A scatter is the `dot`
mark with `x`, `y`, and `r`. The local source corpus
(`mori://TanStack/charts`, checked out at `/Users/shinzui/Keikaku/hub/tanstack/tanstack-charts-project/charts`; inside that checkout, see
`docs/guides/faceting-and-composition.md` and `docs/reference/view-composition.md`) follows
a newer release than the pin, so confirm option names in
`packages/charts/node_modules/@tanstack/charts/dist/`.

**Decisions that bind this plan.**
[ADR-3](../adr/0003-metricchart-is-the-single-chart-boundary.md) (single chart boundary, no
dual axes, absent data stays absent, colour follows the series),
[ADR-2](../adr/0002-the-shell-owns-layout-sheets-and-the-tab-workspace.md) (tab state is
mirrored to the URL),
[ADR-5](../adr/0005-a-fake-kansoku-is-the-default-backend-and-a-real-one-gates-releases.md)
(visual work is accepted by reading it), and the record the foundation plan adds stating
that a chart may combine several aggregate answers when each axis or series says which
answer and which reduction it shows.


## Plan of Work

### Milestone 1 — prototype the panel mechanism

This milestone answers one question: which mechanism draws stacked panels well enough. Work
in a scratch scenario (`apps/web/src/routes/dev/-scenarios/multi-measure.ts`, entry
`panels-prototype`) over the `stickiness` fixture: the two counts in the upper panel, the
ratio in the lower. The criteria, all required: the panels stack in one column at full
width; each has its own y-axis whose ticks use its own value kind (counts above,
percentages below); the time axes line up to the pixel; hovering a day shows that day's
values (a tooltip in the hovered panel is enough; all panels at once is better); the legend
toggles a series; and the picture exports as one SVG through the existing `serializeSvg` in
`packages/charts/src/export/svg.ts`. Try `facet` first, because the codebase already uses
it and it yields one SVG; if a criterion fails, try `composeViews`; if that fails, separate
hosts with a shared cursor, in which case export must combine the hosts' SVGs and that
work becomes part of M2. Record which criterion ruled a mechanism out, and the chosen one,
in the Decision Log. Delete the prototype scenario once M2's real scenario replaces it.

### Milestone 2 — the panels kind

Add `panels` to `CHART_KINDS`. Create `packages/charts/src/transform/panels.ts` with
`toPanels(result, options)`, returning `{title, valueKind, series}[]`. For a `"measures"`
answer, put each series in the panel of its value kind, read from a new option
`seriesKinds?: Record<string, ValueKind>` keyed by the series' `measure` value and
defaulting to `options.valueKind`; panels appear in first-seen order and are titled by the
measures they hold. For a `"composed-metrics"` answer, one panel per part from `splitParts`,
titled with the part's label, with the value kind from `options.partMeta`; inside a panel
the series are the part's own groups. Create `packages/charts/src/definitions/panels.ts`
with `panelsDefinition(context)`, built with M1's mechanism: each panel draws its series as
lines over a UTC time axis, with a zero baseline rule, the panel's title above it, and
value-kind ticks; one colour scale across all panels, whose domain is the union of series
labels, so a group has the same colour in every panel and one legend serves all. Export
`marksOf` from `temporal.ts` as `temporalMarks` and reuse it rather than re-deriving line
marks. Register the kind in a `multiMeasureKinds` array in that file: label `Panels`, family
`trend`, `order: {measures: 5, "composed-metrics": 10}`, a `height` of 180 per panel plus
the legend, and no brush. Add the option to `ChartOptions`.

In `apps/web/src/features/explore/routes.ts`, add `seriesKinds?: Record<string, ValueKind>`
to `RouteCapability`, set `{ratio: "ratio"}` for stickiness, and pass it in
`result-panel.tsx`'s options. Update the stickiness row of the matrix in
`packages/charts/src/kinds.test.ts` (Panels first) and any explorer spec that assumed
stickiness opens as a line. Replace the prototype with the scenario `panels-stickiness` and
add it to a new spec `apps/web/e2e/charts/multi-measure.spec.ts` through `shootScenario`.

### Milestone 3 — a second metric in the explorer

Create `apps/web/src/features/explore/compose-metrics.tsx` and register it from the explore
feature's `register.ts`. `resolve` returns the base part (`id: "base"`, labelled from
`routeCapabilities[route].label` and the measure's label, with `valueKindFor` and
`reductionOf`) followed by one part per variant: the base state's `from`, `to`, `timeGrain`,
`groupBy`, and `filters` merged with the variant's route and options, turned into a query
with `queryOfState`. `Control` shows the added metrics as removable rows and an "Add
metric" button (at most two): a route select and that route's option controls, reusing the
`RouteOptions` rendering in `query-panel.tsx` (export it). Offer only routes whose grains
include the tab's grain (`grainsFor`), and leave out stickiness, lifecycle, and conversion;
disable the whole control, with the reason, when the tab's own route is stickiness or
lifecycle or has no grain. Do not allow a variant identical to the base or to another
variant. When a part is invalid or fails (a route that rejects the tab's grouping answers
with a kansoku problem), the foundation's panel shows the problem with the part's label.

In `result-panel.tsx`, when the result carries `@metric`, build `options.partMeta` from the
parts (`valueKind`, `reduction`, and an axis label of the part's label followed by
`reductionLabel` in parentheses). Write `apps/web/e2e/explore/multi-measure.spec.ts`: a
Sessions tab at a fixed range; Compare → Metrics → add Sessions with measure Bounce rate;
expect two panels titled with the two labels, percentages on the second panel's axis,
`compose` in the URL, and the same after a reload; the Table kind shows a `metric` column;
adding Users with a rolling window while the grain is week is refused with a reason.

### Milestone 4 — the scatter kind

Add `scatter` to `CHART_KINDS`. Create `packages/charts/src/transform/scatter.ts` with
`toScatter(result, partMeta)`: split the two parts, reduce each with its part's reduction,
and join them on the one grouping dimension's value, returning `{rows: {key, label, x, y}[],
dropped}` where `dropped` counts group values present in only one part. Create the
definition in `definitions/panels.ts` (or a sibling file in the same array): `dot` marks
with a fixed radius, text labels beside the dots when there are at most fifteen, linear
scales with nice bounds and grid lines, axis labels from `partMeta[label].axisLabel`, tick
formats from each part's value kind, a tooltip naming the group and both formatted values,
nearest-point focus, and `select: false`. Register it: label `Scatter`, family `compare`,
`order: {"composed-metrics": 20}`, `when` exactly two parts, exactly one non-structural
dimension (`dimensionsOf(result).length === 1`), and at least three joined rows. When
`dropped` is not zero, `notice` returns "{n} groups lack one of the two metrics and are not
drawn".

Add the fixture `sessions.bounce-rate.grouped` (`/metrics/sessions` with
`&measure=bounce_rate&groupBy=source`) to `packages/testing/src/scripts/requests.ts`,
generate it, and add its matrix row to `kinds.test.ts`. Add the scenarios `panels-metrics`
(the `sessions` and `sessions.bounce-rate` fixtures composed under `METRIC_PART_KEY`) and
`scatter-metrics` (`sessions.grouped` and `sessions.bounce-rate.grouped`), shoot both, and
add the scatter case to the explorer spec: with a grouping by Channel and one added metric,
Scatter is offered, draws one dot per channel, and its axes read "Sessions (total)" and
"Bounce rate (daily average)"; with no grouping, Scatter is not offered.

At completion, update ADR-3 to say that paired panels are how this UI shows measures with
different units.


## Concrete Steps

From the repository root, inside the dev shell:

```bash
bun run check
bun run test
bun run test:e2e --project charts
bun run test:e2e --project explore
```

All pass before any change. During M1, look at the prototype while editing:

```bash
bun run dev
```

Open `http://localhost:3000/dev/charts?scenario=panels-prototype` and check each criterion
in both themes (the footer's theme toggle). After M4's fixture:

```bash
bun run --filter @kansoku-ui/testing fixtures
git status --short packages/testing/fixtures
```

```text
?? packages/testing/fixtures/sessions.bounce-rate.grouped.json
```

New screenshot tests fail on their first run while writing baselines; open the images under
`apps/web/e2e/charts/multi-measure.spec.ts-snapshots/`, read them, and run again.

Commit at each milestone with Conventional Commits and both trailers:

```text
feat(charts): draw stickiness as paired panels

MasterPlan: docs/masterplans/2-expand-the-chart-library-with-cohort-analyses-and-richer-chart-forms.md
ExecPlan: docs/plans/14-add-multi-measure-charts-paired-panels-and-a-two-metric-scatter.md
```


## Validation and Acceptance

M1: the Decision Log names the mechanism and, for each rejected one, the criterion it
failed, with a screenshot path or a one-line observation as evidence.

M2: for the `stickiness` fixture, `toPanels` returns two panels, the first holding
`daily_active` and `rolling30_active` as counts and the second holding `ratio` as a ratio;
the screenshot shows the ratio as a visible line between about 20% and 33% (the fake draws
the rolling count at three to five times the daily one) with a percentage axis; a Stickiness tab opens in Panels, and Line is still offered.

M3: the spec's panels cases pass. By hand, Sessions with Bounce rate added shows two panels
whose time axes align; adding a grouping by Channel gives each panel one line per channel in
matching colours with one legend; removing the added metric returns the plain chart and
removes `compose` from the URL.

M4: `toScatter`'s tests cover a sum reduction, an average reduction, and a group missing
from one part; the screenshot shows four labelled dots; the spec's scatter case passes.

All of `bun run check`, `bun run test`, and the `charts` and `explore` Playwright projects
pass, and every new screenshot has been read in both themes.


## Idempotence and Recovery

Every step is additive and repeatable. The prototype is throwaway by design: it lives in a
scenario file and is removed when M2's scenario lands. If none of the three mechanisms meets
every criterion, stop and record which criteria conflict; the fallback that preserves the
purpose is the third mechanism with a tooltip per panel and an export that draws the panels
one above another, and choosing it is a decision to record, not a failure. Removing the
`registerComposition("metrics", …)` line disables the feature without invalidating URLs.


## Interfaces and Dependencies

Prerequisite: `docs/plans/11-add-a-chart-kind-registry-composed-chart-inputs-and-a-chart-options-panel.md`
complete (registry, shapes, `@metric` composition, reductions, the `compose` slot,
scenarios).

This plan adds, in `@kansoku-ui/charts`: the kinds `panels` and `scatter`; `toPanels` and
`toScatter`; `temporalMarks` (the exported form of `marksOf`); and
`ChartOptions.seriesKinds`. In the explorer: the `"metrics"` composition and
`RouteCapability.seriesKinds`. The plan
`docs/plans/17-add-analytical-overlays-moving-average-cumulative-total-bands-and-annotations.md`
adds overlays to the line, area, and column kinds only; a `panels` chart must ignore
overlay options without error, and whichever of the two plans is implemented second adds a
test for that.
