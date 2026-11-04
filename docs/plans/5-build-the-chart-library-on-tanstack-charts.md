---
id: 5
slug: build-the-chart-library-on-tanstack-charts
title: "Build the chart library on TanStack Charts"
kind: exec-plan
created_at: 2026-11-04T14:37:41Z
intention: "intention_01m6kfkc2ze57b93nqz2cw1zv1"
master_plan: "docs/masterplans/1-build-the-kansoku-analytics-ui.md"
provenance:
  created_by:
    model: "claude-fable-5-1"
    harness: "claude-code"
    at: 2026-11-04T14:37:41Z
  revisions:
    - model: "claude-opus-5-5"
      harness: "claude-code"
      at: 2026-11-04T16:51:21Z
      mode: "implement"
      note: "EP-5 implemented: MetricChart, all chart kinds, transforms, export, gallery"
---

# Build the chart library on TanStack Charts

This ExecPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.
Record friction met while implementing in the friction-log bundle as it occurs (see FRICTION.md).


## Purpose / Big Picture

Kansoku answers every analytics question with the same shape: a list of points, each with
an optional time `bucket`, a `group` object of dimension values, and a numeric `value`. Before
this plan, the repository can fetch those answers (`packages/api`, built by
`docs/plans/2-build-the-server-side-kansoku-connection-and-typed-api-layer.md`) but cannot
draw them. After this plan, the workspace package `packages/charts` (`@kansoku-ui/charts`)
turns any kansoku `MetricResult` into an accessible, themed, interactive chart with one
component call: `<MetricChart result={result} kind="line" options={{}} />`. It knows which
chart kinds a given result can honestly support, draws time series as lines, areas, and
columns (plain, stacked, or normalized to 100 %), rankings as horizontal bars, composition as
a donut, bucket-by-group matrices as a heatmap, a headline as a stat tile with a sparkline,
funnels as step bars with conversion rates, retention as a cohort-by-offset matrix or as
curves, event paths as a flow diagram, experiment variants as grouped columns or lines, and
every result as a sortable table. It supports hovering (tooltips and a crosshair), toggling
series from the legend, brushing a time range, selecting a point, faceting into small
multiples, reference lines, data labels, and export to CSV, SVG, and PNG. It renders
correctly on the server (TanStack Start pre-renders every page) and follows the
application's light and dark themes and its Paper Mono typeface.

You can see it working in two ways. Running `bun run --filter @kansoku-ui/charts test` in the
repository root renders every chart kind over recorded kansoku responses and passes. Running
`bun run dev` and opening `http://localhost:3000/dev/charts` shows a gallery with every kind
drawn from the same fixtures, in the current theme, with working tooltips, legend toggles,
and a brush. The gallery exists only in development builds.

Nothing in this plan talks to kansoku or knows about queries, tabs, or the shell; the metric
explorer (`docs/plans/6-build-the-metric-explorer-for-time-series-and-grouped-metrics.md`),
the behavioural analyses (`docs/plans/7-…`), and the overview (`docs/plans/9-…`) compose this
package.


## Progress

- [x] M1 — Package, theme bridge, `toSeries`, and the first kinds: `@kansoku-ui/charts`
  builds; `packages/charts/src/theme.css` maps TanStack Charts' palette variables to the
  shadcn tokens and `packages/ui/src/styles/globals.css` carries eight categorical chart
  tokens for light and dark that pass the contrast test; `line`, `area`, `column`, `stat`,
  and `table` render over the events and page-views fixtures in vitest with the expected
  number of marks.
  (2026-11-04: `theme.test.ts` passes both themes; `line`, `area`, `column`, `stat`, and `table` render over the fixtures with the expected marks.)
- [x] M2 — Grouped kinds and interactions: multi-series line and area, `area-stacked`,
  `area-normalized`, `column-stacked`, `column-normalized`, `heatmap`, `bar`, `donut`, and
  facets render over grouped fixtures; the legend toggles series, a brush reports a snapped
  date range through `onBrush`, and a click reports a point through `onPointSelect`, all
  proven by vitest and keyboard-driven assertions.
  (2026-11-04: legend toggle, keyboard brush with half-open bucket-aligned output, and point selection pass in `metric-chart.test.tsx`; every grouped kind and facets render.)
- [x] M3 — Analysis kinds: `funnel`, `retention-matrix`, `retention-curves`, `flow`, and
  `variants` render over the funnel, retention, paths, and experiment fixtures, preserving
  immature retention cells as absent (not zero) and keeping `(other)` and `(end)` as
  terminal flow nodes.
  (2026-11-04: analysis kinds render; blank matrix cells equal absent offsets, flow nodes equal distinct (step, name) pairs, variants equal distinct `variant` values.)
- [x] M4 — Export, states, gallery, and the result-to-chart contract check: `toCsv`, `toSvg`,
  and `toPng` produce files with the expected dimensions; the empty and error states render,
  including the `metric_result_too_large` hint; `http://localhost:3000/dev/charts` renders
  every `ChartKind` over every EP-3 fixture without console errors, is absent from the
  production build, and its Playwright screenshots are recorded in light and dark.
  (2026-11-04: `/dev/charts` renders every kind with no console errors; 24 screenshots recorded; the build holds no fixture data and answers `/dev/charts` with 404.)


## Surprises & Discoveries

- `@tanstack/charts` is pinned at 1.1.0 (1.2.1 clears the gate on 2026-11-09). The corpus docs follow `main`, and the local
  checkout has no release tags, so API details were checked against the installed `dist/*.d.ts`. In this release a mark's class
  is on a wrapping `<g>` (`g.ts-chart__line`, `.ts-chart__bar rect`), not on the path, a text's alignment is `anchor`, and a mark's
  `fill` is static, so intensity paint is an ordinal `color` scale of ten `color-mix` levels.
- A bare `y` on an area stacks by default; overlapping areas use `y1: () => 0, y2: "value"`.
- A separate `z` makes `interactiveColorLegend` paint-only: `filterMark` hides a series only when the mark's series come from `color`.
- `@tanstack/react-table` 9.3.1 takes `features: tableFeatures({rowSortingFeature, sortedRowModel: createSortedRowModel()})`, not the
  `_features`/`_rowModels` the corpus docs describe.
- The shadcn aria `Table` is a React Aria collection: `TableHeader` holds columns directly, with no header row. Rendering a 10,000-point
  answer through it stalls the page, so `ResultTable` shows the first 500 rows and says so.
- Under jsdom `new URL(relative, import.meta.url)` is jsdom's `URL`, which `fileURLToPath` rejects, so `packages/testing` builds paths with
  `dirname(fileURLToPath(import.meta.url))`.
- The fake's `(end)` could rank out of `top` on the last step; it now always keeps one slot. The gallery found this.
- Interactive legend buttons use `Canvas`/`CanvasText`, so `.dark` must set `color-scheme: dark`; both themes now set it.


## Decision Log

- Decision: `@kansoku-ui/charts` is the only module that imports `@tanstack/charts`; screens
  never author chart definitions themselves. `MetricChart`'s props, the `ChartKind` union,
  and the transform names are fixed by the MasterPlan's "Chart contracts" integration point.
  Rationale: The explorer, the behavioural analyses, and the overview all draw the same
  result shape; one owner keeps theme, accessibility, and interaction behaviour identical
  across screens. Fixed in `docs/masterplans/1-build-the-kansoku-analytics-ui.md`.
  Date: 2026-11-04

- Decision: Missing buckets become gaps (`null`) in line and area series and zeros only in
  stacked and normalized kinds, which cannot stack a gap; the choice is explicit in
  `toSeries` through `fillMissing`, and stacked definitions force `"zero"`.
  Rationale: Kansoku omits a bucket when a group had no matching events (its ungrouped
  series fill zero days, its grouped series do not), and
  `mori://shinzui/kansoku/okf/adrs/concepts/ADR-11` keeps "missing" distinct from a value. A
  gap is the honest default; stacking needs a number at every x.
  Date: 2026-11-04

- Decision: Heatmap and retention-matrix cells are painted with CSS `color-mix()` against the
  first palette token, not with a D3 colour scale.
  Rationale: D3 colour scales need concrete colour strings and cannot read the theme's CSS
  variables, so a chart painted with them would not follow the light/dark toggle without a
  re-render; `color-mix(in oklch, var(--ts-chart-1) <p>%, transparent)` does, and keeps
  `d3-scale-chromatic` out of the bundle.
  Date: 2026-11-04

- Decision: `table` is a `ChartKind` rendered by this package with `@tanstack/react-table`,
  and `stat` is an HTML tile with an embedded sparkline, so the explorer switches between
  every view through one `kind` value.
  Rationale: Fixed by the MasterPlan; a result's exact values must always be one click away
  (TanStack Charts' "Choosing a Chart" guide: "a table or textual summary is available when
  exact values are essential").
  Date: 2026-11-04

- Decision: The gallery route `apps/web/src/routes/dev/charts.tsx` stays in the committed
  route tree, throws `notFound()` from `beforeLoad` unless `import.meta.env.DEV`, and loads
  fixtures through a dynamic import inside an `import.meta.env.DEV` branch.
  Rationale: Excluding the file from route generation only in production would rewrite the
  committed `routeTree.gen.ts` on every build; a static `import.meta.env.DEV` guard lets Vite
  drop the fixture chunks from the production bundle while the tree stays stable.
  Date: 2026-11-04

- Decision: `@tanstack/charts` is pinned to the newest 1.x release that is at least seven
  days old on the day M1 runs, and its docs are read at that release tag.
  Rationale: `~/.bunfig.toml` sets `minimumReleaseAge = 604800`; the local corpus docs
  follow unreleased `main`. 1.1.0 clears the gate on 2026-11-04 and 1.2.1 (published
  2026-11-02) clears it on 2026-11-09.
  Date: 2026-11-04

- Decision: Fixtures reach the gallery through `import.meta.glob` under a static `import.meta.env.DEV` guard, and production exclusion is
  verified by grepping the build for a fixture-only string rather than a `$comment` marker in every fixture.
  Rationale: The fixtures are raw kansoku bodies validated by strict-enough wire schemas, and recording from a real kansoku would lose any marker.
  Date: 2026-11-04


## Outcomes & Retrospective

Complete on 2026-11-04. `MetricChart` renders all seventeen kinds over every fixture, with 119 tests and 24 screenshots; the result-to-chart contract
check is `apps/web/e2e/charts/gallery.spec.ts`. No friction entries were recorded under this plan. Durable decisions are in
[ADR-3](../adr/0003-metricchart-is-the-single-chart-boundary.md).


## Context and Orientation

**The repository.** This is a bun workspace (root `package.json` lists `apps/*` and
`packages/*`). `apps/web` is the TanStack Start application; `packages/ui`
(`@kansoku-ui/ui`) holds the shadcn/ui components generated from the React Aria base, the
Paper Mono font, and the theme tokens in `packages/ui/src/styles/globals.css`;
`packages/api` (`@kansoku-ui/api`) holds the kansoku wire schemas and the metric query
model; `packages/testing` (`@kansoku-ui/testing`) holds recorded kansoku responses under
`packages/testing/fixtures/` and the fake kansoku server; `packages/charts` exists with a
manifest (`@kansoku-ui/charts`) and no source yet. Root scripts are `bun run dev`, `bun run
build`, `bun run check` (typecheck, lint, format check), `bun run test` (vitest, always
through `bun run`), and `bun run test:e2e` (Playwright). All of this was created by
`docs/plans/1-scaffold-the-workspace-design-system-and-application-skeleton.md`.

**Kansoku's answer shape.** Every metric route of the kansoku analytics service returns a
`MetricResult`: `{metric: string, points: MetricPoint[]}` where a `MetricPoint` is `{bucket:
string | null, group: Record<string, string | null>, value: number}`. `metric` names the
route (`"events"`, `"page-views"`, `"funnel"`, …). `bucket` is the start of a time bucket
(`"2026-07-20"` for day, week, and month grains; verify the hour-grain spelling against the
fixtures and record it in Surprises & Discoveries) or `null` for an unbucketed answer. `group`
always exists and carries whatever dimensions the query grouped by, plus structural keys
some routes add: `step` and `index` (funnels), `measure` (stickiness, sessions, funnel timing:
`count`, `p50_seconds`, `p90_seconds`, `entries`, `daily_active`, `rolling30_active`,
`ratio`), `status` (lifecycle: `new`, `returning`, `resurrecting`, `dormant`), `cohort` and
`offset` (retention), `from`, `to`, and `step` (paths), and `variant` (experiments). Group
values are nullable strings, and `null`, the empty string, and the literal `other` are three
distinct values (`mori://shinzui/kansoku/okf/adrs/concepts/ADR-11`). A result has at most
10,000 points; a larger answer is refused with the problem code `metric_result_too_large`
(`mori://shinzui/kansoku/okf/adrs/concepts/ADR-9`), which this package must render as
guidance. Retention omits an offset that has not matured instead of reporting zero; a matrix
must show those cells as absent. The zod schemas and TypeScript types for all of this live in
`packages/api/src/wire/` (`metricResult`, `metricPoint`, `problemDetails`, and the
`KansokuError` class in `packages/api/src/errors.ts`), delivered by EP-2's first milestone.

**TanStack Charts.** `@tanstack/charts` is a grammar-of-graphics library: a chart is a
*definition* built with `defineChart({marks, scales, color?, tooltip?, focus?})`, where
*marks* (`lineY`, `areaY`, `barY`, `barX`, `cell`, `text`, `ruleY`, …) map rows of your own
data onto visual channels through *scales*, and *guides* (axes, grids, legends) explain the
scales. The React adapter `@tanstack/charts/react` exports `<Chart definition ariaLabel
height initialWidth onSelect …/>`; `@tanstack/charts/react/tooltip` exports the same
component with a `renderTooltipBody` prop for React-composed tooltips. Compact scales come
from exact subpaths (`@tanstack/charts/scales/linear`, `/scales/band`, `/scales/point`,
`/scales/ordinal`); temporal axes use `scaleUtc` from `d3-scale`, which the application must
declare directly (`d3-scale` 4.0.2 and `@types/d3-scale`). Optional capabilities are exact
subpaths: `@tanstack/charts/tooltip` (and `/tooltip/portal`), `/crosshair`, `/legend`
(`interactiveColorLegend`), `/interaction/brush` (`brushX`), `/interaction/signal`
(`controlledSignal`), `/selection` (`keyedSelection`), `/polar` (`polar`, `pie`,
`radialArc`), `/network/sankey` (`sankeyDiagram`), `/export` (`serializeChartSvg`,
`renderChartImage`), and `facet` from the root. Stacking is a mark option: `layout:
stack({order, offset: "normalize"})` from the root `stack` export; grouping is `layout:
group()`. The theme is CSS: charts use `currentColor` for text and grids and six palette
variables `--ts-chart-1` … `--ts-chart-6`. Rows whose positional value is `null` create gaps
in lines and areas. The library's docs are in the local corpus at
`/Users/shinzui/Keikaku/hub/tanstack/tanstack-charts-project/charts/docs/` (concepts,
reference/marks, guides, framework/react); they follow unreleased `main`, so read the
release-source docs at the pinned tag (`git -C
/Users/shinzui/Keikaku/hub/tanstack/tanstack-charts-project/charts show v<version>:docs/…`
or `https://github.com/TanStack/charts/tree/v<version>/docs`) when a detail matters. The
package's `exports` map in `packages/charts-core/package.json` of that corpus is the
authoritative list of subpaths.

**Design guidance.** Hex's chart editor (the user's stated inspiration) offers column and
bar charts (grouped, stacked, 100 % stacked), line and area (including 100 % stacked area),
histogram, scatter, and pie, with colour-by, faceting, top-N with an "Other" bucket,
reference lines, data labels, legends, tooltips, and brush selection. Kansoku returns
aggregates, so histograms and scatter plots have no input and are excluded by the MasterPlan;
everything else maps onto a `ChartKind` below. TanStack Charts' "Choosing a Chart" guide
(`docs/guides/choosing-a-chart.md`) supplies the acceptance rules this plan enforces: bars
include zero on the quantitative axis, lines connect only ordered domains, there are no dual
quantitative axes (use aligned small multiples instead), bubble radius is area-preserving
(not used here), colour is never the only carrier of meaning, empty and missing states are
explicit, keyboard behaviour matches pointer behaviour, and a table is always available.

**ADR context.** This repository's `docs/adr/` is bootstrapped by EP-1 and its first
record, written by EP-2, fixes the credential boundary (`docs/adr/0001-*.md` once it
exists); it does not constrain this plan beyond the fact that results arrive through server
functions. The cross-repository decisions that bind this plan are kansoku's
`mori://shinzui/kansoku/okf/adrs/concepts/ADR-9` (bounded complete answers; render
`metric_result_too_large` as guidance) and
`mori://shinzui/kansoku/okf/adrs/concepts/ADR-11` (nullable, namespaced group keys;
immature retention omitted), and keiro-ui's
`mori://shinzui/keiro-ui/okf/adrs/concepts/ADR-8` (shadcn on React Aria, Paper Mono as the
single typeface), which this repository adopts. This plan proposes one new local ADR at its
completion: the chart contract (`MetricChart` as the single chart boundary, the kind matrix,
and the gaps-versus-zeros rule).


## Plan of Work

The package grows in four milestones, each ending with vitest proof over fixtures and, from
M4, a browser gallery.

**Package layout.** `packages/charts/package.json` (`@kansoku-ui/charts`, `"type":
"module"`, `exports` for `"."` → `./src/index.ts`, `"./theme.css"` → `./src/theme.css`,
and `"./transform"` → `./src/transform/index.ts`) depends on `@tanstack/charts`,
`@tanstack/react-table`, `d3-scale`, and the workspace packages `@kansoku-ui/api` and
`@kansoku-ui/ui`, with `react` and `react-dom` as peers and `vitest`, `jsdom`,
`@testing-library/react`, `@types/d3-scale`, and `culori` (for the contrast test) as dev
dependencies, all at the MasterPlan's pins. Source files: `src/index.ts` (public exports),
`src/metric-chart.tsx` (`MetricChart`), `src/kinds.ts` (`ChartKind`, `supportedKinds`),
`src/options.ts` (`ChartOptions`), `src/transform/{index,series,retention,funnel,flow,
variants}.ts`, `src/definitions/<kind>.ts` (one `defineChart` builder per kind;
`stat.tsx` and `table.tsx` are React components), `src/interactions.ts` (legend, brush,
selection wiring), `src/format.ts` (Intl-based number, percent, duration, and bucket
formatters; exported so the application's `lib/format.ts` can delegate `formatBucket`),
`src/theme.css`, `src/states.tsx` (`EmptyState`, `ErrorState`), `src/export/{csv,svg,
png}.ts`, and `src/test/setup.ts` (a `ResizeObserver` stub for jsdom).

**The public contract.** `ChartKind` is exactly `"line" | "area" | "area-stacked" |
"area-normalized" | "column" | "column-stacked" | "column-normalized" | "bar" | "donut" |
"heatmap" | "stat" | "table" | "funnel" | "retention-matrix" | "retention-curves" | "flow" |
"variants"`. `MetricChart` takes `{result: MetricResult, kind: ChartKind, options:
ChartOptions, grain?: TimeGrain, onBrush?: (range: {from: Date, to: Date}) => void,
onPointSelect?: (point: SelectedPoint) => void, height?: number}` where `SelectedPoint` is
`{bucket: string | null, group: Record<string, string | null>, value: number, seriesKey:
string}`. `ChartOptions` is `{topN?: number | null, otherLabel?: string, hiddenSeries?:
string[], facet?: boolean, referenceLines?: {value: number, label?: string}[], dataLabels?:
boolean, points?: boolean, valueKind?: "count" | "ratio" | "seconds" | "amount", fillMissing?:
"gap" | "zero", statAggregate?: "sum" | "last" | "average", comparison?: {result:
MetricResult, label: string}, ariaLabel?: string, ariaDescription?: string}`; every field is
optional and `MetricChart` applies the defaults named below. `supportedKinds(result, query?)`
returns the kinds the result shape can render, in display order, using `result.metric` and
the presence of buckets and non-structural group keys: a bucketed result with no or one
grouping dimension supports `line`, `area`, `column`, `stat`, `table`; a bucketed result with
grouping supports `line`, `area`, `area-stacked`, `area-normalized`, `column`,
`column-stacked`, `column-normalized`, `heatmap`, `table` (and `facet` as an option on any of
them); an unbucketed grouped result supports `bar`, `donut`, `table`; a `funnel` or
`experiments/funnel` result supports `funnel`, `table`; a `retention` result supports
`retention-matrix`, `retention-curves`, `table`; a `paths` result supports `flow`, `table`;
`experiments` and `experiments/conversion` support `variants`, `table`. The first kind in the
list is the default the explorer selects.

**M1 — package, theme bridge, `toSeries`, first kinds.** Create the package and its test
setup. Write `src/theme.css`:

```css
.ks-chart {
  --ts-chart-1: var(--chart-1);
  --ts-chart-2: var(--chart-2);
  --ts-chart-3: var(--chart-3);
  --ts-chart-4: var(--chart-4);
  --ts-chart-5: var(--chart-5);
  --ts-chart-6: var(--chart-6);
  color: var(--foreground);
  font-family: var(--font-mono);
  min-width: 0;
}
```

and extend `packages/ui/src/styles/globals.css`: replace shadcn's five neutral chart tokens
with eight categorical tokens of similar lightness and chroma and spread hues, add
`--color-chart-6`, `--color-chart-7`, `--color-chart-8` to the `@theme inline` block, and
import `@kansoku-ui/charts/theme.css` from `apps/web`'s root stylesheet. Use these values as
the starting point:

```css
:root {
  --chart-1: oklch(0.55 0.16 250);
  --chart-2: oklch(0.6 0.15 160);
  --chart-3: oklch(0.68 0.16 60);
  --chart-4: oklch(0.57 0.18 320);
  --chart-5: oklch(0.6 0.17 20);
  --chart-6: oklch(0.6 0.12 200);
  --chart-7: oklch(0.55 0.15 290);
  --chart-8: oklch(0.65 0.13 110);
}
.dark {
  --chart-1: oklch(0.74 0.14 250);
  --chart-2: oklch(0.76 0.14 160);
  --chart-3: oklch(0.8 0.15 60);
  --chart-4: oklch(0.74 0.16 320);
  --chart-5: oklch(0.75 0.15 20);
  --chart-6: oklch(0.76 0.11 200);
  --chart-7: oklch(0.72 0.14 290);
  --chart-8: oklch(0.8 0.12 110);
}
```

Add `packages/charts/src/theme.test.ts`, which parses these eight values for both themes
from `globals.css` with `culori`, converts them to sRGB, and asserts a WCAG contrast ratio of
at least 3.0 against the theme background (`oklch(1 0 0)` light, `oklch(0.145 0 0)` dark)
for every token, and an oklch distance of at least 0.12 between every pair of tokens so
adjacent series stay distinguishable; adjust lightness or hue until the test passes and
keep the passing values. The palette is a starting point for the brand, not a decision about
it; record any swap in the Decision Log.

Implement `toSeries(result, {grain, groupBy, topN, otherLabel, fillMissing})` in
`src/transform/series.ts`: a *series* is one line or stack layer, keyed by the joined values
of the non-structural group dimensions (`"web"`, `"web · /pricing"`), with labels `(missing)`
for `null` and `(empty)` for `""`; `points` are `{bucket: Date | null, value: number |
null}` sorted by bucket; the expected bucket sequence comes from the observed buckets (or from
`from`, `to`, and `grain` when the caller passes them in `options`), and absent buckets get
`null` (`"gap"`) or `0` (`"zero"`); series are ranked by total value and, when `topN` is a
number (default 12), the rest fold into one `otherLabel` series (default `(other)`) summed
per bucket, while `topN: null` disables folding (the explorer passes `null` for
measure-structured results such as stickiness and lifecycle). Export `seriesKeys(result)`
and `structuralKeys` (the set `step`, `index`, `measure`, `status`, `cohort`, `offset`,
`from`, `to`, `variant`) so `supportedKinds` and the explorer agree on what a "dimension"
is. Then write the first definitions: `line` (`lineY` with `z: "series"`, `scaleUtc` on x,
`scaleLinear` with `nice` and `grid` on y, `focus: "group-x"`, a `crosshair` on x, tooltip
with portal, `points` from options), `area` (`areaY` from the zero baseline, one series or
overlapping translucent layers), `column` (`barY` on a `scaleBand` of buckets, grouped with
`layout: group()` when there are several series), `stat` (a `@kansoku-ui/ui/components/card`
tile with the headline value by `statAggregate`, default `"sum"` for counts and `"last"` for
ratios, the delta against `options.comparison` when present, and a 48-pixel `lineY`
sparkline with `guides: false`), and `table` (`@tanstack/react-table` over
`@kansoku-ui/ui/components/table` with one column per group dimension plus bucket and value,
sortable, sticky header, values formatted by `valueKind`). `MetricChart` wraps every
TanStack chart in `<div className="ks-chart">`, passes `ariaLabel` (default
`"<metric> by <dimensions> over <range>"`), `height` (default 320), and `initialWidth`
(default 720) so SSR output is sized, and memoizes the definition on `result`, `kind`, and
`options`. Acceptance: vitest renders each kind over the `events` and `page-views` fixtures
and finds the expected marks (one `path.ts-chart__line` per series, one `rect` per bucket
for columns, the formatted headline text for the stat, one `<tr>` per point for the table).

**M2 — grouped kinds and interactions.** Add `area-stacked` and `column-stacked`
(`layout: stack({order: seriesOrder})` with `fillMissing: "zero"` forced), `area-normalized`
and `column-normalized` (`stack({offset: "normalize"})` with a percent axis), `heatmap`
(`cell` on band scales of bucket × series, `fill` computed as `color-mix(in oklch,
var(--ts-chart-1) <p>%, transparent)` where `p` is 10–100 by value over the maximum, plus an
HTML ramp legend rendered by `MetricChart`), `bar` (`barX` on a `scaleBand` of series labels
sorted descending, optional `text` data labels), `donut` (`pie` from `@tanstack/charts/polar`
feeding `radialArc` inside `polar`, inner radius at 60 % of the outer, a `(other)` fold at
`topN`, and a visible warning badge when more than six slices remain), and facets
(`options.facet` draws `facet(rows, {by: facetKey, axes: "outer", columns: auto})` over the
second grouping dimension, capped at twelve cells with a notice). Wire interactions in
`src/interactions.ts`: an explicit `scaleOrdinal` colour scale whose domain is every series
key (so a hidden series does not recolour the rest) with `interactiveColorLegend` bound to a
`controlledSignal` of `options.hiddenSeries`; `brushX` from
`@tanstack/charts/interaction/brush` on temporal kinds, bound to a `controlledSignal` whose
change handler snaps the range to bucket boundaries for the given `grain` and calls
`onBrush({from, to})`, with the current range shown as text and a reset button beside the
chart; and `keyedSelection` with key `${seriesKey}|${bucket}` so the selected point stays
highlighted, while the adapter's `onSelect` maps the `ChartPoint` back to its row and calls
`onPointSelect`. Add `options.referenceLines` (`ruleY` with `strokeDasharray: "4 2"` and a
`text` label at the right edge) and `options.dataLabels` (`text` above bars). Acceptance:
vitest renders the grouped fixtures (events grouped by `source`, revenue grouped by
`prop:plan`, page views by `route` and week) through each kind, asserts series counts and
stacking (the top boundary of a stacked area equals the sum), toggles a legend button
(`aria-pressed`) and asserts the series disappears, drives the brush handles with arrow keys
and asserts `onBrush` received bucket-aligned dates, and clicks a column and asserts
`onPointSelect` received its `group` and `bucket`.

**M3 — analysis kinds.** Implement `toFunnelSteps(result)` (steps ordered by `group.index`,
reached counts from `measure = count`, conversion from the previous step and from the first,
`p50_seconds`/`p90_seconds` rows attached to their step, the `entries` point kept aside, one
step series per grouping value when grouped) and `funnel` (`barY` per step with
`scaleBand`, grouped bars when grouped, `text` labels with the step-to-step percentage, and
timing rendered as a second line of labels under the step name — never as a second
quantitative axis). Implement `toRetentionMatrix(result)` (rows are cohorts ascending,
columns are numeric offsets ascending, each cell `value / offset0` or `null` when the point is
absent because the offset has not matured; one matrix per extra grouping value) and
`retention-matrix` (`cell` on band scales with `color-mix` paint by percentage, `text`
percentages when the cell is wider than 40 pixels, absent cells drawn as nothing with an
`ariaDescription` noting "offsets not yet observable are blank"), plus `retention-curves`
(`lineY` per cohort over a linear offset axis with a thicker mean curve). Implement
`toFlow(result)` (nodes keyed `${step}:${name}` so a repeated event name at another step is a
distinct node and the graph stays acyclic; `(other)` and `(end)` are terminal nodes per step;
links carry `value`) and `flow` (`sankeyDiagram` from `@tanstack/charts/network/sankey` with
`link`, `rect`, and `text` children, `scales: {x: null, y: null}`, `guides: false`).
Implement `toVariantSeries(result)` and `variants`: for `experiments` (bucketed exposures)
one line per variant; for `experiments/conversion` grouped columns of `exposed` and
`converted` per variant with the `rate` as a data label; for `experiments/funnel` the
`funnel` builder grouped by variant. Acceptance: vitest renders the funnel, retention, paths,
and experiment fixtures and asserts step counts and conversion labels, the number of blank
matrix cells equals the number of absent offsets in the fixture, flow node count equals the
distinct `(step, name)` pairs including terminals, and variant series equal the distinct
`variant` values.

**M4 — export, states, gallery, contract check.** Implement `toCsv(result)` (one row per
point, columns `bucket`, each group key, `value`, RFC 4180 quoting), `toSvg(definition,
{width, height})` through `serializeChartSvg` of a mounted chart, and `toPng(element,
{scale})` through `renderChartImage`, each with a download helper. Implement `EmptyState`
("No data for this range" with the range) and `ErrorState`, which renders a `KansokuError`'s
`code`, `title`, and `detail` verbatim, labels it "retryable" or "permanent", and adds a
hint for `metric_result_too_large` ("widen the time grain or drop a grouping dimension; the
answer would exceed 10,000 points"), `query_range_too_large` ("the range must be at most 366
days"), and `unclosed_observation_window` ("end the range at today or earlier for this
metric"); `MetricChart` renders `EmptyState` when `points` is empty. Add the gallery route
`apps/web/src/routes/dev/charts.tsx`: `beforeLoad` throws `notFound()` unless
`import.meta.env.DEV`; the component loads fixtures with `const fixtures =
import.meta.env.DEV ? await import("@kansoku-ui/testing/fixtures") : null` and renders a
section per fixture with every kind from `supportedKinds` in both themes side by side.
Record Playwright screenshots in `apps/web/e2e/charts/gallery.spec.ts`
(`toHaveScreenshot` per kind, light and dark, with `maxDiffPixelRatio: 0.01`). Acceptance:
`bun run build` succeeds and `grep -r "kansoku-fixture-marker" apps/web/.output` finds
nothing (every fixture file carries that marker string in a `$comment` field), `bun run
start` answers `/dev/charts` with 404, and `bun run dev` renders the gallery with no console
errors.


## Concrete Steps

Run every command from the repository root `/Users/shinzui/Keikaku/bokuno/kansoku-project/kansoku-ui`
inside `nix develop` (or a shell where `bun`, `node`, and `just` are on the path).

Check which release clears the seven-day gate before installing:

```bash
npm view @tanstack/charts time --json | node -e '
const t = JSON.parse(require("fs").readFileSync(0, "utf8"))
const cut = Date.now() - 7 * 86400e3
const ok = Object.entries(t).filter(([v, d]) => /^1\.\d+\.\d+$/.test(v) && Date.parse(d) <= cut)
console.log(ok.at(-1))
'
```

Expected output on 2026-11-04 is `[ '1.1.0', '2026-10-09T…' ]`; from 2026-11-09 it is
`1.2.1`. Then install into the package (replace the version with the one printed):

```bash
cd packages/charts
bun add @tanstack/charts@1.1.0 @tanstack/react-table@9.3.1 d3-scale@4.0.2
bun add -d @types/d3-scale vitest@5.0.5 jsdom@30.1.3 @testing-library/react@16.3.3 culori @types/culori
cd ../..
```

`bun install` prints the resolved versions and writes `bun.lock`; a line such as `error:
No version matching "1.2.1" found` means the release is younger than seven days — pick the
printed one. Add the workspace dependencies by editing `packages/charts/package.json`
(`"@kansoku-ui/api": "workspace:*"`, `"@kansoku-ui/ui": "workspace:*"`) and run `bun
install` again.

Run the package's tests and the repository checks after each milestone:

```bash
bun run --filter @kansoku-ui/charts test
bun run check
```

Expected: vitest prints one `✓` line per test file (`series.test.ts`, `kinds.test.ts`,
`theme.test.ts`, `definitions/*.test.tsx`, `export.test.ts`) and `Tests  N passed`; `bun
run check` ends without `error` lines.

Start the application and open the gallery (M4):

```bash
bun run fake &
bun run dev
```

Open `http://localhost:3000/dev/charts`; the page lists one section per fixture and one
chart per supported kind, hovering shows a tooltip, clicking a legend entry hides a series,
and dragging on a line chart's x axis shows the selected range text. Then record the gallery
screenshots:

```bash
bun run test:e2e -- --project charts --update-snapshots
bun run test:e2e -- --project charts
```

Expected: the first run writes `apps/web/e2e/charts/gallery.spec.ts-snapshots/*.png`; the
second prints `N passed`. Finally prove the production exclusion:

```bash
bun run build
grep -rl "kansoku-fixture-marker" apps/web/.output || echo "no fixtures in build"
bun run start &
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3000/dev/charts
```

Expected: `no fixtures in build` and `404`.


## Validation and Acceptance

The plan is accepted when, in order: `bun run --filter @kansoku-ui/charts test` passes with a
test per `ChartKind` rendering an EP-3 fixture (or, until EP-3 lands, a hand-written fixture
copied from the examples in `../kansoku/docs/guides/query-metrics.md`) and asserting mark
counts and labels; `packages/charts/src/theme.test.ts` passes for both themes;
`supportedKinds` returns exactly the matrix in Plan of Work for a fixture of every route
(a table-driven test); the interaction tests prove legend toggling, keyboard brushing with
bucket-aligned output, and point selection; `toCsv` of the events fixture equals a checked-in
`expected.csv`; `toSvg` returns an SVG whose `width` and `height` attributes equal the
requested size; the gallery renders in `bun run dev` with no console errors and its Playwright
screenshots pass; and the production build contains no fixture marker and answers
`/dev/charts` with 404. Charts also pass the design checks by inspection in the gallery: bar
and column axes start at zero, no chart has two quantitative axes, every chart has a visible
legend or single-series title, hidden series are also absent from the tooltip, `(missing)`
and `(empty)` appear as distinct series, and the retention matrix leaves immature cells
blank.

The result-to-chart contract check named by the MasterPlan is the gallery over every EP-3
fixture: when a fixture's shape is not accepted by a transform, fix the transform if kansoku's
documentation agrees with the fixture, or record an improvement request against the fake
(`packages/testing`) if the fixture disagrees with kansoku's documented contract.

Proposals beyond required acceptance (not required here): Canvas rendering for results near
the 10,000-point cap (TanStack Charts' `@tanstack/charts/react/canvas`), a quantitative
colour legend for the heatmap, and motion on data updates.


## Idempotence and Recovery

Every step is additive and re-runnable: `bun add` with an explicit version is a no-op when
already installed, vitest and Playwright runs are side-effect free, and `--update-snapshots`
overwrites screenshot files that are checked in and reviewable in a diff. If the installed
`@tanstack/charts` release lacks an export this plan names (the corpus docs follow `main`),
read the release-source docs at the tag, record the gap in Surprises & Discoveries, and
implement the kind with the marks that release offers (for example a stacked `barY` funnel
when a composite is missing) rather than pinning an unreleased version. If `bun install`
refuses a pin because it is younger than seven days, pick the newest older release; never
edit `~/.bunfig.toml`. If jsdom cannot lay out SVG text, keep assertions on mark counts and
attributes, not pixel positions.


## Interfaces and Dependencies

Prerequisites declared by the parent MasterPlan: `docs/plans/1-scaffold-the-workspace-design-system-and-application-skeleton.md`
Complete (workspace, `packages/ui` with theme tokens, `packages/charts` manifest, vitest and
Playwright wiring) and EP-2 M1 accepted (`packages/api/src/wire/` with `metricResult`,
`metricPoint`, `problemDetails`, and `KansokuError`, and `packages/api/src/query/` with the
`TimeGrain` type). `docs/plans/3-provide-a-fake-kansoku-server-and-recorded-fixtures-for-development-and-tests.md`
is a soft dependency: its fixtures under `packages/testing/fixtures/` feed the tests and the
gallery; until it lands, hand-written fixtures at the same paths stand in and are replaced.

This package exports, from `@kansoku-ui/charts`: `MetricChart`, `ChartKind`, `ChartOptions`,
`SelectedPoint`, `supportedKinds`, `structuralKeys`, `seriesKeys`, `toSeries`,
`toRetentionMatrix`, `toFunnelSteps`, `toFlow`, `toVariantSeries`, `toCsv`, `toSvg`, `toPng`,
`formatBucket`, `formatValue`, `EmptyState`, and `ErrorState`; and the stylesheet
`@kansoku-ui/charts/theme.css`. Consumers: `docs/plans/6-…` (explorer: every kind for the
time-series and grouped routes, `onBrush`, `onPointSelect`, `options.comparison`),
`docs/plans/7-…` (funnel, retention, flow, variants), `docs/plans/9-…` (stat tiles and
sparklines). Libraries whose choice matters: `@tanstack/charts` (pinned per the gate),
`d3-scale` 4.0.2 for `scaleUtc`, `@tanstack/react-table` 9.3.1 for the table kind,
`culori` for the palette test only. This package never imports `react-aria-components`
directly; its UI primitives come from `@kansoku-ui/ui/components/*`.
