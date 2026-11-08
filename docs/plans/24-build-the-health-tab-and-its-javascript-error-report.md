---
id: 24
slug: build-the-health-tab-and-its-javascript-error-report
title: "Build the Health tab and its JavaScript error report"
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
      at: 2026-11-08T05:51:27Z
      mode: "implement"
      note: "M1-M3 implemented; M4 and M5 remain gated"
---

# Build the Health tab and its JavaScript error report

This ExecPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.
Record friction met while implementing in the friction-log bundle as it occurs (see FRICTION.md).


## Purpose / Big Picture

After this plan, the Reports page has a third tab, **Health**, at `/reports/health`, that answers
"is the site broken?". It shows how many JavaScript errors visitors' browsers reported in the
period and how that compares with the period before, how many people saw at least one error and
what share of all visitors that is, the errors per day (or week) as a bar chart, the pages where
errors happen, and the most frequent errors by their message or by their type. Every number honours
the report's period and filters as the Web tab's do, and every tile, chart and table opens its
query in the explorer. When kansoku has no error events at all for the period and the one before,
the tab says that capture may be switched off and how a site switches it on, instead of a row of
zeros.

The plan also protects the Web tab from the data the Health tab reads. Kansoku currently counts
error and web-vital events as visitor engagement, so a site that turns on the browser SDK's error
or vital capture loses most of its bounces overnight. Until kansoku changes that rule
(`mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-13`), the Web tab, the Marketing tab
and segment pages say so beside their bounce-rate and session-length figures whenever the period
contains such events.

Two milestones wait on kansoku. When IR-13 lands, that warning goes away. When
`mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-14` lands (counting the sessions that
contain an event), the tab gains a **Sessions with an error** tile ("1.5% · 61 of 3,980
sessions").

To see it working: start the fake kansoku and the app, open `/reports`, click the **Health** tab,
read the four tiles, the "Errors over time" chart, the "Where errors happen" and "Top errors"
tables, switch "Top errors" to **Type**, click the `/pricing` row and arrive on its segment page
with a "Back to Health" link. Then open `/reports/health?from=2025-06-01&to=2025-07-01`, a period
before the fake's error data begins, and read the "capture may be off" explanation.


## Progress

- [x] M1: the Health tab exists at `/reports/health` as the third tab, keeps the period and filters
  when switching tabs, is the tab a segment page opened from it returns to, and draws the
  explanation for a period without error data; the fake answers `client_error` queries with error
  vocabulary and zero before its data begins. Done 2026-11-08: the fake's `diagnostic events`
  cases pass (111 in `packages/testing`), `e2e/reports/health.spec.ts`'s two tab tests pass, and
  `segment.test.ts` parses `tab=health`. The "no data" explanation is drawn by M2's
  `ErrorReport`, since it is decided from the Errors figure's answers.
- [x] M2: the error report: four headline tiles (Errors, People affected, Share of visitors,
  Errors per person), the "Errors over time" bar chart, and the "Where errors happen" and "Top
  errors" tables, all honouring report filters, prefetched on the server and opening in the
  explorer; ADR-7 lists the tab's exclusions. Done 2026-11-08: `health/errors.test.ts` (6) and
  `e2e/reports/health.spec.ts` (6) pass; screenshots of the tab, its empty period and a phone
  width read in both themes; `apps/web/e2e/real/session.spec.ts` gains a Health step.
- [x] M3: the engagement notice on the Web tab, the Marketing tab and segment pages, shown only
  when the period or the one before contains `client_error` or `web_vital` events. Done
  2026-11-08: `health/engagement-notice.test.ts` and the new case in `e2e/reports/web.spec.ts`
  pass; the `reports` project runs 57 of 58 (see Surprises for the one date-dependent failure).
- [x] M4 (gated on IR-13): the engagement notice is removed, or narrowed to the periods kansoku
  still classifies under the old rule. Done 2026-11-08: removed outright, since kansoku rebuilds
  every retained session (see Surprises). `bun run test` passes 713; the `reports` browser
  project runs 62 of 63, the one failure being the date-dependent segment test below.
- [x] M5 (gated on IR-14): `packages/api` and the fake select sessions by a contained event, and the
  Health tab shows "Sessions with an error". Done 2026-11-08 against the fake: `bun run test` passes
  720 and the browser suite passes 314 of 315, the one failure being the date-dependent segment test. Comparing the tile with a direct query is the
  MasterPlan's release gate, which has not run.


## Surprises & Discoveries

- 2026-11-08 (planning): kansoku's `/metrics/events` route does not accept the session-scoped
  dimensions (`session:channel`, …) that `scopeQuery` sends for a source filter
  (`ROUTE_CAPABILITIES.events` in `packages/api/src/query/model.ts` has no `sessionDimensions`).
  An error count on `/metrics/events` under a channel filter would count only errors whose own
  event carries that channel, which is almost none. Every error figure therefore counts through
  `/metrics/custom`, which accepts them; see Decision Log.
- 2026-11-08: kansoku declares `is_bot` as its one Boolean dimension and rejects a string operand
  ("filter operand does not match the declared dimension type",
  `kansoku-core/src/Kansoku/Metrics/Query/Filter.hs`). `NOT_BOT` is therefore
  `{dimension: "is_bot", op: "eq", value: false}`, sent as JSON `false`; the fake accepts both.
- 2026-11-08: the fake's first error data drew each grain and aggregation from its own seeded
  level, so a page could show 129 errors and 0 people. `rarePoints` in
  `packages/testing/src/fake/metrics/custom.ts` now builds every `client_error` count from one
  daily series (weeks, months and the whole range are sums of its days) and makes a bucket's
  people a share of its errors, at least one for any error. A fake test asserts both.
- 2026-11-08: `RankedTable` already clipped a long label with `truncate` but dropped the text; its
  label cell now carries the full label as a `title` (`packages/charts/src/ranked-table.tsx`).
- 2026-11-08: `e2e/reports/segment.spec.ts`'s "a page row opens a page segment" fails on
  2026-11-08 with or without this plan's changes: it clicks `/pricing` in the Web tab's Pages
  table, whose top eight rows the fake seeds from the default period, so the row falls out of
  the table as the date moves. The page-view queries it reads are untouched by this plan.
- 2026-11-08 (M4): IR-13 is `completed` (kansoku `4875fcc`, its plan 65; the request's
  `completedAt` is 2026-11-08T06:55:25Z). This plan's earlier note that plans 65 and 66 had not
  started was wrong for 65. kansoku now classifies `client_error` and `web_vital` as
  non-engagement for every stored version, and migration `0026_diagnostic_session_engagement`
  rebuilds every retained session under a maintenance fence (`docs/guides/query-metrics.md` in
  `mori://shinzui/kansoku`, the `measure=bounce_rate` paragraph; artifact-level URI pending), so no period
  keeps the old rule and no cut-over date is needed. Observed session duration still runs to the
  last event, diagnostics included; kansoku treats that as intended, and the Explanation says so.
- 2026-11-08 (M5): IR-14 is `completed` (kansoku `cb4ea4a` and `20a7223`, its plan 66), with the
  `containsEvent` parameter this plan assumed: 1 to 20 raw names, any-of, `invalid_contains_event`
  for a bad list, and `unsupported_query_parameter` on other routes. It selects whole sessions, so
  an error after the period's end can select a session that started inside it. Sessions already
  exclude any session with a bot event, so the tile carries no `NOT_BOT`.
- 2026-11-08: the errors chart is the `column` kind (bars over time); `bar` in this chart package
  is the ranked horizontal kind.


## Decision Log

- Decision: Count errors and the people who saw them through `/metrics/custom`
  (`events=client_error`, `aggregation=count` or `unique_count`), not through `/metrics/events` and
  `/metrics/users` as kansoku's site-health recipes do.
  Rationale: the figures are the `event` population of
  [ADR-9](../adr/0009-report-filters-apply-only-where-kansoku-honours-them.md), which honours a
  source filter only through session-scoped dimensions, and `/metrics/events` rejects those.
  `/metrics/custom` accepts them, its `count` deduplicates event IDs exactly as `/metrics/events`
  does, its `unique_count` counts the same resolved subjects as `/metrics/users`, and its `events`
  list establishes the property scope that `prop:message` and `prop:type` grouping need. One route
  for every error number also keeps one bot policy. This departs from the MasterPlan's mention of
  `/metrics/users` for the people tile.
  Date: 2026-11-08
- Decision: Every error query, and the visitors denominator of the share tile, carries the filter
  `is_bot:eq:false`.
  Rationale: kansoku's recipe warns that `/metrics/users` excludes bots by default while error
  counts do not, and says to filter both with `is_bot:eq:false` to exclude bots consistently
  (`../kansoku/docs/guides/send-events.md`, "Site-health query recipes"). Bots that run scripts
  report errors a person never saw.
  Date: 2026-11-08
- Decision: The Health tab shows four tiles in M2: Errors, People affected, Share of visitors
  affected, and Errors per person affected.
  Rationale: Dataflare's strip has Errors, Sessions with an error and Visitors affected; until
  IR-14 the share of visitors stands in for the sessions share, and errors per person tells one
  noisy browser (many errors, one person) from a widespread fault (about one error each). A
  per-page-view rate was rejected: it mixes an event population with page views and reads as a
  performance number.
  Date: 2026-11-08
- Decision: When IR-14 lands, "Sessions with an error" replaces the share-of-visitors tile; People
  affected and Errors per person stay.
  Rationale: the strip stays at four tiles, and the sessions share is the figure the visitors share
  stood in for.
  Date: 2026-11-08
- Decision: Detect the engagement problem with two whole-range, unfiltered `/metrics/custom` counts
  of `client_error` and `web_vital` (this period and the one before), not with a per-day series.
  Rationale: one point per period is the cheapest answer kansoku gives; the same two queries are
  cached and shared by every Reports page; and the notice is about the whole data set, since
  engagement changes bounce for every filter.
  Date: 2026-11-08
- Decision: The explorer shows a session selection in its result label ("Sessions · containing
  client_error") and keeps it when metrics are compared, but M5 adds no control for editing it.
  Rationale: a tile's "Open in explorer" must not arrive at a number labelled plain "Sessions".
  An editor for the list is a separate feature no report needs.
  Date: 2026-11-08
- Decision: M4 deletes `EngagementNotice`, its query and its test outright rather than narrowing
  it to a cut-over date, and replaces the Explanation's warning with the new rule (diagnostics are
  not engagement; session length still spans them).
  Rationale: kansoku's IR-13 resolution reclassifies retained sessions through a fenced rebuild
  (AC-3), so every period kansoku answers uses the new rule. An operator who has not applied the
  migration runs an unsupported mismatched binary, which a notice in this UI cannot detect.
  Date: 2026-11-08


## Outcomes & Retrospective

2026-11-08, ungated milestones complete. `/reports/health` is the third report tab. Its error
report shows Errors, People affected, Share of visitors and Errors per person, errors over time as
bars, "Where errors happen" (rows open a segment page that returns to Health) and "Top errors" by
message or type. Every query counts `client_error` through `/metrics/custom` with `NOT_BOT`,
honours page, device and source filters, and is prefetched on the server. A period without error
data explains how to turn on capture. The Web tab, the Marketing tab and segment pages warn when
the period or the one before holds diagnostic events, which kansoku counts as engagement. ADR-7
lists the tab's exclusions.

2026-11-08, M4: kansoku delivered IR-13 (`4875fcc`), so the engagement notice is gone from the
Web tab, the Marketing tab and segment pages, and the Explanation states the new rule.

2026-11-08, M5: kansoku delivered IR-14 (`cb4ea4a`, `20a7223`). "Sessions with an error" replaces
the share-of-visitors tile, from a selected and a total session count at the report grain; a page
filter blocks it as it does every session figure. `packages/api` carries `containsEvent` with
kansoku's limits, and the fake answers every measure for the selection. All milestones are done;
only the MasterPlan's real-kansoku release gate remains.

For EP-25: `HealthTab` (`apps/web/src/features/reports/health-tab.tsx`) renders `ErrorReport`
and takes further sections after it; `HEALTH_FIGURES` (`health/prefetch.ts`) is
`[...ERROR_FIGURES]` for EP-25 to extend; `NOT_BOT` is exported from `health/errors.ts`; the fake's
`DIAGNOSTICS_SINCE`, `diagnosticEventsOf` and `isDiagnosticOnly` are in
`packages/testing/src/fake/metrics/shared.ts`, and `seriesPoints` takes `absentWhenEmpty` for
answers that have no point without data (percentiles).

No friction entries were recorded.


## Context and Orientation

This repository, kansoku-ui, is the web UI for **kansoku**, a self-hosted analytics service in the
sibling repository `mori://shinzui/kansoku` (checked out at `../kansoku`). The UI is a TanStack
Start application in `apps/web`; its server is the only caller of kansoku. Every kansoku metric
route answers with one shape, a `MetricResult`: `{metric, points: [{bucket, group, value}]}`,
where `bucket` is a date (or `null` for a whole-range answer) and `group` maps each grouping
dimension to its value. The typed query model is in `packages/api` (`@kansoku-ui/api`), charts and
tables are in `packages/charts` (`@kansoku-ui/charts`), and a deterministic **fake kansoku** (a
small HTTP server that answers the same routes with seeded, made-up numbers) is in
`packages/testing`. Automated tests run against the fake.

**The Reports page.** `/reports` was built by
`docs/masterplans/3-build-the-reports-page.md` and its plans
`docs/plans/18-build-the-reports-page-and-its-web-tab.md`, `19-…` and `20-…`. Read these files
before starting; this plan reuses their pieces unchanged unless it says otherwise:

- `apps/web/src/routes/_shell/reports.tsx` is the layout route. It validates the report search
  (`reportSearchSchema` in `apps/web/src/features/reports/search.ts`: `from`, `to`, an array of
  `filter` objects `{dimension, value}`, and the Web tab's `measure`) and renders `ReportsLayout`
  (`apps/web/src/features/reports/reports-layout.tsx`), which draws the header, the period control,
  the tab bar from `REPORT_TABS`, the filter chips and, in the right sidebar, `Explanation`, a few
  paragraphs saying what the numbers mean. `REPORT_TABS` is an array of `{id, label, to,
  description}`; its comment says later plans append their tab there.
- Each tab is a child route: `apps/web/src/routes/_shell/reports/index.tsx` (Web) and
  `marketing.tsx` (Marketing). Each loader calls `prefetchHeadlines`
  (`apps/web/src/features/reports/prefetch.ts`) so the headline numbers arrive in the server HTML.
  `prefetchFigures` in `apps/web/src/features/reports/report-context.tsx` prefetches any list of
  figures for both periods.
- `ReportState` (`report-context.tsx`, read with `useReport()`) holds the resolved current and
  previous periods (half-open UTC day ranges `[from, to)`), the chart grain (`day`, or `week` above
  92 days) and the report filters.
- A **figure** is a `ReportFigure` (`apps/web/src/features/reports/figures.ts`): an id, a title, a
  `valueKind` (`count`, `ratio`, `seconds`, `amount`, from `packages/charts/src/format.ts`), a
  `population`, a `queries(period, filters, grain)` function returning at most eight queries, a
  `combine(results)` that turns their answers into the sparkline series, the exact headline and an
  optional caption, and an `explore` query. `HeadlineStrip`
  (`apps/web/src/features/reports/headline-strip.tsx`) draws a row of figures as stat tiles with
  the change against the previous period. `useAnswers(queries)` in the same file fetches several
  queries and returns `{error, data}`.
- A **breakdown** is a `Breakdown` of `BreakdownView`s (`apps/web/src/features/reports/breakdowns.ts`):
  a view groups by one `dimension` and has `columns`, each a `BreakdownColumn` with its own queries
  and `reduce`. `BreakdownPanel` (`breakdown-panel.tsx`) draws one as a `RankedTable` with a view
  toggle; its rows link to the segment page only when the view's dimension is a report dimension
  (`isReportDimension` in `segment.ts`), so a view grouped by `prop:message` already has no row
  links.
- The **segment page** (`/reports/segment`, `segment-page.tsx`, `segment.ts`) is a page about one
  value of a report dimension. Its URL carries `tab`, the tab it returns to, from `REPORT_TAB_IDS =
  ["web", "marketing"]`; `TAB_PATHS` maps a tab to its path, and `SegmentBody` builds the back link
  and "Filter all reports" from it. `links.reports`, `links.reportsMarketing` and
  `links.reportSegment` are in `apps/web/src/lib/links.ts`.
- **Populations and filters.** `apps/web/src/features/reports/scope.ts` decides which report
  filters a figure honours. A figure that counts events (`population: "event"`) honours every report
  dimension; a source filter (channel, referrer, UTM, entry page) reaches it through kansoku's
  **session-scoped dimensions** (`session:channel` and so on: "events of visits whose first page
  came from here"), which `scopeQuery` rewrites a filter into, but only on routes that accept them
  (`acceptsSessionDimensions` in `packages/api/src/query/model.ts`: `page-views`, `users`,
  `custom`). Session figures (`population: "session"`) do not honour a page (`route`) filter and
  show "Not available" instead.

**The data.** Kansoku declares two diagnostic events in its catalog version 5 (already vendored in
`packages/testing/contracts/events.json`). `client_error` v1 has required properties `message` (a
sanitized label of 1–256 characters), `type` (1–128 characters, such as `TypeError` or
`UnhandledRejection`) and `handled` (a Boolean: false for uncaught errors and unhandled promise
rejections). `web_vital` v1 has `metric` (LCP, INP, CLS, FCP or TTFB) and `value`. Both carry the
ordinary web envelope, so `route`, sessions and identities work. The browser SDK `kansoku-js`
(`mori://shinzui/kansoku-ts`, version 0.1.0 and later) sends them only when the site opts in with
`autocapture: { clientErrors: true }` and `autocapture: { webVitals: true }`; read
`../kansoku/docs/guides/send-events.md`, sections "Client errors and web vitals" and "Site-health
query recipes", for the event shapes and kansoku's own queries. That guide also states the problem
M3 handles: "Under current session rules both names count as engagement: automatic collection can
remove bounces and extend observed duration." Kansoku's bounce rule
(`../kansoku/docs/guides/query-metrics.md`, the paragraph on `measure=bounce_rate`) counts a
session as a bounce only when it has one page view and no engagement event, and every event outside
a short list (session_start, page_leave, identify, identify_once, alias, group, experiment_viewed)
is engagement.

**The fake.** `packages/testing/src/fake/metrics/series.ts` answers `/metrics/events`, `users`,
`sessions`, `page-views` and others; `custom.ts` answers `/metrics/custom`; `shared.ts` holds
`VOCABULARY` (the values each grouping dimension takes, for example `prop:plan`), `groupsOf`,
`seriesPoints` and the whole-range reduction. Numbers are seeded by the query's parameters, so
the same query always gets the same answer. The fake does not know event volumes per event name:
`/metrics/custom` with `events=client_error` today answers hundreds to thousands a day, like any
event, and groups `prop:message` by the generic values `alpha`, `beta`, ….

**ADRs.** [ADR-9](../adr/0009-report-filters-apply-only-where-kansoku-honours-them.md) is the rule
above: a figure declares its population, applies only the filters it honours, and says "Not
available" otherwise; rates over a period are exact, never averages of daily rates.
[ADR-8](../adr/0008-a-chart-may-combine-several-aggregate-answers.md) allows a presentation to join
up to eight answers in the browser (the share tile does). [ADR-7](../adr/0007-what-the-ui-deliberately-does-not-do.md)
lists what the UI does not do; M2 adds the Health tab's exclusions to it.
[ADR-5](../adr/0005-a-fake-kansoku-is-the-default-backend-and-a-real-one-gates-releases.md):
tests run against the fake, and a real-kansoku session gates the release.
[ADR-1](../adr/0001-the-start-server-is-the-only-kansoku-caller.md): every query goes through
`metricQuery` in `apps/web/src/lib/queries.ts`. Cross-repository:
`mori://shinzui/kansoku/okf/adrs/concepts/ADR-7` (the two event contracts and their engagement
consequence) and `mori://shinzui/kansoku/okf/adrs/concepts/ADR-13` (whole retained web sessions,
which define bounce).

**Siblings.** `docs/plans/25-show-core-web-vitals-and-the-slowest-pages-on-the-health-tab.md`
adds vitals sections to the tab this plan builds and depends on M1. It relies on the names listed
under Interfaces and Dependencies; do not rename them without updating that plan.
`docs/plans/23-add-percentile-aggregation-to-the-api-package-the-fake-kansoku-and-the-explorer.md`
is independent of this plan.


## Plan of Work


### Milestone 1: the tab and the fake's error data

At the end of this milestone the Health tab exists with the explanation for a period without data,
and the fake can answer error queries plausibly. Nothing here draws a number yet.

In the fake, add a constant `DIAGNOSTICS_SINCE = "2026-01-01"` to
`packages/testing/src/fake/metrics/shared.ts`, documented as the day the fake's site turned on
error and vital capture, and a helper `diagnosticEventsOf(query)` that returns the diagnostic event
names (`client_error`, `web_vital`) a query is about: those in `/metrics/custom`'s `events`
parameter, or in an `event_name` filter with `eq` or `in` on other routes. When a query is about
diagnostic events only, its buckets before `DIAGNOSTICS_SINCE` are zero (and a whole-range answer
counts only buckets on or after it), and its level is that of rare events: a few to a few dozen
errors a day for `count`, somewhat fewer people for `unique_count`, and correspondingly small
whole-range answers. Implement this where `seriesPoints` and `shapedSeries` choose their level, so
grouping, filters and the whole range keep working as they do. Add vocabulary for
`prop:message` (five or six realistic sanitized messages such as `Cannot read properties of
undefined`, `Failed to fetch`, `ResizeObserver loop limit exceeded`, `Script error.`,
`Unexpected token '<'`), `prop:type` (`TypeError`, `ReferenceError`, `SyntaxError`,
`UnhandledRejection`, `Error`) and `prop:handled` (`"false"`, `"true"`). Do not edit
`packages/testing/contracts/events.json`; it already declares both events. Test in
`packages/testing/src/fake/server.test.ts`: a `/metrics/custom?events=client_error&aggregation=count`
answer for a June 2025 range is all zeros, one for the last thirty days is positive and smaller
than the same query for `page_view`, and grouping by `prop:message` returns the new messages.

In the app, add the tab. Append `{id: "health", label: "Health", to: "/reports/health",
description: "Whether the site is broken: JavaScript errors visitors' browsers reported, and on
which pages."}` to `REPORT_TABS` (EP-25 extends the description to speed when it lands). Create
`apps/web/src/routes/_shell/reports/health.tsx`, modelled on `marketing.tsx`, whose loader calls
`prefetchHealth` and whose component is `HealthTab`. Create
`apps/web/src/features/reports/health/prefetch.ts` exporting `prefetchHealth(queryClient,
connectionId, report)`, which prefetches `HEALTH_FIGURES` (an exported array, empty until M2) with
`prefetchFigures`; EP-25 appends its own figures' prefetch there. Create
`apps/web/src/features/reports/health-tab.tsx` exporting `HealthTab`, a column of sections:
`ErrorReport` (M2) first, then whatever EP-25 adds below it. Add `"health"` to `REPORT_TAB_IDS`
in `segment.ts`, `"/reports/health"` to `TAB_PATHS`, `links.reportsHealth(search?)` to
`apps/web/src/lib/links.ts`, and replace the two-way ternary in `SegmentBody`
(`segment-page.tsx`) and `TAB_LABELS` with maps that cover all three tabs, so "Back to Health" and
"Filter all reports" return to the Health tab. Run the router's route generation (the dev server
does it) so `routeTree.gen.ts` includes the new route.

Add one paragraph to `Explanation` in `reports-layout.tsx` saying what the Health numbers are:
errors are the `client_error` events kansoku received from sites that turned on capture in the
browser SDK, counted once per event; people are each counted once over the period; bots are left
out of every Health number.

Acceptance: `/reports/health` is selected in the tab bar with `aria-current="page"`; switching
from Web to Health keeps `from`, `to` and `filter`; a segment page opened with `tab=health` shows
"Back to Health" and returns there; the fake tests above pass.


### Milestone 2: the error report

At the end of this milestone the Health tab shows the whole error report under any period and
filters.

Create `apps/web/src/features/reports/health/errors.ts`. Define query builders, each a
`/metrics/custom` query with `events: ["client_error"]`, the report filters, and the extra filter
group `{terms: [{dimension: "is_bot", op: "eq", value: "false"}]}` (see Decision Log; check the
fake and kansoku accept `false` as written, and use a Boolean operand if the API model's filter
type requires one):

- `errorsQuery(period, filters, grain)`: `aggregation: "count"` at the grain.
- `errorPeopleQuery(period, filters, grain)`: `aggregation: "unique_count"` at `timeGrain: "day"`
  (the sparkline), and `wholeRangeErrorPeopleQuery` at `timeGrain: "none"` (the exact number of
  people over the period; adding daily counts would count a person once per day).
- For the share's denominator, the visitors query `figures.ts` already defines
  (`wholeRangeVisitorsQuery`), with the same bot filter added.

Export `ERROR_FIGURES: readonly ReportFigure[]`, all with `population: "event"`:

- **Errors** (`id: "errors"`, `count`): one query, headline the sum over the period, as the Web
  tab's Page views tile does.
- **People affected** (`id: "people-affected"`, `count`): the daily and whole-range people queries;
  series the daily answer, headline the whole-range value (as the Visitors tile does with
  `wholeRangeValue`); caption "saw at least one error".
- **Share of visitors** (`id: "share-affected"`, `ratio`): whole-range people over whole-range
  visitors, and the daily people over daily visitors as its sparkline; caption "of N visitors".
  The headline is the ratio of the two whole-range answers, never an average of daily ratios.
- **Errors per person** (`id: "errors-per-person"`, `count`, one decimal): Errors' sum over People
  affected's whole-range value; caption "errors per person who saw one".

Set `HEALTH_FIGURES` in `health/prefetch.ts` to `ERROR_FIGURES`.

Export `ERROR_BREAKDOWNS: readonly Breakdown[]` from the same file:

- **Where errors happen** (`id: "error-pages"`, icon `FileWarningIcon` or similar, subtitle "Click a
  row for its report"): one view grouped by `route` with columns **Errors** (the count query grouped
  by the dimension at a monthly grain, reduced by summing, as `PAGE_VIEWS_COLUMN` does) and
  **People** (the `unique_count` query grouped at `timeGrain: "none"`, used as is, as
  `VISITORS_COLUMN` does). Rows link to the page's segment page because `route` is a report
  dimension.
- **Top errors** (`id: "top-errors"`, `wide: false`): two views, **Message** grouped by
  `prop:message` and **Type** grouped by `prop:type`, with the same two columns. Their rows are not
  links. If `RankedTable` does not clip a 256-character label to the cell, make it clip with the
  full text in a `title` attribute, in `packages/charts/src/ranked-table.tsx`, and say so in
  Surprises & Discoveries.

Create `apps/web/src/features/reports/health/errors-chart.tsx` with `ErrorsChart`: a card titled
"Errors over time" drawing the current period's `errorsQuery` at the report grain with
`MetricChart` `kind="bar"`, `fillMissing: "zero"`, a subtitle "61 errors in this period · 31 the
period before" built from the Errors figure's headline (as `MainChart`'s `subtitle` does), and an
"Open in explorer" button opening the query as a bar chart.

Create `apps/web/src/features/reports/health/error-report.tsx` exporting `ErrorReport`: the
`HeadlineStrip` of `ERROR_FIGURES` (label "Error numbers"), then the chart, then the two breakdown
panels in a grid, passing `tab="health"`. It decides what to draw below the tiles from the
Errors figure's two headlines, read with `useAnswers` on the same queries the tile uses (so the
answers come from the cache), through a pure function `errorReportState(current, previous)`
exported for tests:

- `"loading"` until both are known;
- `"never"` when both are zero: instead of the chart and tables, a notice titled "No errors
  reported" saying that kansoku records JavaScript errors only from sites that turn on capture in
  `kansoku-js` 0.1.0 or later with `autocapture: { clientErrors: true }`, and that a site with
  capture on and no errors also looks like this; under report filters it adds "with these
  filters";
- `"clear"` when the period is zero and the period before is not: the chart's place shows "No
  JavaScript errors in this period" with a check icon, and the tables are hidden;
- `"errors"` otherwise: the chart and tables.

A report filter never blocks these figures (all are `event`), so no "Not available" path is needed;
assert that in a test rather than handling it.

Render `ErrorReport` in `HealthTab`. Update [ADR-7](../adr/0007-what-the-ui-deliberately-does-not-do.md)
in the same change: add the Health tab's exclusions (pages that look broken, because kansoku's
page views carry no title or status; rage clicks, dead clicks, failed requests and console errors,
because they come from session replay; stack traces, issue grouping and alerting, because kansoku
stores only sanitized labels) to its list, citing `docs/masterplans/4-build-the-health-tab-of-the-reports-page.md`.

Acceptance: against the fake, the four tiles show numbers and a change; the chart draws bars; the
"Where errors happen" table lists routes with Errors and People and its `/pricing` row opens the
segment page with `tab=health`; "Top errors" lists the fake's messages and switches to types; a
`device_class=mobile` filter changes every number and blocks none; a `channel=organic_search`
filter sends `session:channel` in every error query (visible in the explorer URL opened from a
tile); `GET /reports/health` contains the four headline values in its HTML; the June 2025 period
shows "No errors reported".


### Milestone 3: the engagement notice

At the end of this milestone, a reader of bounce rate or session length is told when kansoku's
engagement rule makes them unreliable.

Create `apps/web/src/features/reports/health/engagement-notice.tsx` exporting `EngagementNotice`
and a query builder `diagnosticEventsQuery(period)`: `/metrics/custom` with `events:
["client_error", "web_vital"]`, `aggregation: "count"`, `timeGrain: "none"`, no filters. The
component asks it for the report's current and previous periods (two one-point answers, cached and
shared by every Reports page for the same period) and, when either is above zero, draws a single
muted line with an info icon: "This period includes JavaScript error or web-vital events, which
kansoku currently counts as engagement: a visit with one page view and such an event is not a
bounce, so bounce rate reads lower and session length longer." (say "the period before" when only
that one has them), with a link "Health tab" to `links.reportsHealth` and a tooltip naming IR-13.
It draws nothing while loading, on error, or when both are zero; a failure here must never hide a
figure. Export the decision as a pure function `engagementNoticeOf(current, previous)` for tests.

Render it in `WebTab` (`web-tab.tsx`) directly under the headline strip, in `MarketingTab`
(`marketing-tab.tsx`) above the tables (their Bounce rate and Session length columns are
affected), and on the segment page under its headline strip. Add one sentence to `Explanation`'s
bounce-rate paragraph saying the same. Do not change any figure's number.

Acceptance: on `/reports` for the last thirty days the notice is visible (the fake has diagnostic
events after `DIAGNOSTICS_SINCE`); for `from=2025-06-01&to=2025-07-01` it is absent; for a period
straddling the date it names the period that has them; the Web tab's figures are unchanged.


### Milestone 4 (gated on IR-13): retire the engagement notice

Start only when `../kansoku/docs/improvement-requests/stop-counting-client-errors-and-web-vitals-as-session-engagement.md`
reads `status: completed`, or kansoku's ExecPlan for it is complete with passing acceptance on a
commit kansoku-ui can test against. First read its `resolution`, the bounce paragraph of
`../kansoku/docs/guides/query-metrics.md` and AC-3's answer about retained sessions.

If kansoku reclassified every retained session (a fenced rebuild), delete `EngagementNotice`, its
query, its renders and the Explanation sentence. If sessions before a cut-over date keep the old
rule, keep the component but show it only for periods that start before that date, with the date
as a named constant citing the kansoku commit and request. Either way, record the kansoku commit in
Surprises & Discoveries and update the test from M3.

Acceptance: with the request's behaviour, no notice on a period kansoku classifies under the new
rule; `bun run test` and the reports browser tests pass.


### Milestone 5 (gated on IR-14): sessions with an error

Start only when `../kansoku/docs/improvement-requests/count-sessions-that-contain-an-event.md`
reads `status: completed`, or kansoku's plan for it is complete as above. First read the parameter
or filter kansoku chose in `../kansoku/docs/guides/query-metrics.md`; the request proposed either a
parameter `containsEvent=client_error` (comma-separated names) or a filter on a reserved session
dimension `contains_event`. This plan is written against the parameter; adapt the names if kansoku
chose otherwise.

In `packages/api`, add the selection to the `sessions` variant of `MetricQuery`
(`packages/api/src/query/model.ts`, for example `containsEvent?: string[]`), encode it in
`packages/api/src/query/wire.ts`, accept it in the explorer search schema
(`packages/api/src/query/search.ts`) and in query normalization (`normalize.ts`) so query keys stay
stable, with tests in `packages/api/src/query/query.test.ts`. In the fake, accept the parameter on
`/metrics/sessions` (the route's accepted-parameter list in `packages/testing/src/fake/query.ts`)
and answer every measure for the selected sessions: a small, seeded share of all sessions (one to
three per cent for `client_error`), zero before `DIAGNOSTICS_SINCE` when only diagnostic names are
selected, and the same validation kansoku documents (for example a maximum number of names).

Add the figure **Sessions with an error** (`id: "sessions-with-error"`, `ratio`, `population:
"session"`) to `ERROR_FIGURES` in place of the share-of-visitors tile (Decision Log): queries are
the selected session count and the total session count at the report grain; the series is their
ratio per bucket (a bucket without sessions is absent), the headline their sums' ratio, and the
caption "61 of 3,980 sessions". Under a page filter it says "Not available", as every session
figure does. Its explorer query is the selected session count.

Acceptance: the tile shows a percentage and the caption against the fake; a `route` filter blocks
it with the usual notice; its explorer URL carries the selection; the real-kansoku release gate
(MasterPlan) compares it with a direct query.


## Concrete Steps

From `/Users/shinzui/Keikaku/bokuno/kansoku-project/kansoku-ui`:

```bash
bun run fake        # terminal 1: the fake kansoku on port 8090
bun run dev         # terminal 2: http://localhost:3000
bun run test
bun run test:e2e --project reports
bun run check
```

Check a fake answer directly while working on M1:

```bash
curl -s 'http://127.0.0.1:8090/metrics/custom?from=2025-06-01&to=2025-06-04&events=client_error&aggregation=count&timeGrain=day' \
  -H 'Authorization: Bearer ksk_s_fake'
```

The answer's three points have `value` 0. The same request for the last three days has small
positive values.

Put this plan's browser tests in a new `apps/web/e2e/reports/health.spec.ts`, and the notice's in
`apps/web/e2e/reports/web.spec.ts`. Extend `apps/web/e2e/real/session.spec.ts` with a step that
opens `/reports/health` and screenshots it when `SHOTS` is set; the MasterPlan's release gate runs
it against a real kansoku.

Commit at each accepted milestone with the trailers:

```text
feat(reports): add the Health tab with the JavaScript error report

MasterPlan: docs/masterplans/4-build-the-health-tab-of-the-reports-page.md
ExecPlan: docs/plans/24-build-the-health-tab-and-its-javascript-error-report.md
Intention: intention_01m6wbcbmee7f8jj69g45ymgnn
```


## Validation and Acceptance

Unit tests (`bun run test`):

- `packages/testing/src/fake/server.test.ts`: the M1 fake cases, and that a whole-range
  `unique_count` of `client_error` over a period straddling `DIAGNOSTICS_SINCE` counts only the
  later days.
- `apps/web/src/features/reports/health/errors.test.ts`: every error query carries `events:
  ["client_error"]` and the bot filter; the share headline is the ratio of the whole-range answers
  (give it 30 people and 600 visitors and expect 0.05); errors per person is one decimal; every
  figure honours a `route`, `channel` and `device_class` filter (`applyFilters` blocks nothing);
  `errorReportState` returns each of its four states.
- `engagementNoticeOf` returns none, current, previous and both.
- `segment.test.ts`: `tab=health` parses and maps to `/reports/health`.

Browser tests against the fake, each starting with `resetFake(page)`, in `health.spec.ts`: the tab
flow and segment return from M1; the tiles, chart, tables and toggle from M2, including the column
headers `["Page", "Errors", "People"]` and `["Message", "Errors", "People"]`; the "No errors
reported" notice for June 2025; the headline values present in the HTML of `GET /reports/health`
(fetch it with `page.request.get` and look for a tile's value). In `web.spec.ts`: the notice's
presence and absence from M3.

Visual check (ADR-5): read the Health tab, the Web tab with its notice, and a segment page opened
from "Where errors happen" in both themes, at desktop and phone widths.

The representative integration check for EP-25 is M1's: once `HealthTab` renders and the route
prefetches `HEALTH_FIGURES`, EP-25 can add a section and a figure list without touching the route.


## Idempotence and Recovery

Every change is additive except the segment page's tab map and the gated removal in M4; each
milestone can be re-run, and tests guard the behaviour. The fake's numbers are seeded, so expected
values in tests stay stable across runs; if a seeded value a test relies on changes because a
query's parameters changed, assert ranges or relationships (positive, smaller than page views)
rather than exact numbers. If the route generator leaves `routeTree.gen.ts` stale, restart the dev
server. Nothing writes to a real kansoku.


## Interfaces and Dependencies

No new libraries. This plan needs nothing from another child plan; it may start at once.

Names this plan creates that `docs/plans/25-show-core-web-vitals-and-the-slowest-pages-on-the-health-tab.md`
relies on, and that must not be renamed without updating it:

- `HealthTab` in `apps/web/src/features/reports/health-tab.tsx`: the tab's component, a vertical
  stack of section components; EP-25 adds its sections after `ErrorReport`.
- `prefetchHealth(queryClient, connectionId, report)` and `HEALTH_FIGURES` in
  `apps/web/src/features/reports/health/prefetch.ts`: what the route loader of
  `apps/web/src/routes/_shell/reports/health.tsx` prefetches; EP-25 adds its figures to the list
  (or a second `prefetchFigures` call there) and does not edit the route file.
- `"health"` in `REPORT_TAB_IDS` and `TAB_PATHS` (`apps/web/src/features/reports/segment.ts`) and
  `links.reportsHealth` (`apps/web/src/lib/links.ts`): what a vitals table's row links return to.
- `DIAGNOSTICS_SINCE` and `diagnosticEventsOf` in `packages/testing/src/fake/metrics/shared.ts`:
  the fake's start of diagnostic data and the test of whether a query is about `client_error` or
  `web_vital`; EP-25 reuses both for `web_vital` answers.
- The `is_bot:eq:false` filter group, exported as `NOT_BOT` from
  `apps/web/src/features/reports/health/errors.ts`, so vitals use the same bot policy.

Interfaces this plan uses unchanged: `ReportFigure`, `wholeRangeValue` and
`wholeRangeVisitorsQuery` (`figures.ts`); `Breakdown`, `BreakdownView`, `BreakdownColumn`
(`breakdowns.ts`); `HeadlineStrip`, `useAnswers`, `OpenInExplorerButton` (`headline-strip.tsx`);
`BreakdownPanel`; `prefetchFigures` and `useReport` (`report-context.tsx`); `scopeQuery` and
`applyFilters` (`scope.ts`); `MetricChart`, `RankedTable` and `reduceResult` from
`@kansoku-ui/charts`. M5 changes `MetricQuery`'s `sessions` variant in
`packages/api/src/query/model.ts`, which no other plan of this initiative touches.

External prerequisites: kansoku's `client_error` v1 contract (delivered by IR-8, catalog version 5)
for M1 to M3; IR-13 for M4; IR-14 for M5.
