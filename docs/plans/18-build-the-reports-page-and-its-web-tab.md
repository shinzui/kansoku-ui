---
id: 18
slug: build-the-reports-page-and-its-web-tab
title: "Build the Reports page and its Web tab"
kind: exec-plan
created_at: 2026-11-06T03:24:39Z
intention: "intention_01m6qe47bnetnv1vk9e30w358x"
master_plan: "docs/masterplans/3-build-the-reports-page.md"
provenance:
  created_by:
    model: "claude-opus-5-5"
    harness: "claude-code"
    at: 2026-11-06T03:24:39Z
  revisions:
    - model: "claude-opus-5-5"
      harness: "claude-code"
      at: 2026-11-06T03:39:42Z
      mode: "update"
      note: "Adopt kansoku IR-9 (session-scoped dimensions) as a gated EP-20 milestone"
    - model: "claude-opus-5-5"
      harness: "claude-code"
      at: 2026-11-06T15:25:50Z
      mode: "implement"
      note: "Milestones 1 to 3 implemented"
    - model: "claude-opus-5-5"
      harness: "claude-code"
      at: 2026-11-06T18:59:29Z
      mode: "implement"
      note: "M4 (IR-4): exact whole-range visitors and Visitors columns"
---

# Build the Reports page and its Web tab

This ExecPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.
Record friction met while implementing in the friction-log bundle as it occurs (see FRICTION.md).


## Purpose / Big Picture

After this plan, an analyst can open **Reports** from the rail and read, for a chosen period,
how much traffic the site received and where it went: headline tiles for daily visitors, page
views, sessions, bounce rate, session length and views per session, each with a sparkline and
the change against the period before; a large chart of one of those measures with the previous
period dashed behind it; and ranked tables of the top, entry and exit pages, the countries, and
the device classes, browsers and operating systems. Every tile, chart and table has an "Open in
explorer" button that opens the exact query in an explorer tab.

To see it working: start the fake kansoku and the app (commands in Concrete Steps), open
`http://localhost:3000/reports`, and read the tiles; their numbers are already in the HTML the
server sends. Choose "Last 7 days" in the period control and watch the URL gain
`from`/`to` and every number change. Open
`http://localhost:3000/reports?filter=%5B%7B%22dimension%22%3A%22channel%22%2C%22value%22%3A%22organic_search%22%7D%5D`
and see a "Channel: Organic search" chip, the Sessions tile filtered, and the Page views tile
saying it cannot honour that filter rather than showing an unfiltered number.

This plan is the first child of `docs/masterplans/3-build-the-reports-page.md`. It also builds
the pieces the other children reuse: the report search model, the filter-scope rule, the figure
and tile-strip model, the exact weighted reduction, and the ranked table.


## Progress

- [x] M1 — `/reports` route, rail entry, period and filter model in the URL, the filter-scope
  rule and its ADR, and the six headline tiles rendered on the server with deltas. Done
  2026-11-06: `curl -s http://localhost:3000/reports` holds six `stat-value`s with deltas;
  `apps/web/e2e/reports/web.spec.ts` (9 tests: presets, Custom, channel and device filters,
  failing `sessions`, open in explorer) and the shell project pass; unit tests in
  `apps/web/src/features/reports/*.test.ts`, `packages/charts/src/transform/reduce.test.ts` and
  `packages/charts/src/stat-tile.test.tsx` pass; ADR-9 written and validated.
- [x] M2 — The main chart with a measure switch and the previous period dashed behind it. Done
  2026-11-06: `svg.ts-chart` with two line series, the toggle sets `measure=sessions` (and
  drops it for the default Visitors), a channel filter blocks Page views, and "Open in explorer"
  opens `/explore/<id>?…&compare=true` (3 tests in `apps/web/e2e/reports/web.spec.ts`).
- [x] M3 — The ranked table in `@kansoku-ui/charts` and the Pages, Locations and Devices
  tables on the Web tab; the real-session spec visits `/reports`. Done 2026-11-06: the three
  panels rank the fake's values, Entry shows a Bounce rate column in `%`, "Show all 12" reveals
  the rest of the pages, a channel filter removes Page views with "Page views not shown: not
  available with a Channel filter", and a panel opens as `kind=bar` (3 tests); the
  `ranked-table-sources` gallery scenario is screenshotted in both themes; `bun run check`,
  `bun run test` (606 tests) and the whole Playwright suite pass. The real-session step was
  added to `apps/web/e2e/real/session.spec.ts` but not run here; it runs with the release gate.
- [x] M4 (gated on `mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-4`) — exact
  visitors for the period and a Visitors column in every Web-tab table. Done 2026-11-06, against
  the fake (kansoku delivered IR-4 as its plan 60, commit `a665ec1`, with `timeGrain=none` and
  `bucket: null` points, the names the request proposed): the "Visitors" tile's value is in the
  `GET /reports` HTML, equals the fake's whole-range answer and is below the sum of its daily
  answers, and the main chart's subtitle says "<n> visitors in this period" (`web.spec.ts`); the
  Top, Country, Device, Browser and OS views have a Visitors column; the explorer offers "Whole
  range" where kansoku accepts it (a panel opened from Devices shows it selected, read in a
  screenshot); `packages/api` and the fake have unit tests for the grain. `bun run check`,
  `bun run test` and the whole fake-backed Playwright suite pass. The real-session comparison is
  a new step in `apps/web/e2e/real/session.spec.ts` and runs at the release gate.


## Surprises & Discoveries

- Tailwind scanned `packages/ui` and `apps/` but not `packages/charts`, so the ranked table's
  share bar had no CSS at all (transparent, zero height) while every class it shared with the
  app worked. `packages/ui/src/styles/globals.css` now also lists `packages/charts/src`; the
  existing chart screenshots did not change. Recorded as FRIC-3 in `docs/friction-log/`.
- 2026-11-06 (M4): kansoku accepts `timeGrain=none` on six routes (events, page-views, sessions,
  acquisition, calendar users, and non-ratio custom metrics) and in saved simple definitions, so
  the wire schema of a saved definition must accept `"none"` too, or one saved elsewhere would
  break the saved-metrics list and key events. kansoku-ui's vendored event catalog went from
  version 4 to 5 on the refresh (IR-8's `client_error` and `web_vital`).
- 2026-11-06 (M4): with the extra whole-range queries, a test that ended while the segment page
  was still asking its server functions left an aborted request, which the Start dev server
  reports as an internal error and Vite replays to the next page as an overlay over what that
  test clicks; a segment test failed in every `--repeat-each=3` run of the project but passed
  alone. The Playwright dev server now runs without the overlay and the console fixture ignores
  exactly that replayed message (FRIC-4 in `docs/friction-log/`).
- 2026-11-06 (M4): the fake seeds each grouped query independently, so its Visitors column can
  exceed Sessions on the same row and the rows can add up past the tile. Against a real kansoku a
  row's visitors are at most its sessions. Read the fake's numbers for shape, not consistency.
- The fake's vocabularies have at most six values per dimension, under the ranked table's
  default eight rows, so "Show all" could never appear in a browser test. The fake's `route`
  vocabulary in `packages/testing/src/fake/metrics/shared.ts` now has twelve pages (the first
  five unchanged), as a real site would.


## Decision Log

- Decision: "Visitors" means unique users who emitted `page_view`, read from
  `/metrics/custom?events=page_view&aggregation=unique_count`, not `/metrics/users`.
  Rationale: `/metrics/users` counts every active subject, including users seen only through
  server-side events; a web report's visitors are people who viewed a page.
  Date: 2026-11-06
- Decision: Until IR-4 lands, the visitors tile shows the **daily average** of daily unique
  page viewers and is titled "Daily visitors", and tables show sessions and page views but no
  visitors column.
  Rationale: kansoku cannot count unique users over a range (IR-4); summing daily uniques would
  count a returning visitor once per day.
  Date: 2026-11-06
- Decision (M4, superseding the one above): the tile is "Visitors", headlined by
  `/metrics/custom?events=page_view&aggregation=unique_count&timeGrain=none`, with the daily
  answer kept as its first query (the sparkline and the main chart's line); the main chart's
  subtitle now comes from the figure's own `combine`, so it says "<n> visitors in this period".
  Rationale: the exact count is what the tile always meant; keeping the daily query first leaves
  the main chart, which draws a figure's first query, unchanged.
  Date: 2026-11-06
- Decision: The whole range is a separate type, `QueryGrain = TimeGrain | "none"`, on queries
  and saved definitions; `TimeGrain` stays the bucketing grains every chart formats, and
  `bucketGrain()` converts. `ROUTE_CAPABILITIES[route].wholeRange` and `acceptsWholeRange(query)`
  (calendar users only, no custom ratios) decide where it is sent.
  Rationale: a chart that formats buckets can never receive "none" by accident; the type checker
  found every place that had to decide.
  Date: 2026-11-06
- Decision: The Visitors column goes first in the Top, Country, Device, Browser and OS views and
  is absent from Entry and Exit.
  Rationale: Dataflare ranks by visitors, and the share bar should show people; kansoku's custom
  route does not take `entry_page` or `exit_page` (sessions and acquisition only).
  Date: 2026-11-06
- Decision: Bounce rate and session length over a period are weighted by sessions per bucket
  (`weightedReduce`), not averaged per bucket.
  Rationale: a bucket's rate is bounced/sessions, so Σ(rate·sessions)/Σsessions is the exact
  rate over the period; a plain average gives a quiet day the weight of a busy one.
  Date: 2026-11-06
- Decision: A figure whose population cannot honour an active report filter shows "Not
  available with this filter" and why, instead of a number.
  Rationale: kansoku filters each event by its own request but each session by its first page;
  a channel filter on page views would select only landing pages and look like a real answer.
  Date: 2026-11-06
- Decision: The report's state (period, previous period, grain, filters) is resolved once in
  the layout and shared through `ReportProvider`/`useReport()` in
  `apps/web/src/features/reports/report-context.tsx`, which is why `HeadlineStrip` takes only
  `{ figures }`. `today` is computed in the layout route's `beforeLoad`, so the tabs' loaders
  receive it in their context and the layout returns it from its loader for the page.
  `prefetchFigures` prefetches both periods, so the deltas are in the server HTML too.
  Rationale: one value for the whole page keeps the server's prefetch and the browser's query
  keys identical, and every later tab and figure reuses it without threading props.
  Date: 2026-11-06
- Decision: The Daily visitors figure always queries at `day` grain, even when the page is drawn
  by week (periods over 92 days).
  Rationale: its headline is a daily average; weekly unique counts would average to a weekly
  figure under a "daily" title.
  Date: 2026-11-06
- Decision: The `StatTile` cases for `statHeadline` live in `packages/charts/src/stat-tile.test.tsx`
  rather than `reduce.test.ts`.
  Rationale: they render JSX, which a `.ts` file cannot hold.
  Date: 2026-11-06
- Decision: `useOpenInExplorer()` takes an optional fourth argument of extra metric-tab state
  (for example `{ compare: true }`), which the main chart uses to open the explorer with the
  same comparison.
  Rationale: the plan asks for `compare=true` in the opened tab's URL, and the hook previously
  accepted only a query and a chart kind.
  Date: 2026-11-06
- Decision: `RankedTable`'s `rowHref` is `(value: string | null) => string`, a path rendered as
  the React Aria row's `href`, not TanStack Router `LinkProps`; EP-20 builds the path (for
  example with `router.buildLocation(links.reportSegment(...)).href`).
  Rationale: `@kansoku-ui/charts` does not depend on the router, and React Aria links already
  navigate through it via the `RouterProvider` in `apps/web/src/routes/__root.tsx`; a row link
  also makes the whole row the target.
  Date: 2026-11-06
- Decision: The share bar is drawn behind each row's label (the dimension value), sized by the
  first numeric column's share of its largest value, rather than inside the first numeric cell.
  Rationale: in the narrow, right-aligned number cell the bar was a few pixels wide and spilled
  into the padding (see the first `ranked-table-sources` screenshots); behind the label it reads
  as a ranked list.
  Date: 2026-11-06


## Outcomes & Retrospective

2026-11-06, M1 to M3 complete. `/reports` is in the rail; its Web tab shows six server-rendered
headline tiles with deltas (Daily visitors, Page views, Sessions, Bounce rate, Session length,
Views per session), a main chart of visitors, page views or sessions with the previous period
dashed behind it, and Pages (Top, Entry, Exit), Locations and Devices (Device, Browser, OS)
ranked tables. The period and report filters live in the URL; every figure honours only the
filters its population can (ADR-9) and says so otherwise; rates over a period are exact
(`weightedReduce`, `weightedReduceByGroup`). Every tile, the chart and every panel open their
query in the explorer. The shared pieces EP-19 and EP-20 build on exist under the names in
Interfaces and Dependencies, with one change: `RankedTable.rowHref` returns a path string
(Decision Log; EP-20's interface line was corrected to match).

What remains: M4 is gated on `mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-4`
(still `proposed`); the new real-session step for `/reports` has not yet been run against a real
kansoku and belongs to the MasterPlan's release gate.

2026-11-06, M4 complete. Kansoku delivered IR-4 the same day; the Visitors tile now counts each
person once over the period, every Web-tab table except Entry and Exit has a Visitors column,
and the whole range is part of the query model (`QueryGrain`), the fake and the explorer. Only
the real-session comparison remains, at the MasterPlan's release gate.

Friction recorded under M4: FRIC-4 (the Start dev server replays a closed page's aborted request
as an error on the next page) — worked around in the Playwright dev server and the console
fixture; left `logged`, since the root cause in the dev server is not established.

Lessons. Read the page, not only the tests: the first screenshots showed tile titles colliding
with the explorer button, a daily average with stray decimals, and a share bar that rendered
nothing, none of which a test caught. The last was a missing Tailwind source for the chart
package, now recorded in ADR-6.

Friction recorded under this plan: FRIC-3 (Tailwind does not scan the chart package) —
resolved: `packages/ui/src/styles/globals.css` lists `packages/charts/src`, and ADR-6 states the
rule.


## Context and Orientation

**The repository.** kansoku-ui is a Bun workspace. `apps/web` is a TanStack Start application
(React, file-based routes in `apps/web/src/routes/`, server functions, TanStack Query). The
server of that application is the only caller of kansoku: the browser calls typed server
functions in `apps/web/src/server/kansoku.ts`, which call kansoku with a service token held on
the server. `packages/api` (`@kansoku-ui/api`) holds the query model and wire schemas,
`packages/charts` (`@kansoku-ui/charts`) holds every chart and table that draws a kansoku answer,
`packages/ui` (`@kansoku-ui/ui`) holds the React Aria based components (`card`, `table`,
`tabs`, `toggle-group`, `select`, `badge`, `button`, `skeleton`, `tooltip`, …), and
`packages/testing` holds a deterministic **fake kansoku**: a small HTTP server that answers
every metric route with made-up but stable numbers, which development and all automated tests
use instead of a real kansoku.

**Kansoku answers.** Every metric route of kansoku (`GET /metrics/<route>`) answers with a
`MetricResult`, `{metric, points: [{bucket, group, value}]}`. `bucket` is a date or datetime
string for a time bucket, or `null`; `group` maps grouping-dimension names to string values
(or `null`); `value` is one number. A query has a half-open UTC date range `from`..`to`, an
optional `timeGrain` (`hour`, `day`, `week`, `month`; default `day`), up to two `groupBy`
dimensions and AND-ed filters. The model is `MetricQuery` in `packages/api/src/query/model.ts`.
The routes this plan uses, as kansoku's guide `../kansoku/docs/guides/query-metrics.md`
defines them:

- `page-views`: page-view events per bucket. Additive: buckets can be summed.
- `sessions` with `measure=count`, `bounce_rate` (a fraction 0..1) or
  `average_duration_seconds`. Each **session** (a visit: the producer-supplied session id within
  one source service) is counted once, in the bucket of its first event, and its attributes
  (channel, entry page, device, …) come from its first page view. Counts are additive; the two
  other measures are per-bucket rates.
- `custom` with `events=page_view&aggregation=unique_count`: unique identity-resolved users who
  viewed a page, per bucket. **Not additive**: a user active on three days is in three buckets.
- Dimensions used: `route` (the normalized URL path of the event), `entry_page` and `exit_page`
  (first and last page of a session; sessions route only), `country_code` (`null` unless the
  kansoku operator enabled the GeoIP lookup), `device_class`, `browser_family`, `os_family`,
  and the acquisition dimensions `channel`, `referrer_host`, `utm_source`, `utm_medium`,
  `utm_campaign`. Their values and rules are in `../kansoku/docs/guides/web-enrichment.md`.

**Filters in kansoku apply differently by route**, and this is the core of this plan's design.
On `sessions` (and `acquisition`), a filter selects whole sessions by their first-touch
attributes. On `page-views`, `users` and `custom`, a filter selects each event by that event's
own attributes. So `channel=organic_search` on sessions means "sessions that arrived from
search", but on page views it means "page views whose own request came from a search engine",
which is only the landing page of such a visit. Device, browser, OS and country are the same on
every event of a visit, so they mean the same thing on both. `route` on page views means "views
of that page"; on sessions kansoku would read it as the first page, which `entry_page` already
says better.

**What exists to reuse.**

- The overview, `apps/web/src/features/overview/` and `apps/web/src/routes/_shell/index.tsx`,
  is the closest model: a route loader that prefetches tile queries on the server with
  `queryClient.prefetchQuery({...metricQuery(connectionId, query), retry: false})` so numbers
  are in the server HTML; `Tile` components that render `StatTile` from `@kansoku-ui/charts`
  with a `comparison` against the previous period; `useOpenInExplorer()` in
  `apps/web/src/features/overview/open-in-explorer.ts`, which opens a `MetricQuery` and a chart
  kind as a new explorer tab; and `RightSidebarContent` from `apps/web/src/shell/right-sidebar.tsx`
  for the explanation in the right sidebar.
- `metricQuery(connectionId, query)` in `apps/web/src/lib/queries.ts` gives the TanStack Query
  options for one kansoku answer; `useConnection()` in `apps/web/src/lib/connection.tsx` gives
  the active connection.
- `rangePresets` and `todayUtc()` in `packages/api/src/query/presets.ts`: named ranges such as
  "Last 30 days", which on a **closed-day** basis end at today (exclusive), i.e. cover only
  complete UTC days. Reports use closed days throughout, like the overview, so that the period
  is the same for every figure.
- `previousPeriod(query)` in `apps/web/src/features/explore/use-metric-result.ts`: the same
  query shifted back by its length.
- `StatTile`, `MetricChart`, `ResultTable`, `ErrorState`, `composeResults`,
  `METRIC_PART_KEY`, `reduceResult` from `@kansoku-ui/charts`. `StatTile`
  (`packages/charts/src/stat-tile.tsx`) computes its headline with `headlineOf` from
  `options.statAggregate` (`sum`, `last`, `average`) and its delta against
  `options.comparison`. `MetricChart` draws a result in a chart kind; with
  `options.comparison` a `line` chart draws the comparison dashed, aligned by bucket position.
  `composeResults(parts, METRIC_PART_KEY)` tags each part's points with its label under the
  reserved group key `@metric`, producing one ordinary `MetricResult`. `reduceResult(result,
  "sum")` collapses each group's buckets to one `bucket: null` point.
- `reductionOf(query)` in `packages/api/src/query/reduction.ts`: the project's rule for how a
  bucketed answer may collapse (sum for additive routes, average otherwise).
- The rail: `apps/web/src/shell/navigation.ts` lists sections (`id`, `title`, `href`, lucide
  `icon`) in rail order; `apps/web/src/lib/links.ts` holds one typed link builder per route.
- Tests: unit tests with Vitest beside the code (`*.test.ts`), browser tests with Playwright in
  `apps/web/e2e/<area>/*.spec.ts`, one Playwright project per area in
  `apps/web/playwright.config.ts`, all against the fake (`apps/web/e2e/shell/fixtures.ts`
  exports `test`, `expect`, `gotoShell`, `resetFake`, `FAKE`). The fake can be told to fail a
  route: `POST ${FAKE}/__fake/fail` with `{routes: ["sessions"]}`.
- `apps/web/e2e/real/session.spec.ts` drives a real kansoku for the release gate.

**ADRs that apply.** [ADR-1](../adr/0001-the-start-server-is-the-only-kansoku-caller.md): all
kansoku calls go through server functions. [ADR-2](../adr/0002-the-shell-owns-layout-sheets-and-the-tab-workspace.md):
pages live in the shell; Reports is an ordinary route whose state is its URL search, not a
tab kind. [ADR-3](../adr/0003-metricchart-is-the-single-chart-boundary.md): screens draw kansoku
answers only through `@kansoku-ui/charts`; absent data stays absent; a reduced number names its
reduction ("daily average"). That is why the ranked table goes into `packages/charts`.
[ADR-5](../adr/0005-a-fake-kansoku-is-the-default-backend-and-a-real-one-gates-releases.md):
tests use the fake; a real session gates the release. [ADR-7](../adr/0007-what-the-ui-deliberately-does-not-do.md):
no kansoku endpoint changes and no persisted dashboards; Reports is a fixed composition.
[ADR-8](../adr/0008-a-chart-may-combine-several-aggregate-answers.md): a presentation may join up
to eight answers in the browser if it says what each shows. Cross-repository:
`mori://shinzui/kansoku/okf/adrs/concepts/ADR-9` (answers are complete or an error, at most
10,000 points per answer).

**Terms.** A *figure* is one number on the page with its trend: a title, a value kind
(`count`, `ratio`, `seconds`), the queries that produce it, and how they combine. A figure's
*population* is what its queries count: `session` (sessions and acquisition routes), `event`
(page-views, custom), or `both` (a figure combining the two). A *report filter* is an equality
on one report dimension, applied to every figure that can honour it.


## Plan of Work

### Milestone 1: the page, its period and filters, and the headline tiles

At the end of this milestone `/reports` exists in the rail and shows six headline tiles for the
selected period, rendered on the server, with a period control and filter chips.

Add the section to `apps/web/src/shell/navigation.ts` after Overview: `{ id: "reports", title:
"Reports", href: "/reports", icon: ChartColumn }` (lucide `ChartColumn`), extend `SectionId`,
and add `reports: (search?) => ({ to: "/reports", search })` to `apps/web/src/lib/links.ts`.

Create `apps/web/src/features/reports/` and in it:

`search.ts` defines the report search model with zod and exports `reportSearchSchema`,
`ReportSearch` and helpers. Fields: `from` and `to` (optional `YYYY-MM-DD` strings; absent
means the default period, the last 30 closed days); `filter` (optional array of
`{dimension: ReportDimension, value: string | null}`, at most 8, AND-ed; `null` means "not
set" and becomes kansoku's `unset` operator, any string becomes `eq`). TanStack Router
serializes arrays and objects in search params as JSON, which is why the example URL above
carries URL-encoded JSON. `resolvePeriod(search, today)` returns `{current, previous}` as
`{from, to}` `CalendarDate` pairs: the current period from the search or the default, clamped so
that `to` is at most today and the length is 1..366 days, and the previous period of the same
length just before it. A search with an invalid date or range falls back to the default period
and the page says so in a muted line. `grainFor(period)` returns `day` when the period is at
most 92 days and `week` otherwise. `REPORT_DIMENSIONS` maps each report dimension to its label
and its *kind*: `acquisition` for `channel`, `referrer_host`, `utm_source`, `utm_medium`,
`utm_campaign` and `entry_page`; `visit` for `country_code`, `device_class`, `browser_family`
and `os_family`; `page` for `route`. `valueLabel(dimension, value)` gives a readable value:
`null` → "Unknown" (or "None" for `referrer_host` and the UTM dimensions), channel values →
"Organic search", "Paid search", "Paid social", "Organic social", "Email", "Referral", "Other
campaign", "Other", "Direct", anything unrecognised → the raw value.

`scope.ts` defines the filter-scope rule. `type Population = "session" | "event" | "both"`.
`honours(population, dimension)` is true for `visit` dimensions on every population, for
`acquisition` dimensions only on `session`, and for `page` dimensions only on `event`.
`applyFilters(population, filters)` returns `{filters: FilterGroup[], blocked: ReportFilter[]}`:
the kansoku filter groups for the honoured filters (one group per filter, `eq` or `unset`, the
shape in `packages/api/src/query/filters.ts`) and the filters the population cannot honour.
Unit-test both with every dimension kind and population.

`figures.ts` defines the figure model:

```typescript
export interface ReportFigure {
  id: string
  title: string
  valueKind: ValueKind
  population: Population
  /** At most eight queries (ADR-8), for one period and the already-applied filters. */
  queries: (period: Period, filters: FilterGroup[], grain: TimeGrain) => MetricQuery[]
  /** The series drawn in the sparkline and the exact headline over the period. */
  combine: (results: MetricResult[]) => { series: MetricResult; headline: number | null }
  /** The query and chart kind "Open in explorer" opens. */
  explore: (period: Period, filters: FilterGroup[], grain: TimeGrain) => MetricQuery
  /** Shown under the title, for example "daily average". */
  note?: string
}
```

and `WEB_FIGURES`, the six headline figures:

- `visitors`, "Daily visitors", `count`, population `event`: one query, custom
  `events: ["page_view"]`, `aggregation: "unique_count"`; headline is the mean of the buckets;
  note "daily average".
- `page-views`, "Page views", `count`, `event`: page-views; headline is the sum.
- `sessions`, "Sessions", `count`, `session`: sessions `measure: "count"`; sum.
- `bounce-rate`, "Bounce rate", `ratio`, `session`: two queries, sessions `bounce_rate` and
  sessions `count`; series is the bounce-rate answer; headline is
  `weightedReduce(rate, count)`.
- `session-length`, "Session length", `seconds`, `session`: sessions
  `average_duration_seconds` and `count`; weighted the same way.
- `views-per-session`, "Views per session", `count` shown with one decimal, population `both`:
  page-views and sessions count; series is page views divided by sessions per bucket (a bucket
  with zero sessions is absent, not zero); headline is total page views over total sessions.

Add `weightedReduce(rate: MetricResult, weight: MetricResult): number | null` to
`packages/charts/src/transform/reduce.ts` (exported through the package index): it joins the two
answers on bucket and group, returns Σ(rate·weight)/Σweight over the joined points, and `null`
when Σweight is zero. Add `statHeadline?: { current: number | null; previous: number | null }`
to `ChartOptions` in `packages/charts/src/options.ts`; when present, `StatTile` uses it for its
headline and delta instead of `headlineOf`, so a tile can show an exact combined number while
still drawing its series as the sparkline. Unit-test both in `packages/charts`.

`headline-strip.tsx` renders a list of figures as tiles in a responsive grid (`grid-cols-2
md:grid-cols-3 xl:grid-cols-6`). For each figure it runs `applyFilters(figure.population,
filters)`; if anything is blocked, the tile shows the title and "Not available with a
<Dimension> filter" with a tooltip explaining that kansoku filters this number by each event's
own request (or by the visit's first page), and no number. Otherwise it runs the figure's
queries for the current and previous periods with `useQueries` over `metricQuery`, combines each,
and renders `StatTile` with `statHeadline: {current, previous}`, `comparison: {result:
previousSeries, label: "previous period"}`, the figure's value kind and an `ariaLabel`. A
failing query shows `ErrorState` in the tile's footprint (as the overview does) and the other
tiles still render. Each tile has the overview's "Open in explorer" icon button
(`aria-label="Open <title> in explorer"`) calling `useOpenInExplorer()` with `figure.explore(...)`
and kind `line`. Give each tile `data-testid="report-tile-<id>"` and the blocked state
`data-testid="report-tile-blocked"`.

`period-control.tsx` is a `Select` of the presets "Last 7 days", "Last 14 days", "Last 30 days",
"Last 90 days" and "Last month" computed with `rangePresets` on a closed-day basis; choosing one
navigates to the same route with new `from`/`to` (other search fields kept). When the URL holds a
range that matches no preset, the select shows "Custom" and the range in words
(`formatDateRange` in `apps/web/src/lib/format.ts`).

`filter-chips.tsx` renders one removable chip per report filter ("Channel: Organic search ×").
Removing navigates without that filter. Nothing in this plan adds filters except the URL; the
Marketing plan adds "Filter all reports".

`reports-layout.tsx` renders the page header (title "Reports", a one-sentence description per
tab, the period control), a tab bar of links (only "Web" in this plan; the Marketing plan adds
"Marketing"; use `Link` components styled with the `tabs` look so each tab is a URL), the
filter chips, and the active tab's content through an outlet. It also fills the right sidebar
with `RightSidebarContent`: what each headline means (visitors are unique users who viewed a
page, counted per day until kansoku can count them over a period; sessions start in the period;
bounce means one page view and no engagement event; all days are complete UTC days) and how
filters apply.

Routes: `apps/web/src/routes/_shell/reports.tsx` (layout route: validates search with
`reportSearchSchema`, sets `Cache-Control: private, no-store` as the overview does, renders
`ReportsLayout`) and `apps/web/src/routes/_shell/reports/index.tsx` (the Web tab). The Web tab's
loader computes `today` with `todayUtc()`, resolves the period, and prefetches every headline
query for the current period on the server exactly as `apps/web/src/routes/_shell/index.tsx`
does, so that the numbers are in the server HTML; it returns `today` so the component builds
identical query keys. `web-tab.tsx` renders `HeadlineStrip` with `WEB_FIGURES`.

Write the ADR for the filter-scope rule now, because EP-19 and EP-20 depend on it. Follow
`agents/skills/exec-plan/ADR.md`: get the next handle with
`okf id next docs/adr --profile docs/adr/profile.dhall ADR`, create
`docs/adr/<NNNN>-report-filters-apply-only-where-kansoku-honours-them.md` with the profile's
frontmatter (copy the shape of `docs/adr/0008-a-chart-may-combine-several-aggregate-answers.md`),
add it to `docs/adr/index.md` and `docs/adr/log.md`, and validate. The decision: report filters
are equalities on report dimensions; each figure declares its population; a figure applies only
the filters its population honours (the table above), and a figure that cannot honour an active
filter says so instead of showing a number; exact rates over a period are weighted by sessions.
Note in the ADR that `mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-9`
(session-scoped dimensions) would let event figures honour acquisition filters, and that
`docs/plans/20-build-the-marketing-tab-and-the-segment-drill-down-page.md` adopts it in a gated
milestone that updates this ADR.

Acceptance for M1: `/reports` is in the rail and highlighted when open; the six tiles render
with values and deltas, and their values are in the HTML returned by
`curl -s http://localhost:3000/reports`; choosing a preset changes the URL and the numbers; with
a `channel` filter the Sessions, Bounce rate and Session length tiles show numbers while Daily
visitors, Page views and Views per session show the blocked state; with a `device_class`
filter all six show numbers; a failing `sessions` route shows the problem code in the three
session tiles while the others render; unit tests for `search.ts`, `scope.ts`, `weightedReduce`
and `statHeadline` pass.

### Milestone 2: the main chart

Add `main-chart.tsx`: a card with a three-way toggle (`ToggleGroup` from `@kansoku-ui/ui`) of
"Visitors", "Page views" and "Sessions" (the `visitors`, `page-views` and `sessions` figures'
first query), mirrored to the URL as the optional search field `measure` (`visitors` default,
`page-views`, `sessions`; add it to `reportSearchSchema`). It draws `MetricChart` kind `line`
with the current period's answer at the period's grain, `options.comparison` set to the
previous period's answer labelled "previous period", `fillMissing: "zero"`, and a subtitle
"<total or daily average> in this period · <same> the period before". It honours filters
through the same scope rule and shows the blocked state when the chosen measure cannot honour
them. "Open in explorer" opens the query with kind `line` and the explorer's `compare: true`
search flag (see `apps/web/src/features/explore/search.ts`), so the explorer shows the same
comparison.

Acceptance for M2: the chart renders an SVG with two series (`svg.ts-chart`), switching the
toggle changes `measure` in the URL and the chart, and the explorer tab it opens has
`compare=true` in its URL.

### Milestone 3: the ranked table and the Web tab's tables

Add `packages/charts/src/ranked-table.tsx`, exported as `RankedTable`. Its input is a composed
answer, `composeResults(parts, METRIC_PART_KEY)`, where every part has been reduced to one point
per group (`bucket: null`) and is grouped by the same single dimension; each part becomes a
column whose header is the part's label. Props: `result`, `dimension` (the grouping key),
`columns: {label: string; valueKind: ValueKind}[]` in display order, `valueLabel(value)` for the
first column, `limit` (default 8) with a "Show all" button that shows up to 100 rows,
`rowHref?: (value: string | null) => string` (a path, rendered as the React Aria row's `href`
so the whole row navigates through the app router; the Marketing plan supplies it), an optional
`valueHeader` for the first column's header, and `ariaLabel`. Rows sort by the first column descending; a
value absent from a part shows "—" (ADR-3: absent stays absent). Each row's label carries a share bar: a background bar whose width is the row's first-column
value divided by that column's maximum, drawn with CSS in the table cell (no chart library). Rows use `data-testid="ranked-row"`. Unit-test
sorting, absent values, the limit and the share width, and add one screenshot scenario per theme
to `apps/web/e2e/charts/gallery.spec.ts` with its fixtures.

Add `apps/web/src/features/reports/breakdowns.ts`: a *breakdown* is a title, an icon, and one
or more views (the panel's own small toggle), each with a dimension and a list of columns; each
column is a label, a value kind, a population, and the queries for a period and filters, grouped
by the view's dimension at grain `month` (few buckets, well under kansoku's 10,000-point limit)
and reduced over the period: `reduceResult(answer, "sum")` for counts, and for bounce rate the
per-group weighted reduction (add `weightedReduceByGroup(rate, weight): MetricResult` beside
`weightedReduce`). A column whose population cannot honour the active filters is left out of
the table, and the panel's subtitle names it ("Page views not shown: not available with a
Channel filter"). The Web tab's breakdowns:

- **Pages**: view "Top" grouped by `route` (Page views); "Entry" grouped by `entry_page`
  (Sessions, Bounce rate); "Exit" grouped by `exit_page` (Sessions).
- **Locations**: `country_code` (Sessions, Page views). When every value is `null`, show "No
  country data: the kansoku operator has not enabled the country lookup" instead of one
  "Unknown" row.
- **Devices**: views "Device" (`device_class`), "Browser" (`browser_family`), "OS"
  (`os_family`), each with Sessions and Page views.

`breakdown-panel.tsx` renders a card with the title, the view toggle, `RankedTable`, an "Open
in explorer" button (the first column's query, kind `bar`), and `ErrorState` when a part fails.
The Web tab shows the three panels in a `grid-cols-1 xl:grid-cols-3` row below the main chart.

Extend `apps/web/e2e/real/session.spec.ts` with a step that opens `/reports`, waits for
`networkidle`, takes a screenshot when `SHOTS` is set, and reports each tile's text as the
overview step does.

Acceptance for M3: the three panels render rows for the fake's vocabulary; "Entry" shows a
Bounce rate column formatted as a percentage; "Show all" reveals more rows; a `channel` filter
removes the Page views column with an explanation; the gallery screenshots pass in both themes;
`bun run check` and `bun run test` pass.

### Milestone 4 (gated on IR-4): exact visitors

Do not start until `../kansoku/docs/improvement-requests/count-unique-users-over-a-whole-range.md`
says `status: implemented` (or kansoku's query guide documents the whole-range grain) on a
kansoku commit you can run. First read the guide to learn the parameter kansoku chose; the
request suggested `timeGrain=none` with `bucket: null` points. Then: refresh the vendored
contracts (`bun run --filter @kansoku-ui/testing refresh-contracts`); add the grain to
`TimeGrain` handling in `packages/api` (`model.ts` capabilities for `users`, `custom`,
`acquisition`, and `search.ts`), keeping it out of the explorer's grain picker unless the route
supports it; teach the fake (`packages/testing/src/fake/metrics/series.ts`, `custom.ts`, and the
query parser in `packages/testing/src/fake/query.ts`) to answer it with one point per group whose
value is below the sum of the daily values (a plausible distinct count); change the `visitors`
figure to headline the whole-range answer, titled "Visitors", keeping the daily answer as its
sparkline; and add a "Visitors" column (custom `unique_count` of `page_view` at the whole-range
grain) to every Web-tab breakdown whose dimension kansoku accepts there. Update this plan's
Decision Log, the MasterPlan's Progress, and the right-sidebar text.

Acceptance for M4: the Visitors tile's value is in the server HTML and is at most the sum of the
daily values; each table has a Visitors column; the real-session check agrees with a direct
`curl` of the whole-range query.


## Concrete Steps

From the repository root, `/Users/shinzui/Keikaku/bokuno/kansoku-project/kansoku-ui`:

```bash
bun install
bun run fake            # the fake kansoku, in its own terminal
bun run dev             # the app on http://localhost:3000, in another terminal
```

The app reads its kansoku connections from the environment; `apps/web/playwright.config.ts`
shows the configuration the tests use against the fake, and `docs/user/deployment.md` documents
the variables. While working:

```bash
bun run test                                   # Vitest, all packages
bun run test:e2e --project reports
bun run check                                  # typecheck, lint, format
```

Add a `reports` project to `apps/web/playwright.config.ts` with `testDir: "e2e/reports"`, like
the `overview` project, and put this plan's browser tests in `apps/web/e2e/reports/web.spec.ts`.

To see the server-rendered numbers:

```bash
curl -s http://localhost:3000/reports | grep -o 'data-testid="stat-value"' | wc -l
```

Expected: `6` once M1 is done.

Commit at each accepted milestone with the trailers:

```text
feat(reports): add the Reports page with its headline tiles

MasterPlan: docs/masterplans/3-build-the-reports-page.md
ExecPlan: docs/plans/18-build-the-reports-page-and-its-web-tab.md
Intention: intention_01m6qe47bnetnv1vk9e30w358x
```


## Validation and Acceptance

Browser tests in `apps/web/e2e/reports/web.spec.ts`, against the fake, each starting with
`resetFake(page)`:

- The six tile titles and `data-testid="stat-value"` are in the HTML of `GET /reports`.
- Every tile shows a value and a delta containing "previous period"; Bounce rate contains `%`.
- Choosing "Last 7 days" puts `from` and `to` seven days apart in the URL and changes the
  Page views value.
- With `filter=[{"dimension":"channel","value":"organic_search"}]`, the Sessions tile has a
  value and the Page views tile has `data-testid="report-tile-blocked"` mentioning "Channel";
  the chip "Channel: Organic search" is visible and removing it removes the filter from the URL.
- With `filter=[{"dimension":"device_class","value":"mobile"}]`, all six tiles have values.
- After `POST ${FAKE}/__fake/fail {routes: ["sessions"]}`, the Sessions tile shows
  `query_resource_limit` and the Page views tile still has a value.
- The Page views tile's "Open in explorer" opens `/explore/<id>` with `route=page-views`.
- The main chart has `svg.ts-chart`; switching to "Sessions" sets `measure=sessions`.
- The Pages panel lists rows; its "Entry" view shows a Bounce rate column with `%`; "Show all"
  increases the row count; with a channel filter the Top view says Page views are not shown.

Unit tests: `apps/web/src/features/reports/search.test.ts`, `scope.test.ts`,
`figures.test.ts` (combine functions on hand-made results, including a zero-session bucket),
and `packages/charts/src/transform/reduce.test.ts` and `ranked-table.test.tsx` additions.

Visual check (ADR-5): open `/reports` in both themes at desktop and phone widths and read it;
the gallery screenshots cover the ranked table.


## Idempotence and Recovery

All changes are additive: a new route, a new feature folder, new exports in `packages/charts`,
and one optional field in `ChartOptions`. Re-running tests and the dev servers is safe. If the
route tree is stale after adding files, `bun run dev` regenerates
`apps/web/src/routeTree.gen.ts`. The ADR handle comes from `okf id next`; if validation fails,
fix the frontmatter and re-run it rather than choosing another number.


## Interfaces and Dependencies

No new dependencies. Interfaces this plan defines for the other children of the MasterPlan,
which must keep these names:

- `apps/web/src/features/reports/search.ts`: `reportSearchSchema`, `ReportSearch`,
  `ReportFilter`, `ReportDimension`, `REPORT_DIMENSIONS`, `resolvePeriod`, `grainFor`,
  `valueLabel`.
- `apps/web/src/features/reports/scope.ts`: `Population`, `honours`, `applyFilters`.
- `apps/web/src/features/reports/figures.ts`: `ReportFigure`, `WEB_FIGURES`;
  `headline-strip.tsx`: `HeadlineStrip({ figures })`.
- `apps/web/src/features/reports/breakdowns.ts` and `breakdown-panel.tsx`: `Breakdown`,
  `BreakdownPanel({ breakdown })`.
- `apps/web/src/features/reports/reports-layout.tsx`: the tab list, to which the Marketing plan
  adds an entry.
- `@kansoku-ui/charts`: `RankedTable` (with the optional `rowHref`), `weightedReduce`,
  `weightedReduceByGroup`, and `ChartOptions.statHeadline`.
- `apps/web/src/lib/links.ts`: `links.reports`.

Prerequisites: none; this plan has no hard dependency. Its M4 depends on kansoku implementing
`mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-4`.
