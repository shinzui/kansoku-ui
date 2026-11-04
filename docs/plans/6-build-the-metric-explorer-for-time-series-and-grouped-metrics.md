---
id: 6
slug: build-the-metric-explorer-for-time-series-and-grouped-metrics
title: "Build the metric explorer for time-series and grouped metrics"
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
      at: 2026-11-04T17:13:21Z
      mode: "implement"
      note: "EP-6 implemented: query controls, metric tab, interactions, export, hand-off"
---

# Build the metric explorer for time-series and grouped metrics

This ExecPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.
Record friction met while implementing in the friction-log bundle as it occurs (see FRICTION.md).


## Purpose / Big Picture

The metric explorer is the screen an analyst lives in. After this plan, opening
`http://localhost:3000/explore` and creating a new "Metric" tab shows a chart area in the
middle and a query builder in the collapsible right sidebar. The analyst picks a metric
(page views, say), a date range ("last 30 days"), a time grain (day), a grouping dimension
(the page `route`), and optionally filters (`channel is organic`), and the chart updates as
they type: a multi-series line chart, one line per route, with a legend they can click to
hide a route, a tooltip that lists every route at the hovered day, and a brush that narrows
the date range when they drag across the x axis. One click switches the same answer to a
stacked area, a 100 % stacked column, a heatmap, small multiples, or a sortable table with a
CSV download. Clicking a point opens the right sheet with that point's day, route, and value
and two actions: turn it into a filter, or group by that dimension only. A toggle overlays
the previous period as dashed lines. Every change is mirrored into the browser's address, so
copying `http://localhost:3000/explore/<tabId>?route=page-views&from=2026-10-01&…` and
opening it elsewhere reproduces the exact chart. Invalid queries are caught before they are
sent (a range longer than 366 days, a closed-day metric ending tomorrow), and kansoku's own
refusals are shown verbatim with their problem code and a hint.

The explorer covers the kansoku routes that answer with a bucketed or grouped series under
the common query contract: `events`, `page-views`, `acquisition`, `sessions`, `users`,
`stickiness`, `lifecycle`, `revenue`, `feature-adoption`, `conversion`, `organizations`, and
`custom` (a saved definition by name or an ad-hoc definition). Funnels, retention, paths, and
experiments have their own builders in
`docs/plans/7-build-the-behavioural-analyses-funnels-retention-paths-and-experiments.md`,
which reuses this plan's query controls. This plan also owns those shared controls, so the
saved-resources screens (`docs/plans/8-manage-saved-cohorts-and-custom-metric-definitions.md`)
can reuse the filter editor and event picker.


## Progress

- [x] M1 — Query controls: `DateRangeControl`, `DimensionPicker`, `FilterEditor`, and
  `EventPicker` under `apps/web/src/features/explore/` are unit-tested against the schema
  catalog fixture and `@kansoku-ui/api`'s limits; each produces a valid fragment of
  `MetricQuery` and refuses an invalid one with an inline message.
  (2026-11-04: `features/explore/explore.test.tsx` covers the controls against the catalog fixture and limits, including the eight-by-eight bound and inline refusal.)
- [x] M2 — The `metric` tab kind: `QueryPanel` in the right sidebar and `ResultPanel` in
  the tab body run a real query against the fake kansoku for every covered route, choose a
  default chart kind from `supportedKinds`, mirror the tab state into the URL, and render
  pre-flight and server problems; a Playwright spec builds a page-views-by-route query
  through the UI and sees a chart.
  (2026-11-04: all twelve routes build their documented parameters; `build-query.spec.ts` builds page views by route and a copied URL renders the same chart in a fresh context.)
- [x] M3 — Interactions: brushing narrows the range in the tab state and URL, legend toggles
  persist in the tab, a point opens the `point` sheet whose URL survives reload and whose
  actions add a filter or regroup, and "compare with previous period" overlays a dashed
  second series.
  (2026-11-04: `interactions.spec.ts` passes: brush by keyboard and by drag, legend persistence, the point sheet across a reload with both actions, the dashed comparison.)
- [x] M4 — Table, export, hand-off, and the suite: the table kind and CSV/SVG/PNG export
  work from the result toolbar, "Save as metric definition" opens
  `/saved-metrics/new?from=…` with the query, "Open in new tab" and "Duplicate" create tabs,
  and `bun run test:e2e -- --project explore` passes against the fake, including the
  invalid-range and `metric_result_too_large` cases.
  (2026-11-04: `results.spec.ts` passes: every kind, sort, CSV/SVG/PNG, tabs, the hand-off, no request for an invalid range, and `metric_result_too_large` with its hint and no Retry.)


## Surprises & Discoveries

- d3-brush covers the plot with a capture layer that takes hover, tooltips, point selection, and (in this release) the legend away from the chart. `theme.css` leaves only the
  brush's two handles interactive: dragging one or pressing arrows on its slider narrows the range, and everything else keeps working. Drawing a fresh range on the plot is given up
  for that; the calendar and date fields cover it.
- `metricQuerySearchSchema` is a discriminated union, which has no `.extend`, so `metricTabSearchSchema` is its intersection with the chart fields, and `queryOfState` parses chart
  fields out so they reach neither a cache key nor the server.
- A chart's keyboard focus could land on a filled bucket with no answer behind it. `barY` now skips gaps and `selectedPointOf` ignores anything without a source point (a filled bucket or a
  folded series), so the sheet never opens on a point kansoku did not answer.
- The URL mirror re-added a just-closed sheet from a stale render, so it reads `sheet` from the router's current search.
- Grouped kinds appear only after the debounce, and a point chosen on the previous answer is not in the next; browser specs wait for the grouped result, and the sheet says when it is still loading.
- Playwright's `--project` is variadic, so a test filter must come first (`playwright test dbg --project=explore`). A React Aria switch's input sits under its label, which takes the click.


## Decision Log

- Decision: The query builder lives in the shell's right sidebar (`RightSidebarContent`) and
  the result in the tab body; the tab state is the source of truth and the URL mirrors it.
  Rationale: Fixed by the MasterPlan's reading of the user's shell directive (a collapsible
  right sidebar as the contextual configuration panel, in the manner of Hex's chart editor)
  and by the tab workspace contract in
  `docs/plans/4-build-the-application-shell-with-rail-right-sidebar-footer-sheet-and-tabs.md`.
  Date: 2026-11-04

- Decision: Queries run automatically 400 ms after the last change while the query is valid;
  an invalid query shows pre-flight messages and a disabled Run button instead of a request.
  Rationale: Kansoku refuses out-of-bound queries with permanent 400s
  (`mori://shinzui/kansoku/okf/adrs/concepts/ADR-9`); catching them before the request keeps
  the chart stable and the error local to the control that caused it.
  Date: 2026-11-04

- Decision: This plan owns the shared query controls (`DateRangeControl`, `DimensionPicker`,
  `FilterEditor`, `EventPicker`) and the explorer's `routeCapabilities` table; EP-7 and EP-8
  import them and never copy them.
  Rationale: One filter grammar, one dimension vocabulary, and one date semantics across
  every analysis; fixed by the MasterPlan's "Explorer contracts".
  Date: 2026-11-04

- Decision: "Compare with previous period" is a second query over `[from − length, to −
  length)` passed to the chart as `options.comparison`, not a server-side feature.
  Rationale: Kansoku has no comparison parameter and the MasterPlan excludes endpoint
  changes; two bounded queries are within budget and the overlay is purely presentational.
  Date: 2026-11-04

- Decision: `DimensionPicker` and most controls use a shared `SimpleSelect` (`Select` with groups and typeahead) rather than the combobox the plan names; `EventPicker` is a filtered list of toggle
  buttons rather than the `command` menu.
  Rationale: Dimension lists are short and closed. A select with sections is accessible and needs no import of `react-aria-components` for `ComboBox`, which `packages/ui` re-exports only as a
  bare primitive; the event list needs multi-selection plus free text, which the `command` menu does not offer.
  Date: 2026-11-04

- Decision: `validateBounds` covers the grain and namespace rules; `routeCapabilities` decides only what the panel shows.
  Rationale: Fixed by this plan's guidance to reuse rather than duplicate; `validateFilterGroups` was exported so the filter editor shows its own bounds.
  Date: 2026-11-04


## Outcomes & Retrospective

Complete on 2026-11-04. An analyst can build, narrow, compare, inspect, and export any of the twelve time-series and grouped metrics from the right sidebar, with the tab mirrored in the URL. 18 browser specs and
the unit suite cover it against the fake. The real-kansoku comparison is left to the Phase 3 gate. No friction entries were recorded under this plan.


## Context and Orientation

**The repository.** A bun workspace: `apps/web` is the TanStack Start application (React 19,
file-based routes under `apps/web/src/routes/`, server functions under
`apps/web/src/server/`, TanStack Query options under `apps/web/src/lib/queries.ts`);
`packages/ui` (`@kansoku-ui/ui`) holds the shadcn/ui React Aria components (import only
`@kansoku-ui/ui/components/<name>`); `packages/api` (`@kansoku-ui/api`) holds kansoku's wire
schemas, the `MetricQuery` model, `limits.ts`, `presets.ts`, and `validateBounds`;
`packages/charts` (`@kansoku-ui/charts`) holds `MetricChart`; `packages/testing` holds the
fake kansoku server (`bun run fake`, port 8090) and fixtures. The shell (EP-4) provides the
rail, the collapsible right sidebar, the footer, the right sheet, and the tab workspace at
`/explore` and `/explore/$tabId`. Run everything from the repository root
`/Users/shinzui/Keikaku/bokuno/kansoku-project/kansoku-ui` inside `nix develop`.

**Kansoku's query contract** (from `../kansoku/docs/guides/query-metrics.md`, the sibling
checkout of `mori://shinzui/kansoku`). Every metric route takes `from` and `to` as
`YYYY-MM-DD`, a half-open UTC range `[from, to)` of at most 366 days. `timeGrain` is `hour`,
`day` (default), `week`, or `month`; `conversion` rejects `timeGrain` and returns one ratio;
`stickiness` and `lifecycle` accept day grain only; `users` with `window=rolling7` or
`rolling30` requires day grain. Users, stickiness, lifecycle, and retention observe complete
UTC days: `to` must be no later than today's UTC date or the service answers 400
`unclosed_observation_window`. `groupBy` is one or two comma-separated distinct dimension
names from five namespaces: builtins (`event_name`, `source`, `source_service`, `host`,
`route`, and the enrichment and session dimensions such as `channel`, `browser_family`,
`entry_page`, `exit_page` listed in `../kansoku/docs/guides/web-enrichment.md`),
`prop:<name>` (an event property declared with a compatible scalar type across every selected
event and schema version; on `/metrics/events` a property requires an `event_name` `eq` or
`in` filter to establish the event scope), `user:<trait>` and `org:<trait>` (governed current
traits), and `cohort:<uuid>` (labels groups `in` and `out`). Ratio routes reject
event-property grouping. Each `filter` is a JSON object `{dimension, op, value}` with `op` in
`eq`, `neq`, `in` (1..100 values of one scalar type), `contains`, `gt`, `lt` (numbers only),
`set`, `unset` (no value); at most eight AND-combined filters, each of which may be an
`{or: [...]}` group of up to eight terms; filter strings are at most 1024 bytes and the
decoded JSON at most 16 KiB. Route options: `page-views`, `acquisition`, `sessions`,
`users`, `stickiness`, and `lifecycle` take `includeBots` (default false); `acquisition`
takes `measure` (`sessions` or `users`) and defaults `groupBy` to `channel`; `sessions` takes
`measure` (`count`, `bounce_rate`, `average_duration_seconds`) and rejects arbitrary `prop:`
filters; `users` takes `window` (`calendar`, `rolling7`, `rolling30`); `users`,
`feature-adoption`, and `conversion` take `aggregate` (`users` or `organizations`);
`organizations` always aggregates organizations and rejects `aggregate=users`;
`feature-adoption` groups by its `feature` property by default; `custom` takes `metric` (a
saved definition name) or the ad-hoc fields `events` (comma-separated), `aggregation`
(`count`, `unique_count`, `sum`, `average`), `property` (for sum and average), and
`denominatorEvents` plus `denominatorAggregation` for a ratio. The complete answer is capped
at 10,000 points; a larger projection fails with permanent 400 `metric_result_too_large`
(`mori://shinzui/kansoku/okf/adrs/concepts/ADR-9`), and other permanent codes are
`invalid_date_range`, `query_range_too_large`, `unsupported_query_parameter`,
`invalid_query_parameter`, `invalid_filter`, `query_resource_limit`. Every failure is an RFC
9457 problem document with `code`, `detail`, and `retryable`
(`mori://shinzui/kansoku/okf/adrs/concepts/ADR-8`); 503s are retryable, 400s are not.
Group values are nullable strings and `null`, `""`, and `other` are distinct
(`mori://shinzui/kansoku/okf/adrs/concepts/ADR-11`).

**What EP-2 provides.** `MetricQuery` (a discriminated union on `route` with `from`, `to` as
`@internationalized/date` `CalendarDate`, `timeGrain`, `groupBy`, `filters: FilterGroup[]`
where a group is `{terms: FilterTerm[]}`, and the route options above), `Dimension` with its
namespace parser, `toWireParams(query)`, `metricQuerySearchSchema` (zod; validates URL
search parameters), `validateBounds(query)` (pre-flight messages for every limit and the
closed-day rule), `limits.ts`, and `presets.ts`; the server function `runMetric` and the
query options factory `metricQuery(connectionId, query)` in `apps/web/src/lib/queries.ts`,
plus `cohortsQuery` and `schemaCatalogQuery`; and `KansokuError` serialized across the
boundary as `{kind: "kansoku", status, code, title, detail, retryable}`. The active
connection id comes from `useConnection()` in `apps/web/src/lib/connection.tsx` (EP-2), which returns
`{active, all, switchTo(id)}`.

**What EP-4 provides.** `registerTabKind(kind, {label, icon, searchSchema, component,
createDefault})` and the tab store in `apps/web/src/shell/tabs/`; `RightSidebarContent`
and `useRightSidebar()` in `apps/web/src/shell/right-sidebar.tsx`; `registerSheet` and
`useRightSheet()` in `apps/web/src/shell/right-sheet.tsx`; `links` in
`apps/web/src/lib/links.ts`; formatters in `apps/web/src/lib/format.ts`; Playwright helpers
`gotoShell` and `openTab` in `apps/web/e2e/shell/fixtures.ts`. A tab kind's component
receives `{tab, update}` where `tab.state` is validated by the kind's `searchSchema` and
`update(state)` replaces it; `openTab(kind, state?, title?)` from `apps/web/src/shell/tabs/store.ts`
opens a tab, activates it, and returns its id.

**What EP-5 provides.** `MetricChart`, `ChartKind`, `ChartOptions`, `supportedKinds`,
`structuralKeys`, `toCsv`, `toSvg`, `toPng`, `EmptyState`, `ErrorState` from
`@kansoku-ui/charts` (see `docs/plans/5-build-the-chart-library-on-tanstack-charts.md`).

**ADR context.** Local: this repository's first ADR, written by EP-2 (`docs/adr/0001-*.md`
once it exists), fixes that every kansoku call goes through a server function with a
server-held token; the explorer therefore never sees a base URL or token and always calls
`runMetric`. Cross-repository: the kansoku decisions cited above, and
`mori://shinzui/keiro-ui/okf/adrs/concepts/ADR-8` for the component library and typeface.
No ADR is proposed by this plan; its durable decisions are the MasterPlan's.


## Plan of Work

**File layout.** Under `apps/web/src/features/explore/`: `routes.ts` (the
`routeCapabilities` table), `date-range-control.tsx`, `dimension-picker.tsx`,
`filter-editor.tsx`, `event-picker.tsx`, `query-panel.tsx`, `result-panel.tsx`,
`metric-tab.tsx` (the tab kind component and its registration), `point-sheet.tsx`,
`use-metric-result.ts` (the query hooks), `search.ts` (the tab kind's search schema), and
`index.ts` (exports for EP-7 and EP-8). Tests sit beside the files as `*.test.tsx`.
Playwright specs live under `apps/web/e2e/explore/`.

**The `routeCapabilities` table** (`routes.ts`) describes, per covered route, what the UI
offers: label and description, allowed grains (`conversion`: none; `stickiness` and
`lifecycle`: `["day"]`; others: all four, with `users` narrowing to `["day"]` when `window`
is rolling), whether `groupBy` is offered and which namespaces (`sessions` and
`acquisition`: no `prop:`), the option controls (`includeBots`, `measure` with its enum,
`window`, `aggregate`), the default `groupBy` (`acquisition`: `channel`;
`feature-adoption`: `prop:feature`), the `valueKind` for formatting (`conversion`,
`sessions` bounce rate, stickiness `ratio`: `"ratio"`; sessions duration: `"seconds"`;
`revenue`: `"amount"`; otherwise `"count"`), whether the result is measure-structured (so
`topN` is `null`: `stickiness`, `lifecycle`, `sessions`), and whether the route is
closed-day. `validateBounds` from `@kansoku-ui/api` remains the authority on limits; the table
only decides which controls appear and which grains are selectable. If `validateBounds`
already encodes the grain rules, reuse it rather than duplicating them here.

**M1 — query controls.** `DateRangeControl` renders the presets from
`@kansoku-ui/api`'s `presets.ts` (last 7 days, last 30 days, last 90 days, this month, last
month, year to date, custom) as a `toggle-group`, a two-month `RangeCalendar` from
`@kansoku-ui/ui/components/calendar` (the aria base exports `Calendar` and `RangeCalendar`;
check the generated source in `packages/ui/src/components/calendar.tsx` and add it with
`bunx shadcn@4.23.0 add calendar` inside `packages/ui` if missing) bound to `CalendarDate`
values, two typed date fields, and a grain `select`; it takes `{route, value: {from, to,
timeGrain}, onChange}` and greys out grains the route rejects; for closed-day routes a preset
ending tomorrow is clamped to today and the control explains why ("this metric needs
complete days"). `DimensionPicker` takes `{route, selectedEvents, value, onChange, exclude,
allowedNamespaces?}` and renders a `combobox` whose items are grouped by namespace: builtins (from a static list
mirroring `web-enrichment.md`), `prop:` entries derived from `schemaCatalogQuery` (properties
declared with a scalar type across every selected event and every version; disabled with a
tooltip when the selection is unscoped on `/metrics/events`), `user:` and `org:` governed
traits (`plan`, `signup_source`, `initial_plan`, `country`, `role`, `company_size`; `org:plan`,
`org:industry`, `org:country`, `org:seats`), and `cohort:<uuid>` entries from `cohortsQuery`
labelled by cohort name. `FilterEditor` takes `{route, selectedEvents, value: FilterGroup[],
onChange, allowedNamespaces?}` (the optional `allowedNamespaces` restricts the dimension
picker to a subset of the five namespaces, for example `["user"]` for strict funnels in EP-7 and
for cohort traits in EP-8) and renders one card per AND group with one row per OR term (dimension picker,
operator `select` restricted by the dimension's type — strings get `eq`, `neq`, `in`,
`contains`, `set`, `unset`; numbers add `gt`, `lt`; Booleans get `eq`, `neq`, `set`,
`unset`; `cohort` gets `eq`, `neq` with a cohort picker), a value input (`input` for scalars,
a token field for `in` capped at 100 values, nothing for `set`/`unset`), "add OR" and "add
AND group" buttons that disable at eight, a byte counter against the 16 KiB and 1024-byte
limits, and inline messages from `validateBounds` for the filter it owns. `EventPicker` takes
`{value: string[], onChange, multiple}` and lists the catalog's events with their latest
version note in a searchable `command` list. Acceptance: vitest renders each control with
the schema catalog fixture, drives it with `@testing-library/react`, and asserts the emitted
fragments (for example, selecting `in` and typing three values emits `{dimension:
"prop:plan", op: "in", value: ["pro", "team", "enterprise"]}`), the disabled states, and the
limit messages.

**M2 — the `metric` tab kind.** `search.ts` defines `metricTabSearchSchema =
metricQuerySearchSchema.extend({kind: chartKindSchema.optional(), hidden:
z.array(z.string()).optional(), facet: z.boolean().optional(), compare:
z.boolean().optional()})`. `metric-tab.tsx` registers the kind:

```tsx
registerTabKind("metric", {
  label: "Metric",
  icon: ChartLine,
  searchSchema: metricTabSearchSchema,
  createDefault: () => ({
    route: "page-views",
    ...presets.last30Days(todayUtc()),
    timeGrain: "day",
    filters: [],
  }),
  component: MetricTab,
})
```

`MetricTab` renders `<RightSidebarContent><QueryPanel …/></RightSidebarContent>` and
`<ResultPanel …/>`. `QueryPanel` composes a route `select` (label and description from
`routeCapabilities`), `DateRangeControl`, `DimensionPicker` (one or two, "add second
dimension"), `FilterEditor`, the route's option controls, and for `custom` either a saved
definition `combobox` fed by `definitionsQuery` or the ad-hoc fields (`EventPicker`,
aggregation `select`, property `combobox`, and a denominator section); every change calls
`update` with the new state. `use-metric-result.ts` exposes `useMetricResult(query)`:
it runs `validateBounds(query)` and, when the list is empty, `useQuery({...metricQuery(
connectionId, debouncedQuery), placeholderData: keepPreviousData})` with the 400 ms
debounce; when the list is not empty it returns `{status: "invalid", problems}` and the Run
button in `QueryPanel` is disabled with the first problem as its tooltip. `ResultPanel`
shows the result header (metric label, formatted range, point count), a kind `toggle-group`
restricted to `supportedKinds(result, query)` with the first as default when `state.kind` is
absent or unsupported, the chart via `MetricChart` with `options` derived from state and
`routeCapabilities` (`valueKind`, `topN`, `hiddenSeries`, `facet`), `EmptyState` when there
are no points, and `ErrorState` for a `KansokuError`, adding a Retry button when
`retryable` is true. Acceptance: for each covered route a vitest test renders `MetricTab`
with a fixture-backed `runMetric` mock and asserts the request parameters produced by
`toWireParams` match a checked-in expectation; and `apps/web/e2e/explore/build-query.spec.ts`
opens `/explore`, creates a Metric tab, selects page views, last 30 days, group by `route`,
and asserts an SVG with at least two `path.ts-chart__line` elements and a URL containing
`route=page-views` and `groupBy`.

**M3 — interactions.** Wire `onBrush` to `update` with the snapped range (and keep the
grain; if the new range makes the grain invalid, step the grain down and say so in a toast).
Store legend toggles in `state.hidden`. Register the `point` sheet kind in
`point-sheet.tsx`: `registerSheet("point", PointSheet)` where the sheet's `ref` is
`${tabId}:${seriesKey}:${bucket ?? "-"}`; the sheet reads the tab's cached result from the
QueryClient (`queryClient.getQueryData(metricQuery(connectionId, query).queryKey)`) and shows
the bucket (formatted by grain), each group dimension with its value (rendering `(missing)`
and `(empty)` distinctly), and the value; "Add as filter" appends an AND group with one `eq`
term per group dimension (an `unset` term for a `null` value) and closes the sheet; "Group by
only this" replaces `groupBy` with that dimension. `onPointSelect` calls
`useRightSheet().open({kind: "point", ref})`. "Compare with previous period" (`state.compare`)
runs a second `useQuery` for the range shifted back by its own length and passes it as
`options.comparison = {result, label: "previous period"}`; the stat kind shows the delta.
Acceptance: `brush.spec.ts` drags across the x axis and asserts the URL `from`/`to` changed
and lie on day boundaries; `point-sheet.spec.ts` clicks a column, asserts `?sheet=point:…`
appears, reloads and still sees the sheet, clicks "Add as filter" and asserts the filter
editor shows the new term; `compare.spec.ts` toggles compare and asserts a dashed path exists.

**M4 — table, export, hand-off, suite.** The result toolbar offers "Table" (kind `table`),
"Download CSV" (`toCsv`), "Download SVG", "Download PNG", "Open in new tab" (the shell's tab
API with the same state), "Duplicate", and "Save as metric definition", which navigates to
`links.definitionNew({from: query})` — the `/saved-metrics/new` route of EP-8 reads `from`
with `metricQuerySearchSchema` — and is enabled for `events`, `page-views`, `revenue`,
`feature-adoption`, and `custom`, the routes a definition can express. Write the remaining
specs: `kinds.spec.ts` (switch through every supported kind for a grouped result and assert
the chart changes), `table-export.spec.ts` (the table has sortable headers and the CSV
download has one row per point), `errors.spec.ts` (a custom range of 400 days shows the
pre-flight message and no request is sent — assert with `page.waitForRequest` timing out;
hour grain over a full year grouped by `route` makes the fake answer
`metric_result_too_large`, and the error state shows the code, the detail, and the hint).
Register the `explore` Playwright project in `apps/web/playwright.config.ts` beside EP-4's
`shell` project.


## Concrete Steps

From `/Users/shinzui/Keikaku/bokuno/kansoku-project/kansoku-ui`, inside `nix develop`, with
EP-2 through EP-5 complete:

```bash
bun install
bun run check
```

Expected: `bun run check` ends without errors before any explorer code exists. If
`packages/ui/src/components/calendar.tsx`, `combobox.tsx`, `toggle-group.tsx`, or
`command.tsx` is missing, add it:

```bash
cd packages/ui && bunx shadcn@4.23.0 add calendar combobox toggle-group command && cd ../..
bun run check
```

Expected: the CLI prints `✔ Created N files` and lists the components; the strict compiler
may reject an unused import in a generated file — delete the import, as EP-1 did.

Develop against the fake:

```bash
bun run fake &
bun run dev
```

Open `http://localhost:3000/explore`, click "New tab", choose "Metric". The right sidebar
shows the query panel; choose "Page views", group by `route`, and watch the chart draw.
Bring the dev-tools network tab up: every request goes to the application's own origin
(`/_serverFn/…`), none to port 8090, and none carries a token. Run the tests after each
milestone:

```bash
bun run --filter @kansoku-ui/web test
bun run test:e2e -- --project explore
```

Expected: vitest lists `features/explore/*.test.tsx` as passing; Playwright prints
`N passed` for `apps/web/e2e/explore/*.spec.ts`.

Reproduce one kansoku example against a real service (required once at the Phase 3 gate,
optional here): with a local kansoku running per `../kansoku/docs/guides/getting-started.md`
and `KANSOKU_BASE_URL=http://localhost:8080 KANSOKU_SERVICE_TOKEN=ksk_s_… bun run dev`, build
"Page views, 2026-07-01 to 2026-08-01, week, group by route" and compare the table with the
`curl` example under "Standard metric example" in `../kansoku/docs/guides/query-metrics.md`.


## Validation and Acceptance

The plan is accepted when: every control in M1 has a vitest test proving a valid fragment and
a refused invalid one; for each of the twelve covered routes a test shows `toWireParams` of
the query the UI built equals the documented parameters (including defaults such as
`acquisition`'s `groupBy=channel`); the explorer never issues a request for an invalid query
(the pre-flight test asserts no `runMetric` call) and renders a `KansokuError` with its
`code` and `detail` verbatim, offering Retry only when `retryable` is true; the URL round
trip holds (open `/explore/<tabId>?…` copied from one browser context in another and the same
chart renders); brushing, legend toggling, the point sheet with both actions, previous-period
overlay, kind switching, table, and the three downloads work in Playwright against the fake;
`bun run test:e2e -- --project explore` and `bun run check` pass; and the per-route grain and
option rules above are enforced in the UI (for example, selecting `conversion` hides the
grain control and the request carries no `timeGrain`; selecting `users` with `rolling7`
forces `day`).

Required integration proof: the `explore` Playwright project runs with the fake server
started by Playwright's `webServer` (EP-3) and the shell fixtures of EP-4; the
`metric_result_too_large` case depends on the fake projecting point counts like kansoku does
(hour grain over 366 days grouped by `route`) — if the fake does not, file the gap against
`packages/testing` and record it in Surprises & Discoveries rather than faking the error in
the UI.

Proposals beyond required acceptance (not required here): saved explorations beyond the
browser (needs a kansoku saved-chart API — a candidate improvement request against
`mori://shinzui/kansoku`), a scatter of two metrics by group, and query history.


## Idempotence and Recovery

All steps are additive and re-runnable. `bunx shadcn add` refuses to overwrite an existing
component unless `--overwrite` is passed; never pass it for components another plan edited.
Tab state is client-side; a malformed persisted tab (after a schema change) is dropped by the
shell's store with a toast, so changing `metricTabSearchSchema` during development is safe.
If the fake's deterministic data makes a Playwright assertion brittle (for example, exactly
how many routes appear), assert on structure (at least two series, a legend with more than
one entry) rather than values. If `RangeCalendar` from the aria base does not accept
`@internationalized/date` ranges the way this plan assumes, read
`packages/ui/src/components/calendar.tsx` and the React Aria `RangeCalendar` docs in the
corpus (`/Users/shinzui/Keikaku/hub/ui-libraries/react-aria-project`) and adapt the control;
record the finding in Surprises & Discoveries.


## Interfaces and Dependencies

Prerequisites declared by the parent MasterPlan, all hard: `docs/plans/2-build-the-server-side-kansoku-connection-and-typed-api-layer.md`
Complete (`MetricQuery`, `toWireParams`, `metricQuerySearchSchema`, `validateBounds`,
`limits.ts`, `presets.ts`, `runMetric`, `metricQuery`, `cohortsQuery`,
`definitionsQuery`, `schemaCatalogQuery`, `KansokuError`); `docs/plans/3-provide-a-fake-kansoku-server-and-recorded-fixtures-for-development-and-tests.md`
Complete (the fake behind Playwright's `webServer`, the schema catalog fixture);
`docs/plans/4-build-the-application-shell-with-rail-right-sidebar-footer-sheet-and-tabs.md`
Complete (`registerTabKind`, `RightSidebarContent`, `registerSheet`, `useRightSheet`,
`useConnection`, `links`, `format`, the `shell` Playwright fixtures); and
`docs/plans/5-build-the-chart-library-on-tanstack-charts.md` Complete (`MetricChart`,
`supportedKinds`, `structuralKeys`, `toCsv`, `toSvg`, `toPng`, `EmptyState`,
`ErrorState`). Soft: `docs/plans/8-manage-saved-cohorts-and-custom-metric-definitions.md`
for cohort names in the dimension picker (the picker reads `cohortsQuery` and works with an
empty list) and for the `/saved-metrics/new` route that receives the hand-off (a placeholder
route exists from EP-4 until then).

This plan exports, from `apps/web/src/features/explore/index.ts`: `DateRangeControl`,
`DimensionPicker`, `FilterEditor`, `EventPicker`, `routeCapabilities`, `useMetricResult`,
and `metricTabSearchSchema`, consumed by EP-7 (builders for funnels, retention, paths,
experiments) and EP-8 (cohort condition editor, definition editor). It registers the
`metric` tab kind and the `point` sheet kind. It adds `links.definitionNew({from})` to
`apps/web/src/lib/links.ts` only if EP-4 did not already define it; otherwise it uses EP-4's
spelling. Libraries whose choice matters: `@tanstack/react-query` (debounced queries,
`keepPreviousData`), `@internationalized/date` (calendar dates, UTC arithmetic), `zod` (the
tab search schema), and `@kansoku-ui/ui` components `calendar`, `combobox`, `select`,
`toggle-group`, `command`, `input-group`, `field`, `badge`, `tooltip`.
