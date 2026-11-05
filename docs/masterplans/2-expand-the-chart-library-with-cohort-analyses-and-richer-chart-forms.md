---
id: 2
slug: expand-the-chart-library-with-cohort-analyses-and-richer-chart-forms
title: "Expand the chart library with cohort analyses and richer chart forms"
kind: master-plan
created_at: 2026-11-05T03:19:50Z
intention: intention_01m6n0hr0rex1bbp51e8jh1wcx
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
      note: "Coordinated implementation of the child plans"
---

# Expand the chart library with cohort analyses and richer chart forms

This MasterPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.


## Vision & Scope

This repository is the web UI for **kansoku**, a self-hosted analytics service in the sibling
repository `mori://shinzui/kansoku` (checked out at `../kansoku`; its guides and source files
are cited in these plans by project-relative path, because Mori has no artifact-level URI
for them yet). The UI was built by
`docs/masterplans/1-build-the-kansoku-analytics-ui.md` and is complete: a TanStack Start
application (`apps/web`) whose server is the only caller of kansoku, a chart package
(`packages/charts`, published in the workspace as `@kansoku-ui/charts`) built on TanStack
Charts, a typed API package (`packages/api`), and a fake kansoku server with fixtures
(`packages/testing`). Every kansoku metric route answers with the same shape, a
`MetricResult`: `{metric, points: [{bucket, group, value}]}`, where `bucket` is a time bucket
or `null`, `group` maps grouping keys to values, and `value` is one number. The chart package
turns such a result into one of seventeen **chart kinds** (line, area, stacked and normalized
variants, column, bar, donut, heatmap, stat, table, funnel, retention matrix, retention
curves, flow, variants) through a single component, `MetricChart`.

Today a chart draws exactly one answer, saved cohorts appear in charts only as an `in`/`out`
grouping or a filter the analyst types by hand, a cohort's own page shows a member count and
a list of IDs, and several answers are drawn in forms that hide what they say: stickiness
puts two counts and a ratio on one axis so the ratio is a flat line at zero, and lifecycle
stacks dormant users on top of active ones. This initiative widens what the UI can draw.

When this MasterPlan is complete, an analyst can:

- **Compare saved cohorts on any explorer metric.** A "Compare" control in the explorer picks
  up to six saved cohorts (and optionally everyone); each becomes a named series on the same
  chart, in every chart kind that draws series.
- **Read a cohort's profile on its page.** `/cohorts/$id` shows the cohort's active members
  over time, its composition by a chosen dimension, and how much it overlaps other cohorts.
- **Read retention in more depth.** The retention matrix shows each cohort's size and a
  weighted "all cohorts" row, the curves compare segments, and a new trend view shows day-N
  retention across cohort days.
- **See several measures together.** Paired panels on a shared time axis draw measures with
  different units (stickiness counts above its ratio; sessions above bounce rate), and a
  scatter compares two metrics across the values of one dimension.
- **See patterns in time.** A calendar heatmap, a weekday-by-hour punchcard, a rank-over-time
  (bump) chart, and a period-versus-period slope chart.
- **See shares and change.** A treemap over one or two grouping dimensions, lifecycle drawn
  with dormant users below the axis, and a waterfall of what made a number change.
- **Annotate and smooth a time series.** A moving average, a cumulative total, reference
  lines and bands, and dated notes, all stored in the tab and its URL.

Three foundations make these possible and are part of the scope: a **chart kind registry** so
a new kind is one definition instead of edits to five files, **composed inputs** so one
chart can be fed by several kansoku answers, and a **chart options panel** in the right
sidebar for options too detailed for a toolbar switch.

Explicitly excluded: any change to kansoku's endpoints (gaps become requests to
`mori://shinzui/kansoku`, as ADR-7 requires); chart forms that need raw observations or
quantiles kansoku does not return (histograms, box plots, violins, arbitrary percentiles —
kansoku's only quantiles are a funnel's p50 and p90); dual quantitative y-axes (ADR-3
rejects them; paired panels are the replacement); regression or forecast lines and any
significance statistic (ADR-7 keeps invented statistics out); persisted dashboards and
shared annotations (kansoku has no store for either; annotations live in the tab and its
URL); N-way cohort overlap in one request and cohort size as of each bucket (kansoku
evaluates membership once per request, anchored on the range's end); and geographic maps.


## Decomposition Strategy

The work splits into one foundation plan and six feature plans, grouped by the question an
analyst asks rather than by file. Every feature plan adds chart kinds or options to the same
package and the same explorer, so without a foundation they would all edit the same
`if`/`else` chain in `packages/charts/src/metric-chart.tsx`, the same matrix in
`packages/charts/src/kinds.ts`, two duplicated label maps, and one URL schema. The foundation
(EP-11) turns those shared edit points into registries and fixes the three shared contracts —
how a kind is declared, how several answers reach one chart, and where a chart option lives
in the UI and the URL — so the six feature plans can then proceed in parallel and each adds
files rather than editing shared ones.

**Phase 1 — foundation (EP-11).** The kind registry and result shapes, composed inputs (the
reserved group keys, the fan-out hook, the reduction rules), the chart options panel, the
gallery scenarios the feature plans use for visual review, and the ADR updates.

**Phase 2 — features (EP-12 to EP-17), parallel.** Cohorts (EP-12) covers both cohort
comparison in the explorer and the cohort page's profile charts, because both depend on the
same change to the fake server (a cohort filter must yield a coherent subset) and the same
query recipes. Retention (EP-13) deepens three views of one answer and touches only the
retention transform, its definitions, and the retention tab. The four chart families the
owner selected are one plan each: multi-measure charts (EP-14), time-pattern charts (EP-15),
part-to-whole and change charts (EP-16), and analytical overlays (EP-17).

**Release gate.** After all seven plans, one session against a real kansoku confirms what
the fake cannot, and someone looks at every new chart in both themes (ADR-5).

Alternatives considered and rejected. *One plan per chart kind* (about a dozen plans whose
boundaries are drawing code, not analyst outcomes, each too small to verify alone). *No
foundation plan, each family editing the shared files* (six plans in parallel would conflict
in `metric-chart.tsx`, `kinds.ts`, `result-panel.tsx`, `analysis-result.tsx`, and
`search.ts`, and two plans would each invent a way to feed a chart several answers).
*Separate plans for cohort comparison and the cohort page* (both need the fake's cohort
semantics and the same recipes; splitting them would create a milestone dependency between
two small plans). *Extending `MetricChart` with a second `results` prop* (rejected for a
composed `MetricResult` with a reserved group key, so every existing kind, the table, and
CSV export work on composed answers unchanged). *Dual y-axes for stickiness and for two
metrics* (TanStack Charts supports them, but ADR-3 and the library's own guidance reject
them: two scales on one plot make unrelated movement look related).

**ADR context.** Local records, by path:

- [ADR-1](../adr/0001-the-start-server-is-the-only-kansoku-caller.md): the Start server is
  the only kansoku caller. A composed chart is therefore several server-function calls from
  the browser, each its own cached query; there is no client-side kansoku access to batch.
- [ADR-2](../adr/0002-the-shell-owns-layout-sheets-and-the-tab-workspace.md): a tab's state
  is the source of truth and the URL mirrors it. Every new option and composition is tab
  state with a URL key; nothing is stored anywhere else.
- [ADR-3](../adr/0003-metricchart-is-the-single-chart-boundary.md): `MetricChart` is the
  single chart boundary; absent data stays absent; no dual quantitative axes; a table is one
  click away. This initiative keeps all of it and extends the "new chart form is a new
  `ChartKind` and transform" consequence into a registry. EP-11 updates this record.
- [ADR-5](../adr/0005-a-fake-kansoku-is-the-default-backend-and-a-real-one-gates-releases.md):
  the fake is the default backend, a real kansoku gates releases, and visual work is not
  accepted by DOM assertions alone. Every feature plan's acceptance includes screenshots and
  the release gate includes a real session.
- [ADR-7](../adr/0007-what-the-ui-deliberately-does-not-do.md): chart kinds the aggregate API
  cannot feed are excluded, and reversing an exclusion is a new decision. MasterPlan 1
  counted "scatter plots of two metrics" among them because one answer has one value. With
  composed inputs a scatter is fed by two aggregate answers joined on a group value, so the
  owner chose on 2026-11-04 to include it; EP-11 records that as a new ADR that narrows
  ADR-7. Histograms, box plots, and significance stay excluded.

Cross-repository records, by canonical Mori handle (the bundle is `adrs` in kansoku's
`mori.dhall`; the registry's concept lookup was unavailable on 2026-11-04, so the handles
follow the form this repository's ADRs already use and the ids were read from
that project's `docs/adr/`):

- `mori://shinzui/kansoku/okf/adrs/concepts/ADR-9` — bounded complete aggregate responses:
  at most 366 days and 10,000 points per answer, complete or an error. Each part of a
  composed chart is its own bounded answer; the fan-out is capped at eight parts.
- `mori://shinzui/kansoku/okf/adrs/concepts/ADR-11` — missing is distinct from empty and
  immature retention offsets are omitted. Every new transform keeps absent data absent.
- `mori://shinzui/kansoku/okf/adrs/concepts/ADR-14` — closed-day exact activity: rolling
  windows, the stickiness measures (`daily_active`, `rolling30_active`, `ratio`), the
  lifecycle statuses (`new`, `returning`, `resurrecting`, `dormant`), retention modes, and
  the reserved group keys `measure`, `status`, `cohort`, `offset`.
- `mori://shinzui/kansoku/okf/adrs/concepts/ADR-19` — saved query-time cohorts: membership
  is computed at query time over `[to − withinDays, to)`, anchored on the request's `to`;
  a cohort is a filter (`cohort eq|neq <uuid>`) or a grouping (`cohort:<uuid>`, values `in`
  and `out`). A cohort series therefore shows who is a member as of the range's end in
  every bucket, which every cohort chart must say.
- `mori://shinzui/kansoku/okf/adrs/concepts/ADR-21` — organisation aggregation: person
  cohorts keep the user as subject.


## Exec-Plan Registry

| # | Title | Path | Hard Deps | Soft Deps | Status |
|---|-------|------|-----------|-----------|--------|
| 11 | Add a chart kind registry, composed chart inputs, and a chart options panel | docs/plans/11-add-a-chart-kind-registry-composed-chart-inputs-and-a-chart-options-panel.md | None | None | Complete |
| 12 | Compare saved cohorts in the explorer and add cohort profile charts | docs/plans/12-compare-saved-cohorts-in-the-explorer-and-add-cohort-profile-charts.md | EP-11 | None | Complete |
| 13 | Deepen the retention views with cohort sizes, segment curves, and a day-N trend | docs/plans/13-deepen-the-retention-views-with-cohort-sizes-segment-curves-and-a-day-n-trend.md | EP-11 M1 | None | Complete |
| 14 | Add multi-measure charts: paired panels and a two-metric scatter | docs/plans/14-add-multi-measure-charts-paired-panels-and-a-two-metric-scatter.md | EP-11 | None | Complete |
| 15 | Add time-pattern charts: calendar, punchcard, bump, and slope | docs/plans/15-add-time-pattern-charts-calendar-punchcard-bump-and-slope.md | EP-11 | None | Complete |
| 16 | Add part-to-whole and change charts: treemap, diverging lifecycle, and waterfall | docs/plans/16-add-part-to-whole-and-change-charts-treemap-diverging-lifecycle-and-waterfall.md | EP-11 | None | Complete |
| 17 | Add analytical overlays: moving average, cumulative total, bands, and annotations | docs/plans/17-add-analytical-overlays-moving-average-cumulative-total-bands-and-annotations.md | EP-11 | EP-14 | Complete |

Status values: Not Started, In Progress, Complete, Cancelled.
Hard Deps and Soft Deps reference other rows by their # prefix (e.g., EP-11, EP-13). The
numbers continue this repository's plan numbering; EP-1 to EP-10 belong to MasterPlan 1.
A whole-child hard dependency requires that child to be Complete. **EP-11 M1** is EP-11's
first milestone, the kind registry: `packages/charts/src/registry.ts` and
`packages/charts/src/shape.ts` exist, all seventeen existing kinds are registered,
`supportedKinds` and `kindLabel` read the registry, and `bun run test` and
`bun run test:e2e --project charts` pass with no screenshot change. EP-13 adds one kind and
changes two retention definitions, so it needs only that.


## Dependency Graph

EP-11 comes first and alone. It creates the registry every feature plan registers kinds in,
the composed-input contract EP-12 and EP-14 build on, the reduction rules EP-14, EP-15, and
EP-16 use to collapse a bucketed answer to one number per group, the comparison requirement
EP-15's slope and EP-16's waterfall declare, the chart options panel EP-17 fills, and the
gallery scenarios every feature plan adds to. Starting a feature plan before these exist
would mean editing the code EP-11 replaces.

EP-13 may start as soon as EP-11 M1 is accepted, because it uses only the registry. EP-12,
EP-14, EP-15, EP-16, and EP-17 require EP-11 complete. Once it is, all six feature plans are
independent: they add files under `packages/charts/src/definitions/` and
`packages/charts/src/transform/`, one spread line each in `registry.ts`, ids appended to
`CHART_KINDS`, and at most one section file in the chart options panel. EP-17 has a soft
dependency on EP-14: overlays apply to the line, area, and column kinds and deliberately not
to paired panels, so EP-17 does not wait for EP-14, but whoever implements the second of the
two confirms that a panel chart ignores overlay options without error.

A simple child-by-child order that respects every dependency: EP-11, EP-13, EP-12, EP-14,
EP-16, EP-15, EP-17. Two checks are scheduled early rather than at the end (see Integration
Points): the registry is proven by migrating all existing kinds with unchanged screenshots
in EP-11 M1 before any new kind exists, and the composed-input contract is proven by a
gallery scenario in EP-11 M2 before EP-12 and EP-14 build screens on it.


## Integration Points

**The kind registry** (owner EP-11 M1; consumers: EP-12 to EP-17).
`packages/charts/src/kinds.ts` keeps `CHART_KINDS`, the literal list of kind ids that types
`ChartKind` and feeds the URL schema (`z.enum(CHART_KINDS)` in
`apps/web/src/features/explore/search.ts`); a plan that adds a kind appends its id there.
`packages/charts/src/shape.ts` exports `shapeOf(result, query?)`, which classifies an answer
as one `ResultShape`: `"empty"`, `"single"` (one unbucketed value), `"series"` (bucketed,
ungrouped), `"grouped-series"` (bucketed with group keys), `"values"` (unbucketed with group
keys), `"measures"` (stickiness: bucketed with a `measure` key), `"lifecycle"`, `"funnel"`,
`"retention"`, `"paths"`, `"variants"`, or `"composed-metrics"` (a `@metric` key, below).
`packages/charts/src/registry.ts` exports the `ChartKindDefinition` type and
`KIND_DEFINITIONS`, an array literal that concatenates the arrays exported by the files
under `packages/charts/src/definitions/`. A definition is `{id, label, family, order, when?,
requires?, draw | component, height?}` plus behaviour flags (`fillMissing`, `brush`,
`facet`, `select`, `notice`): `family` is one of `"trend" | "compare" | "share" |
"pattern" | "change" | "behaviour" | "values"`; `order` maps each shape the kind draws to its
position among that shape's kinds (the lowest is the shape's default); `when(context)` is a
further condition (a grain, a series count); `requires(context)` returns `{comparison:
true}` when the screen must load the previous period first; `draw(context)` returns a
TanStack Charts definition and `component` is for kinds drawn as HTML (stat, table).
`supportedKinds(result, query?, {canCompare?})` and `kindLabel(kind)` keep their names and
read the registry. A new family is one new file under `definitions/` and one spread line in
`registry.ts`; a test asserts that `CHART_KINDS` and the registered ids are the same set.
The kind picker stays one radio group named "Chart kind" with one radio per kind named by
its label, ordered by family; existing Playwright selectors depend on that.

Existing kinds take orders in multiples of ten (line 10, area 20, area-stacked 30,
area-normalized 40, column 50, column-stacked 60, column-normalized 70, heatmap 80; bar 10,
donut 20; retention-matrix 10, retention-curves 20), with `stat` at 900 and `table` at 1000.
New ids and the orders reserved for them, by owner, so no two plans pick one slot: EP-13
`retention-trend` (retention 30); EP-14 `panels` (measures 5, composed-metrics 10) and
`scatter` (composed-metrics 20); EP-15 `calendar` (series 60), `punchcard` (series 70),
`bump` (grouped-series 90), `slope` (grouped-series 100, values 30); EP-16 `treemap`
(grouped-series 110, values 25), `diverging` (lifecycle 5), `waterfall` (lifecycle 95,
grouped-series 120, values 40). Two defaults change on purpose: stickiness opens in
`panels` (EP-14) and lifecycle in `diverging` (EP-16, which also switches the overview
page's lifecycle panel).

Four files are still edited by more than one plan, each by adding lines that do not
overlap: the expectation matrix in `packages/charts/src/kinds.test.ts` (each plan changes
only the rows its kinds change); `packages/charts/src/definitions/temporal.ts` (EP-14
exports its mark builder as `temporalMarks`; EP-17 adds the `overlays` flag to line, area,
and column and draws overlay marks); the option mapping in
`apps/web/src/features/explore/result-panel.tsx` (EP-12, EP-14, EP-17); and
`apps/web/src/features/explore/point-sheet.tsx` (EP-12 adds "Filter to this cohort", EP-17
"Add a note on this date").

**Composed inputs** (owner EP-11 M2; consumers: EP-12, EP-14). A chart fed by several
answers still receives one `MetricResult`. `packages/charts/src/compose.ts` exports
`composeResults(parts, key)`, which tags each part's points with a reserved group key whose
value is the part's label, and returns one result named `"composed"` when the parts'
metrics differ. Reserved keys start with `@`, which no kansoku group key can: `@cohort`
(`COHORT_PART_KEY`, owner of its use EP-12) and `@metric` (`METRIC_PART_KEY`, EP-14).
`isStructuralKey(key)` is true for the existing `structuralKeys` and for any `@` key, so
"add as filter" and `dimensionsOf` skip them; `keyLabel(key)` strips the `@` for headers and
CSV. A `@cohort` result is an ordinary grouped answer and draws in every series kind; a
`@metric` result has the shape `"composed-metrics"` because its parts' values are not
comparable. Per-part facts a kind needs (value kind, reduction, axis label) travel in
`ChartOptions.partMeta`, keyed by part label. In the explorer,
`apps/web/src/features/explore/composition.ts` owns the tab-state slot
`compose?: {by: "cohorts", ids: string[], everyone?: boolean} | {by: "metrics", metrics:
MetricVariant[]}` (one slot, so the two modes are exclusive; a `MetricVariant` is a route
and its own options, inheriting the tab's range, grain, grouping, and filters),
`registerComposition(by, {label, resolve, Control, useLabels?})`, where `resolve` returns
the part queries (`{id, label, query, valueKind, reduction}`), `Control` is the editor shown
in the query panel's "Compare" section, and `useLabels` is a hook that names ids (a cohort's
name for its UUID), and `partQueriesOf(state, query, labels)`; `use-metric-results.ts`
exports `useMetricResults(parts)`, which validates and runs each part as its own cached
query, at most `MAX_PARTS = 8`, and returns the composed result once every part has
answered. EP-12 registers `"cohorts"` and EP-14 registers `"metrics"`; a
`compose` value whose resolver is not registered is kept in the URL and ignored. "Compare
with previous period" is disabled while a composition is active. The early check: an EP-11
gallery scenario composes two fixtures and draws them as one multi-series line.

**Reduction over a range** (owner EP-11 M2; consumers: EP-12, EP-14, EP-15, EP-16, EP-17).
`packages/api/src/query/reduction.ts` exports `reductionOf(query)`, how a bucketed answer
collapses to one number per group — `"sum"` for additive counts and sums (events, page
views, revenue, sessions count, acquisition sessions, ad-hoc custom count and sum),
`"average"` for unique counts and ratios (users, organizations, feature adoption, bounce
rate, durations, saved custom metrics, whose aggregation the query does not carry), `"last"`
for rolling user windows — and `isAdditiveAcrossGroups(query)`, true only where each event
falls in exactly one group value. `packages/charts/src/transform/reduce.ts` exports
`reduceResult(result, reduction)` and `reductionLabel(reduction, grain)` ("total", "daily
average", "latest"). `MetricChart` gains an optional `query` prop so kinds can read these;
without it (the gallery) the reduction is `options.reduction ?? "sum"`. No plan sums unique
counts or averages totals on its own.

**Chart options and tab state** (owner EP-11 M3; consumer of the panel: EP-17; EP-13 only
reserves names here, since its controls live in the Retention tab).
`apps/web/src/features/explore/chart-options/index.ts` exports `CHART_OPTION_SECTIONS`, an
array of `{id, title, applies(args), Component}`; `ChartOptionsPanel` renders the applicable
sections in the right sidebar under the query panel. A plan adds one section file and one
array entry. Tab-state keys are flat and reserved per plan so two plans never claim one
name: EP-11 `compose`, `top`, `labels`, `points`; EP-17 `ma`, `cum`, `lines`, `bands`,
`notes`; EP-13 (the retention tab's own schema) `curves`, `trendOffset`. `ChartOptions`
fields by owner: EP-11 `partMeta`, `reduction`; EP-13 `retentionCurves`,
`retentionTrendOffset`; EP-14 `seriesKinds`; EP-17 `movingAverage`, `cumulative`, `bands`,
`annotations` (the existing `referenceLines` gains its UI in EP-17). Chart options never
enter a query key or reach the server (`queryOfState` in `search.ts` already strips them).
A copied URL is the only place an analysis is saved, so a state key, once shipped, is never
renamed without still reading the old one.

**Gallery scenarios and fixtures** (owner EP-11 M2; consumers: EP-12 to EP-17). The
development-only route `/dev/charts` draws every supported kind over every fixture; EP-11
adds **scenarios**, named `{input, kind, options}` entries under
`apps/web/src/routes/dev/-scenarios/<family>.ts`, drawn at `data-testid="scenario:<name>"`
and selectable with `?scenario=<name>`, plus `shootScenario(name)` in
`apps/web/e2e/charts/fixtures.ts`. Each feature plan adds its own scenario file and its own
spec `apps/web/e2e/charts/<family>.spec.ts` with light and dark screenshots; nobody edits
`gallery.spec.ts` (EP-13 and EP-16 update the baselines of pictures they change on
purpose). New fixtures are appended to `SUCCESS_REQUESTS` in
`packages/testing/src/scripts/requests.ts` and generated with `bun run --filter
@kansoku-ui/testing fixtures`; the fake is deterministic, so existing fixtures must come
back byte-identical, and a diff in one is a defect. Fixtures by owner: EP-11
`events.grouped.previous` (the period before `events.grouped`, shared by EP-15's slope and
EP-16's waterfall); EP-13 `retention.grouped`; EP-14 `sessions.bounce-rate.grouped`; EP-15
`events.hourly`, `events.quarter`.

**The fake's cohort semantics** (owner EP-12 M1; no other consumer). A `cohort eq <id>`
filter scales an answer by a stable fraction derived from the id, `neq` by its complement,
and grouping by `cohort:<id>` splits by the same fraction, so a cohort is never larger than
everyone and `in` plus `out` is the total.

**The TanStack Charts pin** (owner EP-11 M1). `@tanstack/charts` is pinned at 1.1.0 in
`packages/charts/package.json`. The owner's `~/.bunfig.toml` refuses releases younger than
seven days; 1.2.0 clears that gate on 2026-11-08, 1.2.1 on 2026-11-09, and 1.3.0 on
2026-11-11. Every mark and transform this initiative uses exists in 1.1.0 (the published
export maps of 1.1.0 and 1.2.0 differ only by `./motion/lite`); 1.2.0 fixes treemap rounding
at plot edges and tooltip timing. EP-11 M1 moves the pin to the newest 1.x release at least
seven days old on its day and re-verifies every screenshot; later plans do not move it. The
local corpus (`mori://TanStack/charts`, checked out at
`/Users/shinzui/Keikaku/hub/tanstack/tanstack-charts-project/charts`) follows 1.2.0, so
option names are checked against the installed declarations under
`packages/charts/node_modules/@tanstack/charts/dist/`.

**ADRs** (owner EP-11 M4, then each plan for what it decides). EP-11 updates ADR-3 for the
registry, shapes, and composed inputs, and writes a new record (the next id is ADR-8; ask
`okf id next docs/adr --profile docs/adr/profile.dhall ADR`) stating that a chart may
combine several aggregate answers, which narrows ADR-7's exclusion of two-metric scatters.
EP-12 records the cohort-membership anchor and its caption rule if it proves durable.


## Progress

All seven child plans are complete. The release gate below remains.

Gates that belong to the initiative rather than to one child:

- [x] Registry contract check (owner EP-11 M1): all seventeen existing kinds draw through
  the registry and `bun run test:e2e --project charts` passes. Done 2026-11-05; the only
  screenshot change is the `events.grouped` heatmap, which fixes a recorded defect (EP-11's
  Surprises & Discoveries).
- [x] Composed-input contract check (owner EP-11 M2): the gallery scenario
  `composed-cohorts` draws two fixtures as one multi-series line and its table and CSV carry
  a `cohort` column. Done 2026-11-05.
- [x] Release gate (owner: whoever completes the last child plan): `bun run check`,
  `bun run test`, and `bun run test:e2e` pass. Then one session against a real kansoku on a
  disposable stack, run as the "Phase 3 release gate" in
  `docs/plans/9-build-the-overview-page-and-event-catalog.md` and ADR-5 describe: the
  production build pointed at that kansoku, and `bun run --filter @kansoku-ui/web
  test:e2e:real` with `PLAYWRIGHT_BASE_URL`, `KANSOKU_BASE_URL`, and `KANSOKU_SERVICE_TOKEN`
  set. Extend `apps/web/e2e/real/session.spec.ts` with one step per new kind and with four
  checks the fake cannot make: a cohort-filtered answer stays below the unfiltered one, a
  `filter=cohort:eq:<a>` with `groupBy=cohort:<b>` answer has `in` and `out`, a one-day
  `window=rolling30` users answer has one point per group, and an experiment conversion
  chart shows a non-zero rate. Finally someone reads a screenshot of every new kind in both
  themes. Done 2026-11-05; the evidence is in Outcomes & Retrospective.


## Surprises & Discoveries

- 2026-11-05: the release gate found three defects the fake cannot show. Real cohort names are long,
  and one took a narrow bar chart's width from its bars, so `bar` now shortens axis labels and leaves
  room for data labels. A cohort day nobody first appeared on is absent from a real retention answer,
  and the trend bridged it with a line, so `toRetentionTrend` now spans every calendar day. Real
  sessions carry only `source=web`, so a scatter over `source` has one group and is not offered, and
  the gate's first screenshot of it showed Panels while its step passed: a kind nobody offers falls
  back to the default, so each step now asserts the kind it asked for.
- 2026-11-05: reading both themes found that "Darker is more", the calendar's caption as EP-15
  specified it, is false on the dark theme, where the strongest colour is the brightest. It now says
  "A stronger colour is more". Reading screenshots found a defect in five of the seven plans.
- 2026-11-04: kansoku names the experiment conversion ratio `conversion_rate`
  (`kansoku-core/src/Kansoku/Metrics/Query.hs` line 529 in `mori://shinzui/kansoku`, and its
  test), while
  kansoku's guide says `rate`. The fake (`packages/testing/src/fake/metrics/experiments.ts`)
  and the chart transform (`packages/charts/src/transform/variants.ts`) both follow the
  guide, so against a real kansoku the conversion chart labels every variant "0.0%
  converted". The first release gate did not assert that label. EP-11 M1 fixes the fake and
  the transform and files the guide mismatch with kansoku; it is outside this initiative's
  requested scope and is included because every later plan's screenshots pass through the
  same code.
- 2026-11-04: `mina ci` could not create an intention (its ssh hop to `100.66.155.64`
  timed out twice), so these plans first carried no `intention` field. Resolved 2026-11-05:
  the id is in the frontmatter of this file and every child plan.
- 2026-11-05: a facet's child chart does not inherit the parent's `color`. A kind that facets with
  a non-categorical colour scale must name it in the child spec (EP-13's grouped matrix was painted
  by hue until a screenshot was read).
- 2026-11-05: `keepPreviousData` does nothing under `useQueries`, so `useMetricResults` retains
  the last answers itself. A plan that runs several queries through the hook gets this for free;
  one calling `useQueries` directly would see its panel blink on every change.
- 2026-11-05: a `scale: () => scaleBand()` factory has its domain inferred from the rows, and a
  `.domain()` inside the factory is overwritten; only a configured instance keeps one. Any new
  kind with a band x-axis over buckets (EP-15's calendar and punchcard, EP-16's waterfall) must
  pass an instance, or a gap puts buckets out of order. The fake's saved records are also now
  deterministic only because the fixture script pins `now` and `newId` (EP-11).


## Decision Log

- Decision: A foundation plan (EP-11) precedes six parallel feature plans, and every feature
  plan hard-depends on it.
  Rationale: All six add kinds and options to the same component, matrix, label maps, and
  URL schema. A registry turns those shared edits into additive files, and the shared
  contracts (kind declaration, composed inputs, option placement) are decided once.
  Date: 2026-11-04

- Decision: A chart fed by several answers receives one `MetricResult` composed with a
  reserved `@` group key, not a new multi-result prop.
  Rationale: ADR-3 fixes `MetricChart`'s contract as a result, a kind, and options. A
  composed result keeps that contract, so the series kinds, the table, CSV export, top-N
  folding, and the legend work on composed answers without change, and only kinds that need
  to tell parts apart look at the key.
  Date: 2026-11-04

- Decision: A two-metric scatter is in scope; histograms, box plots, dual y-axes, and
  regression lines are not.
  Rationale: The owner selected multi-measure charts on 2026-11-04 knowing it revisits
  ADR-7. A scatter of two aggregate answers joined on a group value is honest about its
  data once each axis says how its metric was reduced over the range. The others need data
  kansoku does not return or statistics ADR-3 and ADR-7 reject.
  Date: 2026-11-04

- Decision: Cohort comparison and the cohort profile charts are one plan (EP-12).
  Rationale: Both need the fake to answer cohort filters coherently and both use the same
  recipes (a cohort as a filter, another cohort as a grouping, a one-day rolling window for
  an exact member count). Two plans would share a milestone dependency and little else.
  Date: 2026-11-04

- Decision: Derived series (moving average, cumulative total, reductions over a range) are
  computed in the chart package from one rule set, `reductionOf`, and always labelled.
  Rationale: Summing daily unique users or averaging totals produces a number kansoku never
  answered. One owner for "how this metric collapses" keeps every chart that reduces a
  series (scatter, slope, treemap, waterfall, punchcard, cumulative) consistent and honest.
  Date: 2026-11-04

- Decision: Annotations, bands, and reference lines are tab state mirrored to the URL, with
  no shared store.
  Rationale: ADR-2 makes the tab the source of truth and the URL how an analysis is shared;
  kansoku has no annotation API, and ADR-7 forbids a second store. If shared annotations are
  wanted later, that is a request to kansoku.
  Date: 2026-11-04


## Outcomes & Retrospective

Complete on 2026-11-05. An analyst can compare saved cohorts on any explorer metric and read a
cohort's profile on its page; read retention with sizes, a weighted row, segment curves, and a day-N
trend; see measures with different units in paired panels and two metrics in a scatter; see patterns
in a calendar, punchcard, bump, and slope; see shares and change in a treemap, diverging lifecycle,
and waterfall; and annotate a series with a moving average, a cumulative total, reference lines,
bands, and notes, all kept in the tab and its URL.

Thirteen chart kinds joined the original seventeen, and adding each was one definition and one spread
line, which is what the foundation was for. No feature plan edited `MetricChart`'s dispatch or the
result panels' labels. `CHART_KINDS` and the registry cannot disagree without a test failing.

```text
bun run check            clean, with lint warnings only
bun run test             567 passed (29 files); 378 at the start
bun run test:e2e         244 passed; 148 at the start
test:e2e:production      6 passed
just docs-check          clean
real session             30 passed against kansoku aaf84df
```

The real session ran the production build against a disposable stack built from a fresh clone on
ports 18080 and 18081, seeded with 4,692 accepted events from 60 identified users over 63 days, and
removed afterwards; `../kansoku` was untouched apart from filing IR-3. The four checks the fake
cannot make:

```text
users, last 30 days       everyone 699, cohort-filtered 260
cohort filter + grouping  in 16, out 14
one-day rolling30         one point per source: app 40, service 45, web 41
conversion chart          "60.0% converted", "46.7% converted"; measure conversion_rate
credential boundary       real token and ksk_s_ absent from 1040 traffic entries
```

Every new kind was read as a screenshot, from the real session and from the baselines in both themes.

**Lessons.** The screenshots earned their place: reading them found a defect in five of seven plans
that every assertion had passed, including a grouped matrix painted by hue, a false "Dashed" caption
on stacked kinds dating from MasterPlan 1, and a caption true in only one theme. The fake hides what
is awkward about real data, so a gate step must assert what it asked for. Two library behaviours cost
the most, a band scale factory overwriting its domain and a facet's child not inheriting `color`, and
both now have a recorded rule.

**What remains, none of it blocking.** `@tanstack/charts` stays pinned at 1.1.0, because 1.2.0 clears
the owner's seven-day gate on 2026-11-08; moving it later can drop the treemap's `paddingOuter`
workaround and needs its own screenshot review. A slope's left-hand labels overlap when two values
are nearly equal; the tooltip has both. A punchcard's "total" favours weekdays a range has more of,
which its caption states and EP-15 records for the owner to decide. `custom` cannot be added as a
second metric, because its fields have no control there. IR-3 awaits kansoku.

**Friction.** FRIC-2 (a band scale factory overwriting its domain) is accepted, with the rule in
ADR-3. No surface cost effort under more than one child plan, so nothing was promoted. FRIC-1 predates
this initiative and is still `logged`.
