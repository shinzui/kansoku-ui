---
id: 25
slug: show-core-web-vitals-and-the-slowest-pages-on-the-health-tab
title: "Show Core Web Vitals and the slowest pages on the Health tab"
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
      at: 2026-11-08T06:15:52Z
      mode: "implement"
      note: "M1-M3 implemented"
---

# Show Core Web Vitals and the slowest pages on the Health tab

This ExecPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.
Record friction met while implementing in the friction-log bundle as it occurs (see FRICTION.md).


## Purpose / Big Picture

*Core Web Vitals* are five timings a browser measures on every page load and reports to the
site: **LCP** (Largest Contentful Paint, how long until the main content is drawn), **INP**
(Interaction to Next Paint, how long the page takes to respond to a click or key), **CLS**
(Cumulative Layout Shift, how much the page jumps about while loading, a unitless score), **FCP**
(First Contentful Paint, how long until anything is drawn) and **TTFB** (Time to First Byte, how
long the server takes to start answering). A site using the kansoku browser SDK with
`autocapture.webVitals` turned on sends one `web_vital` event per vital per page view, with
`properties.metric` naming the vital and `properties.value` holding its measurement in
milliseconds (CLS: a plain number).

Web vitals are reported as a **75th percentile** (p75): the value three quarters of page views
beat. An average would let a few very slow loads hide behind many fast ones, or the reverse.
Google publishes, for each vital, the p75 below which a site is "good" and above which it is
"poor"; in between it "needs improvement".

After this plan, the Health tab of the Reports page (`/reports/health`) shows:

- A **Core Web Vitals** row of five tiles, one per vital: its p75 over the whole period (for
  example `2.80s` or `0.08`), rated "Good", "Needs improvement" or "Poor", how many samples it
  is computed from, its change against the previous period, and a sparkline of its daily p75.
  Each tile opens its query in the explorer.
- A **Slowest pages** table: pages ranked by their LCP p75, slowest first, with the number of
  samples, switchable to INP or CLS. A page with fewer than five samples is left out, because one
  or two slow loads say nothing about a page. Each row opens the segment page for that page.
- When the period has no `web_vital` samples at all, a short explanation that the site must turn
  on `autocapture.webVitals` in `kansoku-js`, instead of five empty tiles.

To see it working: start the app against the fake kansoku, open `/reports/health`, read the five
vital tiles under the error report, switch the Slowest pages table between LCP, INP and CLS, and
click a row.

This plan is a child of `docs/masterplans/4-build-the-health-tab-of-the-reports-page.md`. It
needs percentile queries from
`docs/plans/23-add-percentile-aggregation-to-the-api-package-the-fake-kansoku-and-the-explorer.md`
(the whole plan) and the Health tab from
`docs/plans/24-build-the-health-tab-and-its-javascript-error-report.md` (its milestone M1).


## Progress

- [x] M1 — Vital value kinds, thresholds and query builders, proven by unit tests: `formatValue`
  draws `850ms`, `2.80s` and `0.08`; `rateVital` rates each vital at its published boundaries;
  every vital query carries `prop:metric:eq:<vital>` and `prop:value:set` and asks for the whole
  range for its headline. Done 2026-11-08: `packages/charts/src/format.test.ts` (2) and
  `health/vitals.test.ts` (5) pass.
- [x] M2 — The Core Web Vitals tile row on the Health tab, with plausible fake answers, the
  empty state, and server prefetch; proven by `apps/web/e2e/reports/health-vitals.spec.ts`.
  Done 2026-11-08: the spec's five tile, HTML, explorer, filter and empty-state tests pass;
  screenshots read in both themes at desktop and phone widths.
- [x] M3 — The Slowest pages table with the LCP/INP/CLS toggle, the five-sample minimum and row
  links to the segment page; proven by unit tests of the column reductions and by the same
  Playwright spec. Done 2026-11-08: the reduction test in `vitals.test.ts` and the spec's
  slowest-pages test pass; the full browser suite runs 314 of 315 (the one failure is the
  date-dependent segment test recorded in
  `docs/plans/24-build-the-health-tab-and-its-javascript-error-report.md`).


## Surprises & Discoveries

- 2026-11-08: the fake already had an empty case for vitals: EP-24's `DIAGNOSTICS_SINCE` gives no
  `web_vital` data before 2026-01-01, so the empty state is a browser test on June 2025 rather than
  a component test.
- 2026-11-08: EP-23's percentile path in the fake (`percentilePoints` in
  `packages/testing/src/fake/metrics/custom.ts`) took the per-vital ranges as a branch of its
  `shape`, as this plan asked. A `web_vital` percentile reads its vital from a `prop:metric` `eq`
  filter or the group. An ungrouped answer sits mid-range, so the site's p75 falls among its
  pages' p75s rather than below them all, as it first did.
- 2026-11-08: a tile's title is "LCP · p75" (through `ReportFigure.note`) and the long name leads
  the caption ("Largest Contentful Paint · Good · 54.3K samples"); both read legibly at desktop and
  phone widths. Compact sample counts (`54.3K`) come from `formatValue`'s `count` kind.
- 2026-11-08: at 390px every report table, the Web tab's included, is wider than its card and
  scrolls sideways; the Slowest pages and error tables do the same. It is `RankedTable`'s
  behaviour, not this plan's, and is left as is.


## Decision Log

- Decision: A vital's headline is kansoku's p75 over the whole period (`timeGrain=none`), and its
  sparkline is a separate p75 per bucket; the browser never derives one from the other.
  Rationale: a percentile of a period is not any combination of daily percentiles (kansoku's query
  guide, "Percentiles and sample counts"); averaging daily p75s would be wrong in both directions.
  Date: 2026-11-08
- Decision: Rate a vital with Google's published Core Web Vitals boundaries, at p75: LCP good up
  to 2500 ms and poor above 4000 ms; INP 200 / 500 ms; CLS 0.1 / 0.25; FCP 1800 / 3000 ms; TTFB
  800 / 1800 ms. A value equal to the good boundary is good; a value above the poor boundary is
  poor.
  Rationale: these are the thresholds site owners already know from Lighthouse and Search
  Console, and the owner's reference (Dataflare's Health tab) says "good is under 2.5s" for LCP.
  Date: 2026-11-08
- Decision: Leave out of the Slowest pages table any page with fewer than five samples of the
  selected vital in the period, filtered in the browser from the paired sample count.
  Rationale: a p75 of one or two loads is that load, not the page; Dataflare uses the same
  minimum ("Needs 5+ Largest Contentful Paint samples per page"). kansoku has no `having`
  filter, and the count is fetched anyway for the Samples column.
  Date: 2026-11-08
- Decision: Show the rating as a word in the tile's caption, not as a cell colour in the table.
  Rationale: the word carries the meaning in both themes and for screen readers; colouring
  `RankedTable` cells would change a shared component for one table. The table's subtitle states
  the good boundary instead.
  Date: 2026-11-08


## Outcomes & Retrospective

Completed 2026-11-08. The Health tab has a Core Web Vitals section under the error report: five
tiles (LCP, INP, CLS, FCP, TTFB), each kansoku's p75 over the whole period, formatted as `850ms`,
`2.80s` or `0.08`, rated Good, Needs improvement or Poor by Google's boundaries, with its sample
count, its change and a daily p75 sparkline; and a Slowest pages table by LCP, INP or CLS that
leaves out pages with fewer than five samples and links each row to its segment page. A period
without samples says how to turn on `autocapture.webVitals`. The five p75s are prefetched through
`HEALTH_FIGURES`. `packages/charts` gained the `milliseconds` and `decimal` value kinds. Every
percentile follows ADR-11: headlines from whole-range queries, a count paired by identical filters,
nothing combined in the browser.

No friction entries were recorded.


## Context and Orientation

**The repository.** kansoku-ui is the web UI of kansoku, a self-hosted analytics service in the
sibling repository `mori://shinzui/kansoku`, checked out at `../kansoku`. It is a Bun workspace:
`apps/web` is a TanStack Start application (React, server functions, file routes under
`apps/web/src/routes`), `packages/api` (`@kansoku-ui/api`) is the typed model of kansoku's
queries and answers, `packages/charts` (`@kansoku-ui/charts`) draws every chart and table, and
`packages/testing` (`@kansoku-ui/testing`) holds a deterministic fake kansoku that every
automated test runs against. Every kansoku metric answer has one shape, a `MetricResult`:
`{metric, points: [{bucket, group, value}]}`, where `bucket` is a date string, or `null` for a
whole-range answer, and `group` maps each grouping dimension to its value.

**The Reports page.** `/reports` shows fixed compositions of figures for a period (7, 14, 30 or
90 closed days, or last month), compared with the period before, under optional report filters
(equalities on dimensions such as `channel`, `device_class` or `route`). Its pieces, all in
`apps/web/src/features/reports/`:

- `figures.ts` defines `ReportFigure`: an `id`, a `title`, a `valueKind`, a `population`, a
  `queries(period, filters, grain)` function returning at most eight `MetricQuery` values, a
  `combine(results)` returning `{series, headline, caption?}`, and an `explore` query that "Open
  in explorer" opens. It also exports `wholeRangeValue(result)`, the value of an ungrouped
  whole-range answer, which a vital tile uses for its headline.
- `headline-strip.tsx` renders `HeadlineStrip({figures, label})`, a grid of `FigureTile`s. Each
  tile asks its queries for the current and previous period, calls `combine`, and draws a
  `StatTile` from `@kansoku-ui/charts` with `statHeadline: {current, previous}`, so the headline
  and change come from `combine`'s `headline`, and the sparkline from its `series`. It also
  exports `useAnswers(queries)` and `OpenInExplorerButton`.
- `breakdowns.ts` defines `BreakdownColumn` (`label`, `valueKind`, `population`,
  `queries(period, filters, dimension)`, `reduce(results)` to one point per group),
  `BreakdownView` (`id`, `label`, `dimension`, `valueHeader`, `columns`) and `Breakdown` (`id`,
  `title`, `icon`, `subtitle?`, `views`, `wide?`). `breakdown-panel.tsx` renders
  `BreakdownPanel({breakdown, tab})`: a card with a toggle between views, each a `RankedTable`
  sorted by its first column, descending. Columns that share a query (by normalized JSON) ask
  kansoku once (`distinctQueries`). Rows link to the segment page when the view's dimension is a
  report dimension (`route` is one); `tab` is where that page's "back" returns.
- `scope.ts` holds the filter rule recorded in
  [ADR-9](../adr/0009-report-filters-apply-only-where-kansoku-honours-them.md): a figure's
  `population` says what its queries count. Vitals are events, so every vital figure and column
  is the `event` population, which honours page, visit and source filters. `scopeQuery` rewrites
  a source filter (`channel`) to the session-scoped form kansoku needs on event routes
  (`session:channel`); it leaves `prop:` filters alone. `HeadlineStrip` and `BreakdownPanel`
  already apply both, so a figure only adds its own filters.
- `report-context.tsx` exposes `useReport()` (current and previous period, `grain`, `filters`)
  and `prefetchFigures(queryClient, connectionId, figures, report)`, which a route loader calls
  so the numbers are in the server-rendered HTML.

**What this plan depends on.** Two sibling plans are drafted alongside this one; verify the
exact names in the working tree before starting, because their implementations may refine them.

From `docs/plans/23-add-percentile-aggregation-to-the-api-package-the-fake-kansoku-and-the-explorer.md`
(all of it): the `custom` variant of `MetricQuery` in `packages/api/src/query/model.ts` accepts
`aggregation: "percentile"`, a numeric `property` and a `quantile` strictly between 0 and 1;
`packages/api/src/query/wire.ts` sends them as kansoku's `aggregation=percentile&property=value&quantile=0.75`;
the fake in `packages/testing/src/fake/metrics/custom.ts` answers them and rejects malformed
ones; and the explorer can open such a query. EP-23 also exports `QUANTILE_PRESETS`,
`percentileLabel(quantile)` (0.75 → `p75`) and `isPercentileQuery(query)` from `@kansoku-ui/api`;
use `percentileLabel` wherever this plan writes "p75" from a quantile. EP-23's ADR-11 (written in
`docs/adr/`) is the rule this plan follows: every period percentile comes from a whole-range
query, and the browser never sums, weights or averages percentiles. Check with:

```bash
grep -n percentile packages/api/src/wire/definition.ts packages/api/src/query/model.ts packages/testing/src/fake/metrics/custom.ts
```

From `docs/plans/24-build-the-health-tab-and-its-javascript-error-report.md` (milestone M1): the
route file `apps/web/src/routes/_shell/reports/health.tsx` with a loader that prefetches the
Health tab's figures, the `HealthTab` component in `apps/web/src/features/reports/health-tab.tsx`,
a `health` entry in `REPORT_TABS` (`apps/web/src/features/reports/reports-layout.tsx`), and
`health` in `REPORT_TAB_IDS` and `TAB_PATHS` (`apps/web/src/features/reports/segment.ts`) so a
segment page opened from a Health row returns to the Health tab. The loader calls
`prefetchHealth(queryClient, connectionId, report)` from
`apps/web/src/features/reports/health/prefetch.ts`, which prefetches the exported array
`HEALTH_FIGURES`; this plan adds its figures to that array and leaves the route file alone. EP-24
also exports `NOT_BOT` (the `is_bot:eq:false` filter group, following kansoku's advice to exclude
bots consistently in site-health reports) from `apps/web/src/features/reports/health/errors.ts`,
and adds `DIAGNOSTICS_SINCE` and `diagnosticEventsOf(query)` to
`packages/testing/src/fake/metrics/shared.ts`, so the fake answers zero for error and vital
events before the date capture began. EP-24 counts errors through `/metrics/custom` rather than
`/metrics/events`, because only the custom route accepts the `session:` dimensions `scopeQuery`
sends for source filters; vitals are custom queries already. EP-24's own figures live in
`apps/web/src/features/reports/health/errors.ts`; this plan's live beside them in
`apps/web/src/features/reports/health/vitals.ts` and does not edit EP-24's file.

**What kansoku answers.** kansoku's guides are cited by project-relative path because Mori has no
artifact-level URI for them yet. `../kansoku/docs/guides/send-events.md` ("Client errors and web
vitals") defines `web_vital` v1: required `metric`, exactly one of `LCP`, `INP`, `CLS`, `FCP`,
`TTFB`; required `value`, a nonnegative number, in milliseconds for all but CLS, which is
unitless. Its "Site-health query recipes" give the p75 per vital and page:

```bash
curl --get "$BASE_URL/metrics/custom" -H "Authorization: Bearer $TOKEN" \
  --data-urlencode from=2026-07-01 --data-urlencode to=2026-07-03 \
  --data-urlencode events=web_vital --data-urlencode aggregation=percentile \
  --data-urlencode property=value --data-urlencode quantile=0.75 \
  --data-urlencode timeGrain=day --data-urlencode groupBy=prop:metric,route \
  --data-urlencode 'filter=prop:value:set'
```

For sample counts, the same request with `aggregation=count` and without `property` and
`quantile`, keeping `prop:value:set`, the same events, dates, groups and grain. Add
`filter=prop:metric:eq:LCP` for one vital. `../kansoku/docs/guides/query-metrics.md`
("Percentiles and sample counts") adds the rules this plan relies on: the percentile is exact
(linear interpolation between sorted samples); each group and bucket is computed from its own
samples, so daily p75s cannot be combined into a period's p75; empty buckets and groups emit no
points at all ("there is no synthetic zero percentile"); and `timeGrain=none` returns one
`bucket: null` point per group for the whole range. Never mix CLS with millisecond values.

**Value formatting.** `packages/charts/src/format.ts` defines `ValueKind`
(`"count" | "ratio" | "seconds" | "amount"`) and `formatValue(value, kind)`. Several files switch
on `ValueKind` or pass it through (`metric-chart.tsx`, `result-table.tsx`, `ranked-table.tsx`,
`stat-tile.tsx`, `definitions/*.ts`, `transform/*.ts`); run `grep -rn ValueKind packages apps/web/src`
to find them when adding kinds. `StatTile` (`packages/charts/src/stat-tile.tsx`) formats its
headline with `formatValue` and shows the change as `+12.3% vs previous period`.

**The fake kansoku.** `packages/testing/src/fake/metrics/shared.ts` holds `VOCABULARY`, the four to
twelve deterministic values each dimension takes (`route` has twelve pages, `/` to `/contact`),
`groupsOf`, and `seriesPoints(query, options, groups)`, which builds a seeded daily series and
collapses it for `timeGrain=none` (`wholeRange: "sum" | "distinct" | "mean"`).
`packages/testing/src/fake/metrics/custom.ts` answers `/metrics/custom`. Its event catalog
`packages/testing/contracts/events.json` is kansoku's catalog version 5 and already declares
`web_vital`; do not edit it by hand.

**ADRs.** Local: [ADR-3](../adr/0003-metricchart-is-the-single-chart-boundary.md) (screens draw
through `@kansoku-ui/charts`, so value kinds belong there);
[ADR-5](../adr/0005-a-fake-kansoku-is-the-default-backend-and-a-real-one-gates-releases.md)
(tests run against the fake; a real kansoku gates the release);
[ADR-8](../adr/0008-a-chart-may-combine-several-aggregate-answers.md) (a presentation may join up
to eight answers; a tile's three queries and a column's percentile-plus-count pair rely on it);
ADR-9 (above). EP-23 writes the ADR on how percentiles are shown (never combined in the browser);
read it once it exists under `docs/adr/`. Cross-repository:
`mori://shinzui/kansoku/okf/adrs/concepts/ADR-20` (custom metric definitions, including exact
percentiles) and `mori://shinzui/kansoku/okf/adrs/concepts/ADR-7` (the `web_vital` contract).


## Plan of Work


### Milestone 1: value kinds, thresholds and queries

At the end of this milestone the pieces a vital needs exist and are unit-tested, before anything
is drawn.

In `packages/charts/src/format.ts`, add two value kinds. `milliseconds` formats below one second
as whole milliseconds (`850ms`) and from one second as seconds with two decimals (`2.80s`);
`decimal` formats a unitless score with two decimals (`0.08`, `0.25`), for CLS. Follow every
`ValueKind` consumer `grep` finds so axes, tables and tooltips format the new kinds the same way;
a chart axis of milliseconds may use the same function. Add `packages/charts/src/format.test.ts`
covering `0`, `849.6`, `999.4`, `1000`, `2800`, `12345` for milliseconds and `0`, `0.081`, `0.25`,
`1.5` for decimal, and `null` for both.

Create `apps/web/src/features/reports/health/vitals.ts`. It exports:

- `VITALS`, the five vitals in display order LCP, INP, CLS, FCP, TTFB, each with `id` (the
  `metric` value kansoku stores), a `label` ("Largest Contentful Paint"), a `valueKind`
  (`milliseconds`, or `decimal` for CLS), and its `good` and `poor` boundaries from the Decision
  Log.
- `rateVital(vital, p75)`, returning `"good"`, `"needs-improvement"`, `"poor"`, or `null` when the
  value is null. Good is `p75 <= good`; poor is `p75 > poor`.
- `vitalQuery(period, filters, vital, {measure, grain, groupBy?})`, building the `custom` query:
  `events: ["web_vital"]`; for `measure: "p75"`, `aggregation: "percentile"`, `property:
  "value"`, `quantile: 0.75`; for `measure: "samples"`, `aggregation: "count"`; always the
  report's filter groups followed by three of its own, EP-24's `NOT_BOT`, `prop:metric eq <vital>`
  and `prop:value set`, so the count measures exactly the samples the percentile used and the bot
  rule matches the error report's.
- `VITAL_FIGURES: ReportFigure[]` and `SLOWEST_PAGES: Breakdown`, filled in by M2 and M3.

Unit tests in `apps/web/src/features/reports/health/vitals.test.ts` check each boundary (a value
equal to `good` is good, one just above `poor` is poor) and that a p75 query and its samples query
for the same arguments differ only in `aggregation`, `property` and `quantile`.


### Milestone 2: the Core Web Vitals tiles

At the end of this milestone the Health tab shows a "Core Web Vitals" section under EP-24's error
report, with five tiles, or an explanation when there are no samples.

Each vital becomes one `ReportFigure` in `VITAL_FIGURES`, with `population: "event"`, its vital's
`valueKind`, and three queries: the p75 at the report's grain (the sparkline, and the main query
"Open in explorer" opens), the p75 over the whole range (`timeGrain: "none"`, the headline), and
the sample count over the whole range. `combine` returns the first answer as `series`,
`wholeRangeValue` of the second as `headline`, and a caption such as `Good · 1,204 samples`, or
`No samples` when the count is zero or absent. The title is the short name with the long one as
a note, for example "LCP" and "Largest Contentful Paint", if `FigureTile` lays that out
legibly; otherwise the long name alone. Remember that kansoku omits empty buckets, so a sparkline
with gaps is correct, and a headline of `null` draws `—`.

Add a `VitalsSection` component in `apps/web/src/features/reports/health/vitals-section.tsx`. It
asks one whole-range count of all `web_vital` samples (with `prop:value:set`) under the report's
honoured filters; when that is zero or has no points, it shows a card saying no web-vital samples
were recorded in this period, and that a site sends them once it sets `autocapture.webVitals:
true` in `kansoku-js` (`mori://shinzui/kansoku-ts`); when report filters are active, it says "with
these filters" so the reader does not conclude capture is off. Otherwise it renders
`<HeadlineStrip figures={VITAL_FIGURES} label="Core Web Vitals" />` under a section heading, and
(after M3) the Slowest pages panel. Add the section to `HealthTab` below EP-24's sections.

Append `VITAL_FIGURES` to `HEALTH_FIGURES` in `apps/web/src/features/reports/health/prefetch.ts`,
so `prefetchHealth`, which the health route's loader already calls, puts the five p75s in the
server HTML. Do not edit the route file.

Make the fake plausible. In `packages/testing/src/fake/metrics/shared.ts`, add `"prop:metric":
["LCP", "INP", "CLS", "FCP", "TTFB"]` to `VOCABULARY`. In `packages/testing/src/fake/metrics/custom.ts`,
when a percentile query's events are exactly `web_vital`, take the vital from a `prop:metric`
`eq` filter or from the group's `prop:metric` value and draw values within a per-vital range
that crosses its boundaries (for example LCP 1800–4600 ms, INP 80–600 ms, CLS 0.02–0.32, FCP
900–3400 ms, TTFB 200–2000 ms), seeded so that some routes are good and some poor. Sample counts
for `web_vital` stay ordinary counts, and both follow EP-24's `diagnosticEventsOf` rule: nothing
before `DIAGNOSTICS_SINCE`. That date also gives the empty state a real fake case: a period
before it has no samples. Keep EP-23's validation untouched. If EP-23 already shaped
percentile values per property, extend its hook rather than adding a second path.

Write `apps/web/e2e/reports/health-vitals.spec.ts` (the `reports` Playwright project): the five
tiles render with a value in the vital's format (`/\d+ms|\d\.\d\ds/` for LCP, `/0\.\d\d/` for
CLS) and a caption naming a rating and samples; the values are present in the HTML of a plain
`GET /reports/health`; the LCP tile's explorer button opens an explorer tab whose query is a
percentile of `value` over `web_vital`; a `device_class` filter keeps the tiles (honoured) and a
`channel` filter keeps them too (sent as `session:channel`). For the empty state, use the
fake's way of emptying an answer if it has one (look in `apps/web/e2e/reports/fixtures.ts` and
`packages/testing/src/fake/` for a seeded empty case); if not, cover the empty state with a
component test of `VitalsSection` over an empty answer and say so in Surprises & Discoveries.


### Milestone 3: the slowest pages

At the end of this milestone the Vitals section has a "Slowest pages" panel.

In `vitals.ts`, define `SLOWEST_PAGES`: a `Breakdown` with `id: "slowest-pages"`, title
"Slowest pages", a gauge icon from `lucide-react`, and three views, `lcp`, `inp` and `cls`, each
with `dimension: "route"`, `valueHeader: "Page"` and two columns. The first column, labelled
`LCP p75` (or `INP p75`, `CLS p75`), has the vital's `valueKind`, `population: "event"`, and
queries the p75 and the sample count grouped by `route` over the whole range (`timeGrain:
"none"`; do not use `breakdowns.ts`'s `grouped` helper, which asks for monthly buckets that a
percentile cannot be reduced from). Its `reduce` keeps the p75 point of each route whose paired
count is at least `MIN_PAGE_SAMPLES` (5, exported). The second column, `Samples`, a `count`,
queries the same count and keeps the same routes. `BreakdownPanel` asks the shared count once.
`RankedTable` sorts by the first column, descending, so the slowest page is first. The subtitle
says what a row is and the good boundary for the shown vital is in the panel subtitle, for
example "75th percentile per page, at least 5 samples; good LCP is under 2.5s"; if the subtitle is
per breakdown rather than per view, put the three boundaries in one sentence.

Render it as `<BreakdownPanel breakdown={SLOWEST_PAGES} tab="health" />` inside `VitalsSection`.
`route` is a report dimension, so rows already link to the segment page; the `health` tab value
comes from EP-24 M1.

Make the threshold visible on the fake: give `web_vital` sample counts grouped by `route` at
most four samples for two pages (for example `/careers` and `/contact`), so those pages are
absent from the table while other routes appear.

Unit tests in `vitals.test.ts` feed the two columns' `reduce` a hand-written p75 answer and count
answer (three routes with 12, 5 and 4 samples) and assert that only the first two remain, in both
columns. Extend `health-vitals.spec.ts`: the panel shows LCP by default with the slowest first
(rows' values descending), switches to INP and CLS with the right formats, never lists `/careers`
or `/contact`, and a row opens `/reports/segment?dimension=route&value=…&tab=health`.


## Concrete Steps

Run from the repository root, `/Users/shinzui/Keikaku/bokuno/kansoku-project/kansoku-ui`, unless
stated. First confirm the prerequisites:

```bash
grep -n percentile packages/api/src/wire/definition.ts packages/api/src/query/model.ts packages/testing/src/fake/metrics/custom.ts
ls apps/web/src/routes/_shell/reports/health.tsx apps/web/src/features/reports/health-tab.tsx
grep -n health apps/web/src/features/reports/reports-layout.tsx apps/web/src/features/reports/segment.ts
```

Each must find something; if not, the dependency is not accepted yet (see the MasterPlan's
registry) and this plan cannot start.

Unit tests (Vitest, from the root):

```bash
bunx vitest run packages/charts/src/format.test.ts apps/web/src/features/reports/health
bun run test
```

Browser tests against the fake (Playwright starts the fake and the dev server itself):

```bash
cd apps/web
bunx playwright test --project reports e2e/reports/health-vitals.spec.ts
bunx playwright test --project reports
```

Whole-repository checks before each commit:

```bash
bun run check
```

To look at it by hand: in one terminal `bun run fake`, in another `bun run dev`, then open the URL
the dev server prints followed by `/reports/health`, in light and dark themes.

Commit at each accepted milestone with Conventional Commits and these trailers:

```text
feat(reports): show Core Web Vitals on the Health tab

MasterPlan: docs/masterplans/4-build-the-health-tab-of-the-reports-page.md
ExecPlan: docs/plans/25-show-core-web-vitals-and-the-slowest-pages-on-the-health-tab.md
Intention: intention_01m6wbcbmee7f8jj69g45ymgnn
```


## Validation and Acceptance

M1 is accepted when `format.test.ts` and `vitals.test.ts` pass and `bun run check` is clean:
`formatValue(849.6, "milliseconds")` is `850ms`, `formatValue(2800, "milliseconds")` is `2.80s`,
`formatValue(0.081, "decimal")` is `0.08`, and `rateVital` returns good at exactly 2500 ms for LCP
and poor at 4001 ms.

M2 is accepted when `health-vitals.spec.ts`'s tile tests pass and screenshots of
`/reports/health` read in both themes show five tiles, each with a formatted p75, a rating word,
a sample count, a change against the previous period and a sparkline. A plain request shows the
values are rendered on the server:

```bash
curl -s http://localhost:3000/reports/health | grep -o 'data-testid="stat-value"[^<]*<' | head
```

(Use the port the dev server prints.) The explorer tab opened from the LCP tile shows a p75 line
for `web_vital`.

M3 is accepted when the slowest-pages unit and browser tests pass: the table lists pages in
descending LCP p75, toggles to INP and CLS, leaves out pages with fewer than five samples, and
its rows open the segment page with `tab=health`.

The representative interaction check is M2's first browser test: the first time a percentile
query from `vitals.ts` goes through the server function, the fake and back to a tile. Run it as
soon as one tile renders, before adding the other four or the table, since it is where this plan
meets EP-23's work.

A real kansoku is not required here; the MasterPlan's release gate compares one vital's p75 and
the top slowest page with the `curl` recipes above on seeded data.


## Idempotence and Recovery

All changes are additive: two new value kinds, new files under
`apps/web/src/features/reports/health/`, one section in `HealthTab`, one more figure list in the
health loader's prefetch, and fake vocabulary. Tests can be rerun at will. If the fake's vital
values make an existing test fail (a snapshot of `VOCABULARY` or of a custom answer), change only
the `web_vital` path so other answers are byte-for-byte as before. To back out, revert the
milestone's commit; nothing is stored anywhere.


## Interfaces and Dependencies

Hard prerequisites, per the MasterPlan's Exec-Plan Registry: all of
`docs/plans/23-add-percentile-aggregation-to-the-api-package-the-fake-kansoku-and-the-explorer.md`
(the `percentile` aggregation, `property` and `quantile` on the `custom` `MetricQuery`, their wire
encoding, and a fake that answers them), and milestone M1 of
`docs/plans/24-build-the-health-tab-and-its-javascript-error-report.md` (the `/reports/health`
route and loader, `HealthTab`, the `health` tab entry and segment `tab` value).

This plan defines, for any later consumer:

In `packages/charts/src/format.ts`:

```typescript
export type ValueKind = "count" | "ratio" | "seconds" | "amount" | "milliseconds" | "decimal"
```

In `apps/web/src/features/reports/health/vitals.ts`:

```typescript
export type VitalId = "LCP" | "INP" | "CLS" | "FCP" | "TTFB"
export interface Vital {
  id: VitalId
  label: string
  valueKind: "milliseconds" | "decimal"
  good: number
  poor: number
}
export const VITALS: readonly Vital[]
export type VitalRating = "good" | "needs-improvement" | "poor"
export function rateVital(vital: Vital, p75: number | null): VitalRating | null
export const MIN_PAGE_SAMPLES = 5
export function vitalQuery(
  period: Period,
  filters: FilterGroup[],
  vital: Vital,
  options: { measure: "p75" | "samples"; grain: QueryGrain; groupBy?: Dimension[] },
): MetricQuery
export const VITAL_FIGURES: readonly ReportFigure[]
export const SLOWEST_PAGES: Breakdown
```

It uses unchanged `ReportFigure`, `wholeRangeValue` (`figures.ts`), `Breakdown` and
`BreakdownColumn` (`breakdowns.ts`), `HeadlineStrip`, `BreakdownPanel` and `prefetchFigures`. It
adds no dependency to any `package.json`.
