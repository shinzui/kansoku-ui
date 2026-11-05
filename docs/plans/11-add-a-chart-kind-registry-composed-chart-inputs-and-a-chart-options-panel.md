---
id: 11
slug: add-a-chart-kind-registry-composed-chart-inputs-and-a-chart-options-panel
title: "Add a chart kind registry, composed chart inputs, and a chart options panel"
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
      at: 2026-11-05T05:05:46Z
      mode: "implement"
      note: "Implemented EP-11"
---

# Add a chart kind registry, composed chart inputs, and a chart options panel

This ExecPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.
Record friction met while implementing in the friction-log bundle as it occurs (see FRICTION.md).


## Purpose / Big Picture

This repository's chart package draws a kansoku answer in one of seventeen forms. Adding an
eighteenth today means editing a list, a matrix, an `if`/`else` chain, and two label maps in
five files, and a chart can only ever be fed by one answer. Six plans are about to add ten
more chart forms, cohort comparison, and a set of overlays
(`docs/masterplans/2-expand-the-chart-library-with-cohort-analyses-and-richer-chart-forms.md`).
This plan prepares the ground so that each of them adds files instead of editing shared ones.

After this plan, three things are visible. A developer adds a chart form by writing one
definition object and one line that registers it, and `bun run test` fails if a form is
listed but not registered. A chart can be drawn from several answers at once: opening
`http://localhost:3000/dev/charts?scenario=composed-cohorts` in development shows two
fixtures drawn as two named lines on one chart, with a table and a CSV that carry a `cohort`
column. And an analyst using a metric tab finds a "Chart" section in the right sidebar with
three options that existed in the code but had no control: how many series to keep before
folding the rest into "(other)", data labels on bars, and points on lines; each is saved in
the tab and mirrored in the URL. One existing defect is fixed on the way: against a real
kansoku the experiment conversion chart labelled every variant "0.0% converted".


## Progress

- [x] M1 — Kind registry: `packages/charts/src/registry.ts` and `shape.ts` exist, all
  seventeen existing kinds are registered definitions, `MetricChart` dispatches through the
  registry, both result panels take labels from it, the kind picker is one shared component
  ordered by family, a kind can require the previous period, the experiment conversion
  measure is read as `conversion_rate`, and the TanStack Charts pin is current. Accepted when
  `bun run check`, `bun run test`, and `bun run test:e2e --project charts` pass with no
  screenshot change. Done 2026-11-05: `check` clean, 410 unit tests, all 148 Playwright tests;
  twenty-two of twenty-four screenshots unchanged, the two `events.grouped` heatmaps changed
  on purpose (see Surprises & Discoveries). The pin stays at 1.1.0: 1.2.0 was published
  2026-11-01 and is refused until 2026-11-08.
- [x] M2 — Composed inputs: reserved `@` group keys, `composeResults`, `reductionOf`,
  `isAdditiveAcrossGroups`, `reduceResult`, the `compose` tab-state slot with its resolver
  registry, `useMetricResults`, and gallery scenarios. Accepted when the scenario
  `composed-cohorts` draws two lines with a `cohort` column in its table, and a metric tab
  URL carrying an unregistered `compose` value loads, keeps the value, and draws the plain
  answer. Done 2026-11-05: the scenario's screenshot was read (two named lines and a legend),
  its table and CSV carry `cohort`, and `interactions.spec.ts` covers the unregistered value.
- [x] M3 — Chart options panel: the right sidebar of a metric tab has a "Chart" section
  whose "Display" options (series limit, data labels, points) change the chart and survive a
  reload through the URL. Accepted when `apps/web/e2e/explore/chart-options.spec.ts` passes.
  Done 2026-11-05: five tests pass, including that the options never reach kansoku.
- [x] M4 — Records: ADR-3 describes the registry, shapes, and composed inputs; a new ADR
  states that a chart may combine several aggregate answers and narrows ADR-7; `just
  docs-check` passes. Done 2026-11-05: ADR-8 written, ADR-3 and ADR-7 updated.


## Surprises & Discoveries

- 2026-11-05: `placeholderData: keepPreviousData` does nothing under `useQueries`: a changed key
  gets a new observer with no previous data, so the result went undefined while the next answer
  loaded, the panel's toolbar unmounted, and an open menu vanished ("open in new tab and duplicate"
  failed in full runs only). `useMetricResults` now retains the last answers itself, which is what
  one-part behaviour requires. A hook test covers it; EP-12's overlap card inherits it per part.
- 2026-11-05: `bun run test:e2e --project explore` failed before any change here, on the
  default date range. A grouped `column` chart with a gap in its top series threw "The x-axis
  interaction values must map to strictly monotone positions" and took the result panel with
  it. The range moves with today, so the suite passed on 2026-11-04 and failed on 2026-11-05.
  Cause: `scale: () => scaleBand()` is a factory, whose domain the library infers from the rows
  in first-seen order, and a `.domain()` set inside a factory is overwritten. A configured
  instance keeps its domain, so both `temporal.ts` and `categorical.ts` now pass one.
- 2026-11-05: the heatmap's comment already claimed an explicit domain, but it was a factory, so
  the domain never applied. The `events.grouped` heatmap baselines from MasterPlan 1 recorded
  the defect: Jul 16 sat at the far right, after Jul 28, and the `web` gap sat at the end. Both
  baselines were read and replaced; the new ones run Jul 1 to Jul 30 with the gap on Jul 16.
- 2026-11-05: the fake is not deterministic for saved records: `cohort.*`, `definition.*`, and
  their page fixtures took a random UUID and the current time on each run, which contradicts the
  MasterPlan's "existing fixtures must come back byte-identical". `Store`, `createFakeHandler`,
  and `startFake` now accept a pinned clock, `scripts/fixtures.ts` pins it, and ids count up from a reset (EP-12 replaced an injected id generator with that). Those six
  fixtures changed once; two consecutive runs are now byte-identical.
- 2026-11-05: the guide mismatch is filed as
  `mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-3` (kansoku commit aaf84df).


## Decision Log

- Decision: `partQueriesOf` tags a composition's parts with `partKey`, derived from `by`, and
  `useMetricResults` composes only tagged parts.
  Rationale: EP-12's overlap card runs several queries that are not a composition and reads them
  one by one, so the hook cannot compose every multi-part call. `by` already decides the key, so
  `registerComposition` keeps the shape the MasterPlan fixed.
  Date: 2026-11-05

- Decision: A scenario's table is drawn with `?scenario=<name>&kind=table`, and its figure caption
  prints the CSV header.
  Rationale: the plan asks one scenario to prove a line, a table, and a CSV. Reusing `?kind=` needs
  no second scenario for each picture a plan wants to check.
  Date: 2026-11-05

- Decision: `structuralKeys`, `groupKeysOf`, and `dimensionsOf` live in
  `packages/charts/src/group-keys.ts`, and `kinds.ts` re-exports them.
  Rationale: `kinds.ts` now imports the registry, which imports the definitions and transforms;
  those imported `kinds.ts` for these helpers. A leaf module removes the cycle, and every existing
  importer of `kinds.ts` keeps working.
  Date: 2026-11-05

- Decision: `MetricChart` compares options field by field (`useStableOptions`) instead of listing
  the fields that shape a definition, and a definition may carry a `description`.
  Rationale: the list in `metric-chart.tsx` would have been a shared edit for EP-13, EP-14, and
  EP-17 alike, which is what the registry exists to prevent.
  Date: 2026-11-05

- Decision: Kinds are declared against **result shapes**, not with one free predicate each.
  Rationale: The existing matrix (`UNGROUPED_SERIES`, `GROUPED_SERIES`, `GROUPED_VALUES`,
  `BY_ANALYSIS` in `packages/charts/src/kinds.ts`) is already a table from shape to ordered
  kinds, and its first entry is the default. Classifying the answer once and letting each
  kind state its position per shape keeps that table testable and lets a later plan change a
  shape's default (lifecycle, stickiness) by choosing a lower number.
  Date: 2026-11-04

- Decision: Several answers reach a chart as one `MetricResult` tagged with a reserved group
  key that starts with `@`.
  Rationale: Fixed by the MasterPlan. `MetricChart`'s contract (a result, a kind, options)
  is ADR-3's decision; a composed result keeps it, and every series kind, the table, and CSV
  work unchanged. No kansoku group key starts with `@`: its keys are builtin names,
  `prop:`, `user:`, `org:`, `cohort:<uuid>`, and the reserved words `measure`, `status`,
  `cohort`, `offset`, `index`, `step`, `variant`, `experiment`.
  Date: 2026-11-04

- Decision: The "Compare with previous period" and "Small multiples" switches stay in the
  result header; the new panel holds the options that are not quick toggles.
  Rationale: Existing Playwright suites and analysts' habits find those two in the header.
  The panel exists for options with values or lists, which the later plans add.
  Date: 2026-11-04

- Decision: The experiment conversion fix is part of M1 although no one asked for it.
  Rationale: Kansoku's code emits `conversion_rate`
  (`kansoku-core/src/Kansoku/Metrics/Query.hs` line 529 in `mori://shinzui/kansoku`); its guide
  says `rate`,
  and the fake and `packages/charts/src/transform/variants.ts` follow the guide. Every later
  plan's screenshots pass through this transform, and M1 already touches every definition.
  Date: 2026-11-04


## Outcomes & Retrospective

Complete on 2026-11-05. A new chart form is now one definition and one spread line: the seventeen
kinds draw through `KIND_DEFINITIONS`, and `registry.test.tsx` fails if `CHART_KINDS` and the
registry disagree. A chart can be fed by several answers through `compose`, `useMetricResults`,
and `composeResults`, proven by the `composed-cohorts` scenario before any screen builds on it. The
"Chart" section of the right sidebar holds series limit, data labels, and points. Final evidence:
`bun run check` clean, 453 unit tests (378 at the start), 157 Playwright tests including every
existing project unchanged, and `just docs-check` clean. The conversion chart now reads
`conversion_rate`, and the guide mismatch is filed as
`mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-3`.

Implementation surfaced three defects outside the plan, all fixed here: grouped column charts threw
on a gap (a live defect on the default date range since a date-dependent gap appeared), heatmaps
drew buckets out of order (recorded in MasterPlan 1's baselines), and the fake's saved-record
fixtures were not deterministic. The first two share a cause recorded in ADR-3, because any new band
axis over buckets would repeat it.

The pin stays at `@tanstack/charts` 1.1.0, since 1.2.0 is under the owner's seven-day gate until
2026-11-08. The next plan that installs a dependency after that date should not move it; the
MasterPlan gives that step to EP-11, so a later bump needs its own screenshot review.

Friction: FRIC-2 (a band scale factory overwrites a domain set inside it) is accepted; the factory
form behaves as designed and ADR-3 carries the rule.


## Context and Orientation

**The repository.** A bun workspace: `apps/web` (a TanStack Start application, React 19,
whose server is the only caller of the kansoku analytics service), `packages/api`
(`@kansoku-ui/api`: kansoku's wire types, the `MetricQuery` model, limits),
`packages/charts` (`@kansoku-ui/charts`: every chart), `packages/ui` (`@kansoku-ui/ui`:
shadcn components on React Aria), and `packages/testing` (`@kansoku-ui/testing`: a fake
kansoku server and JSON fixtures). Run everything from the repository root inside the Nix
dev shell (`nix develop`, or direnv). Kansoku itself is the project `mori://shinzui/kansoku`,
checked out beside this repository at `../kansoku`; its guides and source files are cited
below by project-relative path, because Mori has no artifact-level URI for them yet. The
commands: `bun run check` (typecheck, oxlint, oxfmt), `bun run
test` (vitest; never a bare `bun test`), `bun run test:e2e` (Playwright, which starts the
fake on port 8090 and the app on port 3000 itself), `bun run dev`.

**Terms.** A **metric result** is kansoku's answer, typed `MetricResult` in
`packages/api/src/wire/metric-result.ts`: `{metric: string, points: {bucket: string | null,
group: Record<string, string | null>, value: number}[]}`. `bucket` is a UTC time bucket
(`YYYY-MM-DD`, or `YYYY-MM-DD HH:00:00` for hours) or `null` for an answer over the whole
range. `group` holds the dimensions the query grouped by, plus **structural keys** a route
adds itself (`measure`, `status`, `cohort`, `offset`, `step`, `index`, `from`, `to`,
`variant`, `experiment`). A **chart kind** is one way to draw a result (`"line"`,
`"heatmap"`, `"funnel"`, …). A **metric query** is `MetricQuery` in
`packages/api/src/query/model.ts`, a union discriminated by `route` with a common part
(`from`, `to`, `timeGrain`, `groupBy`, `filters`). A **tab** is one analysis in the Explore
section; its **state** is a flat object that is the source of truth and is mirrored to the
URL's search parameters.

**The chart package today.** `packages/charts/src/kinds.ts` holds `CHART_KINDS` (seventeen
ids), `structuralKeys`, `groupKeysOf`, `dimensionsOf`, and `supportedKinds(result, query?)`,
which returns the kinds a result can draw in display order; the first is the default. It
decides with four constant lists and a `BY_ANALYSIS` map keyed by `result.metric`.
`packages/charts/src/metric-chart.tsx` is the single component screens use: it builds series
with `toSeries`, then picks a builder through a chain of `if (kind === …)` branches that call
functions in `packages/charts/src/definitions/temporal.ts` (line, area, column and their
stacked and normalized variants, small multiples), `categorical.ts` (heatmap, bar, donut),
and `analysis.ts` (funnel, retention matrix and curves, flow, experiment variants); `stat`
and `table` are HTML components (`stat-tile.tsx`, `result-table.tsx`). The same file
hard-codes which kinds force zero-filling (`STACKED`), which accept a time brush
(`TEMPORAL_KINDS`), that `flow` has no point selection, and the donut's "too many slices"
badge. `packages/charts/src/definitions/shared.ts` defines `DefinitionContext` (the series,
rows, options, grain, value kind, and the legend's hidden set) passed to builders.
`packages/charts/src/options.ts` defines `ChartOptions`.

**The screens that consume it.** `apps/web/src/features/explore/result-panel.tsx` (the
metric explorer's result area) holds a `KIND_LABELS` map, a `FACETABLE` set, the kind
toggle group (a radio group named "Chart kind"), the "Small multiples" and "Compare with
previous period" switches, and a second query for the previous period that it passes as
`options.comparison`. `apps/web/src/features/analyses/analysis-result.tsx` (funnels,
retention, paths, experiments) holds its own `LABELS` map and toggle group.
`apps/web/src/features/explore/search.ts` defines the metric tab's state: the query's flat
fields plus `chartState` (`kind`, `hidden`, `facet`, `compare`), and `queryOfState`, which
drops chart fields so they never reach a cache key or the server.
`apps/web/src/features/explore/query-panel.tsx` is the right-sidebar builder;
`use-metric-result.ts` validates a query with `validateBounds`, debounces it, and runs it
through `metricQuery(connectionId, query)` from `apps/web/src/lib/queries.ts`;
`point-sheet.tsx` shows a clicked point and re-finds it in the tab's answer by series key
and bucket (`point-ref.ts`). `apps/web/src/routes/dev/charts.tsx` is a development-only
gallery that draws every supported kind over every fixture in `packages/testing/fixtures/`;
`apps/web/e2e/charts/gallery.spec.ts` screenshots twelve of them in light and dark.

**Decisions that bind this plan.**
[ADR-3](../adr/0003-metricchart-is-the-single-chart-boundary.md): only `@kansoku-ui/charts`
imports `@tanstack/charts`; screens pass a result, a kind, and options; absent data stays
absent; colour follows the series; no dual quantitative axes.
[ADR-2](../adr/0002-the-shell-owns-layout-sheets-and-the-tab-workspace.md): tab state is the
source of truth and the URL mirrors it.
[ADR-1](../adr/0001-the-start-server-is-the-only-kansoku-caller.md): the browser reaches
kansoku only through server functions, so several answers are several calls.
[ADR-5](../adr/0005-a-fake-kansoku-is-the-default-backend-and-a-real-one-gates-releases.md):
the fake is the test backend and visual work is checked by looking at it.
[ADR-7](../adr/0007-what-the-ui-deliberately-does-not-do.md): exclusions change only by a
new record. From kansoku: `mori://shinzui/kansoku/okf/adrs/concepts/ADR-9` (each answer is
bounded to 366 days and 10,000 points) and `mori://shinzui/kansoku/okf/adrs/concepts/ADR-11`
(missing is distinct from empty).

**The library.** `@tanstack/charts` is pinned at 1.1.0 in `packages/charts/package.json`.
The owner's `~/.bunfig.toml` refuses npm releases younger than seven days. The local source
corpus (`mori://TanStack/charts`, checked out at `/Users/shinzui/Keikaku/hub/tanstack/tanstack-charts-project/charts`) follows
1.2.0, so check option names against the installed declarations in
`packages/charts/node_modules/@tanstack/charts/dist/`. When `bun.lock` changes, regenerate
the Nix lock with `bun2nix --lock-file bun.lock --output-file bun-deps.nix`
(`docs/user/deployment.md`).


## Plan of Work

### Milestone 1 — the kind registry

The goal is that the seventeen kinds draw exactly as before, but through one table.

Create `packages/charts/src/shape.ts` with `ResultShape` and `shapeOf(result, query?)`.
Decide in this order, which reproduces today's behaviour. First the behavioural analyses, by
`result.metric` and, when the metric cannot say (a saved custom metric is named after
itself), by `query.route`: `funnel`, `experiment_funnel`, and route `experiments/funnel` are
`"funnel"`; `retention` is `"retention"`; `paths` is `"paths"`; `experiment_exposures`,
`experiment_conversion`, `experiment_diagnostics`, and routes `experiments` and
`experiments/conversion` are `"variants"`. Then `"empty"` when there are no points. Then
`"composed-metrics"` when any point's group has the key `@metric` (M2 introduces it). Then
`"lifecycle"` (metric or route `lifecycle`) and `"measures"` (metric or route
`stickiness`). Then by form: bucketed with group keys is `"grouped-series"`, bucketed
without is `"series"`, unbucketed with group keys is `"values"`, and one unbucketed value is
`"single"`.

Create `packages/charts/src/registry.ts`:

```typescript
export type ChartFamily =
  | "trend" | "compare" | "share" | "pattern" | "change" | "behaviour" | "values"

export interface KindContext {
  result: MetricResult
  query?: MetricQuery
  /** The previous period's answer, when the screen has loaded one. */
  comparison?: MetricResult
  /** Whether the screen can load a previous period at all. */
  canCompare: boolean
}

export interface ChartKindDefinition {
  id: ChartKind
  label: string
  family: ChartFamily
  /** Position among a shape's kinds; the lowest is that shape's default. Absent: not offered. */
  order: Partial<Record<ResultShape, number>>
  when?: (context: KindContext) => boolean
  requires?: (context: KindContext) => { comparison?: boolean }
  /** A chart kind returns a TanStack Charts definition; an HTML kind names a component. */
  draw?: (context: DrawContext) => unknown
  component?: ComponentType<KindComponentProps>
  height?: (result: MetricResult, minimum: number) => number
  fillMissing?: "zero"
  /** A draggable range on x: over a time scale, or over a band scale of buckets. */
  brush?: "time" | "band"
  facet?: boolean
  select?: boolean
  notice?: (context: DrawContext) => string | null
}
```

`DrawContext` is today's `DefinitionContext` from `definitions/shared.ts` extended with
`result`, `query`, `comparison`, `width`, and `height`, so existing builders keep their
parameters. Export `KIND_DEFINITIONS` (an array literal spreading one exported array per
file under `definitions/`), `chartKind(id)`, `kindLabel(id)`, `kindFamily(id)`,
`FAMILY_ORDER`, and `kindRequirements(id, context)`.

Register the existing kinds beside their builders: `temporalKinds` in `temporal.ts`,
`categoricalKinds` in `categorical.ts`, `analysisKinds` in `analysis.ts`, and a new
`definitions/values.ts` for `stat` and `table`. Use these orders, in multiples of ten so
later plans can insert, with `stat` at 900 and `table` at 1000 wherever they appear:
`"series"` — line 10, area 20, column 50, stat, table; `"grouped-series"`, `"measures"`, and
`"lifecycle"` — line 10, area 20, area-stacked 30, area-normalized 40, column 50,
column-stacked 60, column-normalized 70, heatmap 80, table; `"values"` — bar 10, donut 20,
table; `"single"` — stat, table; `"funnel"` — funnel 10, table; `"retention"` —
retention-matrix 10, retention-curves 20, table; `"paths"` — flow 10, table; `"variants"` —
variants 10, table; `"empty"` and `"composed-metrics"` — table only. Labels are today's
strings exactly, because tests select by them: Line, Area, Stacked area, 100% area, Column,
Stacked column, 100% column, Bar, Donut, Heatmap, Stat, Table, Funnel, Matrix, Curves, Flow,
Variants. Families: the seven temporal kinds are `trend`; bar and variants `compare`; donut
`share`; heatmap `pattern`; funnel, both retention kinds, and flow `behaviour`; stat and
table `values`. Carry the hard-coded behaviours into flags: the four stacked kinds get
`fillMissing: "zero"`, the seven temporal kinds `facet: true` and a brush (`"band"` for the
three column kinds, which `metric-chart.tsx` detects today by the id starting with
`column`, and `"time"` for the rest), flow `select: false`, retention-matrix its `height`, donut its `notice`.

Rewrite `supportedKinds(result, query?, extra?)` in `kinds.ts` to compute the shape, keep
the definitions that have an `order` for it and pass `when`, drop those whose `requires`
asks for a comparison when `extra?.canCompare` is not true, and sort by order. Keep
`CHART_KINDS`, `structuralKeys`, `groupKeysOf`, and `dimensionsOf` where they are. In
`metric-chart.tsx`, replace the branch chain and the `STACKED` and `TEMPORAL_KINDS` checks
with lookups on `chartKind(kind)`. When `kindRequirements` asks for a comparison and
`options.comparison` is absent, render a placeholder with `data-testid="chart-waiting"` and
the text "Loading the previous period…". Add a test, `registry.test.ts`, asserting that
`CHART_KINDS` and the registered ids are the same set, that every definition has a `draw`
or a `component`, and that `table` is offered for every shape. The existing matrix in
`kinds.test.ts` must pass unchanged.

In `apps/web`, create `apps/web/src/features/explore/kind-picker.tsx`, exporting
`KindPicker({kinds, value, onChange})`: the same `ToggleGroup` with `aria-label="Chart
kind"`, one item per kind labelled by `kindLabel`, sorted by `FAMILY_ORDER` and then by the
order `supportedKinds` returned, with `data-family` on each item. Use it in
`result-panel.tsx` and `analysis-result.tsx` and delete `KIND_LABELS`, `LABELS`, and
`FACETABLE` (use `chartKind(kind).facet`). In `result-panel.tsx`, call `supportedKinds(result,
query, {canCompare: true})` and enable the previous-period query when `state.compare` is
true or the current kind requires a comparison.

Fix the experiment conversion measure: in `packages/testing/src/fake/metrics/experiments.ts`
emit `conversion_rate` instead of `rate`, in `packages/charts/src/transform/variants.ts` read
`conversion_rate`, search `apps/web/src` and `packages` for other readers of
`measure === "rate"`, regenerate the fixtures (`bun run --filter @kansoku-ui/testing
fixtures`; only `experiments-conversion.json` may change), and update the tests that name
the measure. File the guide mismatch (`docs/guides/query-metrics.md` line 383 in
`mori://shinzui/kansoku`) as a request in that project's improvement-requests bundle
(`mori://shinzui/kansoku/okf/improvement-requests`, at `../kansoku/docs/improvement-requests`),
following that bundle's
profile and committing it in that repository; if you may not write there, record the text
here under Surprises & Discoveries and tell the owner.

Check the pin: run `npm view @tanstack/charts time --json`, and if a 1.x release newer than
1.1.0 is at least seven days old, set it in `packages/charts/package.json`, run `bun
install`, and regenerate `bun-deps.nix`. A screenshot that changes after the bump is
examined, not blindly updated; record what changed.

### Milestone 2 — composed inputs

The goal is that several answers can be drawn as one chart, and that there is one rule for
collapsing a series to a number.

Create `packages/charts/src/compose.ts`: constants `COHORT_PART_KEY = "@cohort"` and
`METRIC_PART_KEY = "@metric"`; `isStructuralKey(key)` (in `structuralKeys`, or starting with
`@`); `keyLabel(key)` (the key without `@`); `composeResults(parts, key)` where a part is
`{id, label, result}` and the output's points are each part's points with `{[key]: label}`
placed first in `group`, and `metric` is the parts' common metric or `"composed"`;
`partKeyOf(result)` (the `@` key present, if any); and `splitParts(result, key)` (the
inverse, labels in first-seen order). Make `dimensionsOf` use `isStructuralKey`, make the
table (`result-table.tsx`) and `toCsv` print `keyLabel(key)` as the column header, and add
`partMeta?: Record<string, {valueKind?: ValueKind; reduction?: Reduction; axisLabel?:
string}>` and `reduction?: Reduction` to `ChartOptions`.

Create `packages/api/src/query/reduction.ts`, exported from the package index:

```typescript
export type Reduction = "sum" | "average" | "last"
/** How a bucketed answer collapses to one number per group over the range. */
export function reductionOf(query: MetricQuery): Reduction
/** True only where each event or session falls in exactly one group value. */
export function isAdditiveAcrossGroups(query: MetricQuery): boolean
```

`"sum"` and additive: `events`, `page-views`, `revenue`, `sessions` with measure `count` (the
default), `acquisition` with measure `sessions` (the default), and `custom` with an ad-hoc
`aggregation` of `count` or `sum`. `"last"`: `users` with `window` `rolling7` or `rolling30`.
`"average"` and not additive: everything else, including `users` (calendar),
`organizations`, `feature-adoption`, `stickiness`, `lifecycle`, the other `sessions` and
`acquisition` measures, `custom` with `unique_count`, `average`, or `ratio`, and a saved
custom metric (`metric` set), whose aggregation the query does not carry. Create
`packages/charts/src/transform/reduce.ts` with `reduceResult(result, reduction)` (one
unbucketed point per distinct group, absent buckets ignored rather than counted as zero for
`"average"`) and `reductionLabel(reduction, grain)` ("total", "daily average" or the
grain's equivalent, "latest"). Give `MetricChart` an optional `query` prop; `DrawContext`
exposes `reduction` (`options.reduction`, else `reductionOf(query)`, else `"sum"`) and
`additive` (`isAdditiveAcrossGroups(query)`, else true). Replace `sumByGroup` in
`apps/web/src/features/overview/queries.ts` with `reduceResult(result, "sum")`.

In `apps/web/src/features/explore/`, create `composition.ts`: the zod schema and type for
the tab-state slot `compose`, a discriminated union on `by` — `{by: "cohorts", ids: string[]
(one to six UUIDs), everyone?: boolean}` and `{by: "metrics", metrics: MetricVariant[] (one
or two)}` where a `MetricVariant` is a route name plus that route's own options (`measure`,
`window`, `aggregate`, `attribution`, `includeBots`, and the custom fields) with none of the
common fields; `MAX_PARTS = 8`; `registerComposition(by, {label, resolve, Control,
useLabels?})`, where `resolve({compose, query, labels})` returns `PartQuery[]`, each `{id,
label, query, valueKind, reduction}`, `Control({state, query, onChange})` is the editor shown
in the query panel, and `useLabels(compose)` is an optional hook returning display names by
id (a cohort's name for its UUID); `useCompositionLabels(compose)`, which calls every
registered `useLabels` in registration order so the hook order never changes; and
`partQueriesOf(state, query, labels)`, which returns the single base part (`id: "base"`)
when `compose` is absent or its resolver is not registered. Compositions are registered at
module scope in a feature's `register.ts`, imported from `apps/web/src/features/index.ts`,
as tab kinds are. Add `compose` to `chartState` in
`search.ts`. Create `use-metric-results.ts` with `useMetricResults(parts)`: validate each
part with `validateBounds`, debounce as `useMetricResult` does, run the parts with
`useQueries` over `metricQuery`, and return each part's result, error, and problems, an
`isFetching` flag, a `refetch`, and `composed` (from `composeResults`) once every part has an
answer. In `metric-tab.tsx` use it in place of `useMetricResult`; with one part it must
behave exactly as before. In `query-panel.tsx` render a "Compare" section listing the
registered compositions (hidden while none is registered) and the active one's `Control`. In
`result-panel.tsx`, disable "Compare with previous period" while a composition is active,
pass `canCompare: false` to `supportedKinds` in that case (so kinds that need the previous
period are not offered over a composed answer), and show a part's error with its label. In `point-sheet.tsx`, find the point in the composed
result and skip structural keys (through `isStructuralKey`) in `filtersForPoint`.

Add gallery scenarios. Create `apps/web/src/routes/dev/-scenarios/index.ts` (the leading
hyphen keeps TanStack Router from treating the directory as routes) exporting `SCENARIOS`,
an array spreading one array per family file, each entry `{name, build(fixtures) =>
{result, kind, options?, grain?, query?}}`. In `charts.tsx`, draw scenarios after the fixture
matrix inside `<figure data-testid="scenario:<name>">`, and let `?scenario=<name>` show one
alone. Add the raw fixture `{name: "events.grouped.previous", path:
"/metrics/events?from=2026-06-01&to=2026-07-01&groupBy=source"}` to `SUCCESS_REQUESTS` in
`packages/testing/src/scripts/requests.ts` and generate it: it is the previous period of the
existing `events.grouped` fixture, for scenarios of kinds that require a comparison. Add
`foundation.ts` with `composed-cohorts`: `composeResults` over the `users` and
`users.rolling7` fixtures labelled "Power users" and "Everyone" under `COHORT_PART_KEY`,
drawn as `line`. Add `shootScenario(name)` to a new `apps/web/e2e/charts/fixtures.ts` (go to
the scenario in a 1000×600 viewport, wait for `html[data-hydrated]` and fonts, screenshot
the figure in light and dark, as `gallery.spec.ts` does) and a spec
`apps/web/e2e/charts/foundation.spec.ts` that shoots `composed-cohorts` and asserts its
table has a `cohort` column header.

### Milestone 3 — the chart options panel

Create `apps/web/src/features/explore/chart-options/index.ts` exporting
`ChartOptionSection` (`{id, title, applies({kind, result, state, query}), Component({kind,
result, state, query, onChange})}`) and `CHART_OPTION_SECTIONS`, and
`chart-options/panel.tsx` exporting `ChartOptionsPanel`, which renders the applicable
sections under a "Chart" heading with `data-testid="chart-options"`. Render it in
`metric-tab.tsx` inside `RightSidebarContent`, below `QueryPanel`. Add the first section,
`chart-options/display.tsx`: a number field "Series limit" (2 to 50, empty for the default
of 12; state key `top`), a switch "Data labels" (`labels`), and a switch "Points on lines"
(`points`), each shown only where it has an effect (the limit for grouped answers, labels
for column and bar, points for line). Add `top`, `labels`, and `points` to `chartState` and
pass them as `topN`, `dataLabels`, and `points` in `result-panel.tsx`'s options. Write
`apps/web/e2e/explore/chart-options.spec.ts`: on a grouped events query, set the limit to 2
and see two named series and "(other)" in the legend; reload and see the same; turn on data
labels on a column chart and see value text in the chart.

### Milestone 4 — records

Update `docs/adr/0003-metricchart-is-the-single-chart-boundary.md`: a kind is a registered
definition declared against result shapes; a chart fed by several answers receives one
result composed with a reserved `@` key; reductions come from `reductionOf`. Advance its
`timestamp` and add a line to the bundle's log with `okf log add`. Allocate the next id with
`okf id next docs/adr --profile docs/adr/profile.dhall ADR` and write the record "A chart
may combine several aggregate answers": context (ADR-7 excluded two-metric scatters because
one answer has one value), decision (parts are independent bounded answers, at most eight,
joined in the browser on group values or buckets; each axis or series says which answer and
which reduction it shows; nothing is computed that no answer supports), and consequences
(histograms, box plots, and significance stay excluded). Edit ADR-7's "chart kinds the
aggregate API cannot feed" bullet to point at the new record.


## Concrete Steps

Work from the repository root, `/Users/shinzui/Keikaku/bokuno/kansoku-project/kansoku-ui`,
inside the dev shell.

```bash
bun install
bun run check
bun run test
bun run test:e2e --project charts
```

Before any change, all four pass (when MasterPlan 1 closed, `bun run test` reported 378
tests; the charts project has one gallery test, two tooltip tests, and twenty-four
screenshots). Note the counts you see first, so a later drop is noticed. After M1 the same
commands pass, with one more test file:

```text
 ✓ packages/charts/src/registry.test.ts
 ✓ packages/charts/src/kinds.test.ts
```

Regenerating fixtures after the conversion fix must touch one file:

```bash
bun run --filter @kansoku-ui/testing fixtures
git status --short packages/testing/fixtures
```

```text
 M packages/testing/fixtures/experiments-conversion.json
```

For M2, start the app and look at the scenario:

```bash
bun run dev
```

Open `http://localhost:3000/dev/charts?scenario=composed-cohorts`: one chart, two lines, a
legend naming "Power users" and "Everyone". Then:

```bash
bun run test:e2e --project charts
bun run test:e2e --project explore
```

The first run of a new screenshot test writes its baseline and fails; read the image under
`apps/web/e2e/charts/foundation.spec.ts-snapshots/` before accepting it, then run again.

For M4:

```bash
okf id next docs/adr --profile docs/adr/profile.dhall ADR
just docs-check
```

Commit at each milestone with Conventional Commits and both trailers:

```text
refactor(charts): draw every kind through a registry

MasterPlan: docs/masterplans/2-expand-the-chart-library-with-cohort-analyses-and-richer-chart-forms.md
ExecPlan: docs/plans/11-add-a-chart-kind-registry-composed-chart-inputs-and-a-chart-options-panel.md
```


## Validation and Acceptance

M1 is accepted when `bun run check` and `bun run test` pass, `kinds.test.ts`'s matrix is
unchanged and green, and `bun run test:e2e --project charts` passes without updating any
snapshot except, if the pin moved, ones whose change you have looked at and recorded. In the
running app, a metric tab and a retention tab offer the same kinds under the same labels as
before, in the same order within each family. A unit test covers the comparison
requirement: a test-only kind that requires a comparison is not offered without
`canCompare`, and `MetricChart` renders `chart-waiting` for it until `options.comparison`
is present.

M2 is accepted when the unit tests for `composeResults`, `splitParts`, `reductionOf` (one
case per route and option that changes the answer), `reduceResult`, and `useMetricResults`
pass; when the `composed-cohorts` scenario draws two lines and its table and CSV have a
`cohort` column; and when a metric tab opened at a URL containing
`compose={"by":"cohorts","ids":["00000000-0000-4000-8000-000000000001"]}` draws the plain
answer and still has that value in its URL after a change to the date range. The whole
`explore`, `analyses`, `overview`, and `saved` Playwright projects still pass, which shows
that one-part behaviour is unchanged.

M3 is accepted when `apps/web/e2e/explore/chart-options.spec.ts` passes and the three
options appear only where they apply. M4 is accepted when `just docs-check` passes.

The representative producer and consumer checks the MasterPlan schedules here are M1's
unchanged screenshots (the registry draws what the chain drew) and M2's scenario (a composed
result is an ordinary result to every series kind). Both must hold before any feature plan
builds on them.


## Idempotence and Recovery

Every step is additive or a refactor behind tests, and can be repeated. Migrate kinds to the
registry one family file at a time, keeping the old branch chain until its last kind has
moved; the suites pass at each step. `bun run --filter @kansoku-ui/testing fixtures` is
deterministic and safe to rerun. If the pin bump changes rendering in ways you cannot
explain, revert `packages/charts/package.json`, `bun.lock`, and `bun-deps.nix` together and
record the finding; the pin is not required for this plan's acceptance. Never run
`playwright test --update-snapshots` across a whole project: update one named file after
reading it.


## Interfaces and Dependencies

This plan has no prerequisite plan. It provides, for the six plans listed in
`docs/masterplans/2-expand-the-chart-library-with-cohort-analyses-and-richer-chart-forms.md`:

- From `@kansoku-ui/charts`: `ChartKindDefinition`, `KindContext`, `DrawContext`,
  `ResultShape`, `shapeOf`, `KIND_DEFINITIONS`, `chartKind`, `kindLabel`, `kindFamily`,
  `kindRequirements`, `supportedKinds(result, query?, {canCompare?})`, `composeResults`,
  `splitParts`, `partKeyOf`, `isStructuralKey`, `keyLabel`, `COHORT_PART_KEY`,
  `METRIC_PART_KEY`, `reduceResult`, `reductionLabel`, and `MetricChart`'s `query` prop.
- From `@kansoku-ui/api`: `Reduction`, `reductionOf`, `isAdditiveAcrossGroups`.
- In `apps/web/src/features/explore/`: `KindPicker`, `registerComposition`,
  `useCompositionLabels`, `partQueriesOf`, `PartQuery`, `MAX_PARTS`, `useMetricResults`,
  `ChartOptionSection`, `CHART_OPTION_SECTIONS`, and the tab-state keys `compose`, `top`,
  `labels`, `points`.
- For visual review: `SCENARIOS` under `apps/web/src/routes/dev/-scenarios/`,
  `shootScenario` in `apps/web/e2e/charts/fixtures.ts`, and the fixture
  `events.grouped.previous` (the period before `events.grouped`).

A later plan adds a kind by appending its id to `CHART_KINDS`, exporting an array of
definitions from a new file under `packages/charts/src/definitions/`, and spreading it in
`registry.ts`. It never edits `metric-chart.tsx`'s dispatch, the result panels' labels, or
`gallery.spec.ts`.
