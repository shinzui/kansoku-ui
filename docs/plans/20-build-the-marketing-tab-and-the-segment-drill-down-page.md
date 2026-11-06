---
id: 20
slug: build-the-marketing-tab-and-the-segment-drill-down-page
title: "Build the Marketing tab and the segment drill-down page"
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
      at: 2026-11-06T15:36:34Z
      mode: "update"
      note: "Correct the RankedTable rowHref interface to EP-18's implementation"
    - model: "claude-opus-5-5"
      harness: "claude-code"
      at: 2026-11-06T16:08:08Z
      mode: "implement"
      note: "Implement M1 and M2: Marketing tab, segment page, Filter all reports"
    - model: "claude-opus-5-5"
      harness: "claude-code"
      at: 2026-11-06T19:15:16Z
      mode: "implement"
      note: "M3 to M5: Visitors, conversion columns (IR-5), AI assistants (IR-6)"
---

# Build the Marketing tab and the segment drill-down page

This ExecPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.
Record friction met while implementing in the friction-log bundle as it occurs (see FRICTION.md).


## Purpose / Big Picture

After this plan, the Reports page has a **Marketing** tab that answers "where do our visitors
come from, and how do those visits behave?": a ranked table of first-touch channels (organic
search, direct, referral, email, …) and a ranked table of sources that switches between
referrer, UTM source, UTM medium, UTM campaign and landing page, each row with its sessions,
bounce rate and session length. Every row of every Reports table, on both tabs, opens a
**segment page** about that one value (for example the referrer `news.ycombinator.com`, the
page `/pricing` or the device class `mobile`), which shows the same headline tiles and
breakdowns restricted to it, and a **Filter all reports** button that adds the value as a
report filter.

To see it working: start the fake kansoku and the app, open `/reports/marketing`, click the
"Organic search" row, read the segment page (sessions, bounce rate, entry pages, devices and
countries for visits that arrived from search), then click "Filter all reports" and land on the
Marketing tab with a "Channel: Organic search" chip.

This plan is a child of `docs/masterplans/3-build-the-reports-page.md`. It needs the Reports
page, its search and scope model, and its ranked table from
`docs/plans/18-build-the-reports-page-and-its-web-tab.md` (milestone M3).


## Progress

- [x] M1 — The Marketing tab with the Channels and Sources tables.
  Accepted 2026-11-06: `apps/web/e2e/reports/marketing.spec.ts` (tab selected at its URL;
  Channels with "Organic search", a `%` bounce rate and a session length; Sources views change
  the first header and show "Direct / none", "launch" and "/pricing"; period and filters kept
  across tabs; headline values in `GET /reports/marketing` HTML) passes with `web.spec.ts`.
  Plan 19 had landed, so the tab renders `KeyEventTiles` under its headline strip.
- [x] M2 — Row links to the segment page on every Reports table, the segment page, and "Filter
  all reports".
  Accepted 2026-11-06: `apps/web/e2e/reports/segment.spec.ts` (Organic search row → segment URL,
  Sessions and Bounce rate values, Page views blocked, Pages with Entry and Exit, Devices and
  Locations, no Channels, and "Filter all reports" → `/reports/marketing` with the chip; a
  `/pricing` row → Page views value, Sessions blocked; a null referrer → "Direct / none"; a
  mobile segment fills all six tiles; rows on a segment page keep the segment; the back link;
  "Open in explorer"; values in the server HTML) and `segment.test.ts` pass, with the full
  fake-backed suite (288 tests) and 639 unit tests. Both tabs and a segment page read in both
  themes.
- [x] M3 (gated on `mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-4` and plan
  18's M4) — a Visitors column in the Channels and Sources tables.
  Accepted 2026-11-06 against the fake: the Channels table's headers are Channel, Visitors,
  Sessions, Bounce rate, Session length (`marketing.spec.ts`), every Sources view and the
  segment page's acquisition panels carry the same column (acquisition `measure=users` at
  `timeGrain=none`). That a row's visitors are at most its sessions holds against kansoku, not
  the fake, whose routes are seeded independently; the real-session run reads it.
- [x] M4 (gated on `mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-5` and plan
  19's M1) — Converted and Rate columns, and the conversion measure in `packages/api` and the
  fake.
  Accepted 2026-11-06 against the fake (kansoku's plan 56, commit `40da5c9`, chose the names the
  request proposed: `measure=converted_users|conversion_rate` with a comma-separated
  `conversionEvents` of 1..20 names on `/metrics/acquisition`): with `user_registered` marked as
  a goal the Channels table's headers end Converted, Conversion rate and its rows show a count
  and a percentage; without a goal the tab says how to mark one and shows neither
  (`marketing.spec.ts`); `packages/api` validates the list and encodes it, the fake answers both
  measures from one population and rejects bad lists with `invalid_conversion_events` (unit
  tests); the explorer offers both measures with a "Conversion events" picker. The real-session
  comparison is a new step in `apps/web/e2e/real/session.spec.ts` that reads existing goals and
  never marks one; it runs at the release gate.
- [x] M5 (gated on `mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-6`) — the
  "AI assistants" channel.
  Accepted 2026-11-06: kansoku chose `ai_assistant` (its plan 58, channel rule version 2;
  events accepted under version 1 keep their old channel); `valueLabel` reads it as "AI
  assistants", the fake's `channel` vocabulary has it, and the Channels table lists seven rows
  including "AI assistants" (`marketing.spec.ts`, `search.test.ts`).
- [x] M6 (gated on `mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-9` and plan 18
  being Complete) — page views, visitors and top pages under source filters and on source
  segment pages.
  Accepted 2026-11-06 against the fake (kansoku marked IR-9 `completed` that day, commit
  `0654b8c`, with the names the request proposed): with a `channel` filter every headline tile
  has a value and Top pages lists rows (`web.spec.ts`); the `channel=organic_search` segment
  page has a Top view and a Page views value (`segment.spec.ts`); "Open in explorer" from the
  filtered Page views tile opens a tab whose filter reads "channel (first page)" is
  `organic_search` (`web.spec.ts`, and read in a screenshot); `session:` dimensions parse in
  `packages/api` and the fake rejects them off page-views, users and custom (unit tests). The
  real-session comparison with a direct `curl` is a new step in
  `apps/web/e2e/real/session.spec.ts` and runs at the MasterPlan's release gate.


## Surprises & Discoveries

- kansoku's improvement-request profile marks a delivered request `status: completed`, not
  `implemented` as this plan's gated milestones say; IR-9 read `completed` on 2026-11-06. Read
  "implemented" in the gates as "completed".
- The shorthand filter grammar in `packages/api/src/query/filters.ts` knew only the `prop`,
  `user` and `org` prefixes, so `session:channel:eq:organic_search` failed to parse (in the fake
  and in the app's own parser alike). It now knows `session`.
- kansoku's API already describes IR-5's `conversionEvents`, `converted_users` and
  `conversion_rate` on `/metrics/acquisition` (`kansoku-api/src/Kansoku/Metrics/Api.hs`), but the
  request was still `accepted` on 2026-11-06, so M4 did not start.
- TanStack Router's `Link` marks itself current (`aria-current="page"`, overriding the prop we
  pass) when the location is under its path, so the Web tab (`/reports`) was current on every
  page under it. The tab links now use `activeOptions={{exact: true, includeSearch: false}}`.
- A parent route's `useSearch()` carries its children's keys, so the layout's report search held
  a segment's `dimension`, `value` and `tab`, and links built from it (the back link, the tabs)
  kept them. The layout now keeps only `from`, `to`, `filter` and `measure`.
- Four numeric columns did not fit a half-width panel: the label column takes all slack and
  numeric headers never wrapped, so "Session length" was clipped. `RankedTable` now wraps its
  headers when the table is narrower than 32rem (a container query) and caps labels at 12rem;
  the chart gallery's baselines are unchanged.
- 2026-11-06 (M4): kansoku's `/metrics/acquisition` is always grouped (an omitted `groupBy`
  means `channel`), so it has no single conversion rate for a whole period: per-group rates
  cannot be recombined when a group converts nobody, because the population behind a zero rate
  is unknown. A filtered question can still be answered exactly by grouping on the filtered
  dimension (one group). This decides how plan 19's M4 can work.
- 2026-11-06 (M4): six numeric columns do not fit half a page, so a breakdown with conversion
  columns is `wide` and spans both columns of the grid (Marketing tab and segment page).
- 2026-11-06 (M5): the fake's seventh channel changed one explorer test's dot count
  (`apps/web/e2e/explore/multi-measure.spec.ts`).
- On a source's segment page the main chart defaulted to Visitors, which a source filter blocks,
  leaving a large empty card. It now opens on the first measure the filters allow.


## Decision Log

- Decision: The channel and source tables count sessions (from `/metrics/sessions` grouped by the
  acquisition dimension), not visitors, until IR-4 lands.
  Rationale: acquisition users per bucket cannot be summed over a period without counting a
  returning visitor once per bucket; sessions can, and kansoku's guide states that session counts
  and acquisition's sessions measure agree.
  Date: 2026-11-06
- Decision: The segment page applies its value as one more report filter and reuses the
  headline figures and every breakdown except the one grouped by its own dimension; the
  filter-scope rule hides what kansoku cannot answer for that kind of value.
  Rationale: one generic page for every dimension, honest by construction, rather than a
  hand-built page per dimension kind.
  Date: 2026-11-06
- Decision: Adopt `mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-9`
  (session-scoped dimensions) as gated milestone M6, owned here rather than in plan 18.
  Rationale: the segment page is where the gap shows most, and M6 changes plan 18's scope rule
  only after plan 18 is Complete, so the two plans never edit it at once.
  Date: 2026-11-06

- Decision: A row links to the segment page under the filters its own numbers were computed
  with (on a segment page, including the segment), not under the report's filters alone.
  Rationale: the page a row opens should show the row's numbers; a device row on the "Organic
  search" segment opens "mobile" with a "Channel: Organic search" chip the reader can remove.
  Date: 2026-11-06
- Decision: The segment page does not show key-event tiles.
  Rationale: they honour no report filter until IR-5, so on a segment page every one would be
  blocked; the sidebar says so.
  Date: 2026-11-06
  Superseded 2026-11-06 by plan 19's M4: once IR-5 landed the tiles honour every filter but a
  page, so the segment page shows them except for a page segment.
- Decision: The main chart opens on the first measure the filters allow when the URL names none;
  a named measure is kept and explains itself.
  Rationale: a segment page for a source otherwise opens on a blocked chart; the existing
  behaviour for an explicit measure is unchanged.
  Date: 2026-11-06
- Decision: The segment page lays its breakdowns out in two columns, not three.
  Rationale: it shows the four-column acquisition tables, which do not fit a third of the page.
  Date: 2026-11-06

- Decision: Send a source filter as `session:<dimension>` per query, by the query's route
  (`scopeQuery`), rather than per figure population.
  Rationale: Views per session gives page-views and sessions the same filters, and sessions
  rejects the `session:` form; rewriting at the query keeps every figure definition unchanged.
  Date: 2026-11-06
- Decision: The explorer drops `session:` filter groups when the route changes to one that does
  not take them, and offers `session:` dimensions under "Visit (first page)" labelled
  "<attribute> (first page)" on page views, users and custom only.
  Rationale: a tab opened from a filtered report would otherwise fail on the first route switch;
  a bare `session:channel` reads as code to an analyst.
  Date: 2026-11-06
- Decision: The fake rejects a `session:` filter with `invalid_filter` and a `session:` grouping
  with `invalid_query_parameter` on other routes.
  Rationale: kansoku's guide says other routes reject the namespace without naming the code;
  these are the codes kansoku uses for any other unacceptable filter or grouping.
  Date: 2026-11-06

- Decision: The conversion columns are labelled "Converted" and "Conversion rate", appear only
  when the account has a conversion goal (one set of columns over all goals, the same events
  "Converted" counts on the key-event tiles), and are exact over the period at
  `timeGrain=none`; with no goal the Marketing tab shows one hint above the tables instead of a
  note in each panel.
  Rationale: "Rate" beside "Bounce rate" is ambiguous to a reader (and to a role locator); one
  hint says once what both panels lack.
  Date: 2026-11-06
- Decision: The Visitors column of the acquisition tables is acquisition `measure=users` at
  `timeGrain=none`, population `session`, first in each view.
  Rationale: the plan's M3; a source's visitors are people whose visits came from it, which the
  session-population route answers directly.
  Date: 2026-11-06

Revision 2026-11-06: added M6 for IR-9 at the owner's request, and pointed the segment page's
known-gap text at that request.


## Outcomes & Retrospective

2026-11-06, M1 and M2 (the ungated milestones) complete. `/reports/marketing` shows the headline
and key-event tiles and two ranked tables of first-touch sources (Channels; Sources by referrer,
UTM source, medium, campaign and landing page) with sessions, bounce rate and session length,
each exact over the period. Every row of every Reports table whose grouping is a report
dimension opens `/reports/segment`, which is the report with that value as one more filter
([ADR-9](../adr/0009-report-filters-apply-only-where-kansoku-honours-them.md) now records the
rule), with "Filter all reports", "Open in explorer", a back link to its tab, and a sidebar that
names the gap IR-9 will close. Exit-page rows are not links, because `exit_page` is not a report
dimension.

Shared pieces changed on the way: a breakdown panel asks kansoku once for a query its columns
share (`distinctQueries`), which also removed TanStack Query's "Duplicate Queries" warnings;
`RankedTable` fits four columns in half a page; the main chart picks an allowed default measure.

Later the same day kansoku completed IR-9, and M6 landed: a source filter now reaches page
views, visitors and the Top pages through `session:<dimension>`, so a source's segment page
shows the pages its visitors viewed, and the explorer can read and edit those filters.

Left: M3 to M5, gated on IR-4, IR-5 and IR-6 (all `accepted`, not completed, on 2026-11-06);
and the real-session steps added here, which run at the MasterPlan's release gate. No friction
was recorded under this plan.

Later on 2026-11-06 kansoku delivered IR-4, IR-5 and IR-6, and M3 to M5 landed: the Channels and
Sources tables open with Visitors, end with Converted and Conversion rate once a conversion
goal is marked, and list AI assistants as a channel; the query model, the fake and the explorer
know the conversion measures. Every milestone of this plan is accepted; only the real-session
comparisons remain, at the MasterPlan's release gate. The friction met while testing these
milestones is recorded under plan 18 (FRIC-4), where it was first hit.


## Context and Orientation

**The repository** is a Bun workspace: `apps/web` (TanStack Start application; routes in
`apps/web/src/routes/`, features in `apps/web/src/features/`), `packages/api`
(`@kansoku-ui/api`: query model, wire schemas), `packages/charts` (`@kansoku-ui/charts`: all
drawing of kansoku answers), `packages/ui` (`@kansoku-ui/ui`: components) and `packages/testing`
(a deterministic fake kansoku that development and every test use). The application's server
is the only caller of kansoku (ADR-1); figures are TanStack Query options from `metricQuery` in
`apps/web/src/lib/queries.ts`.

**Acquisition in kansoku** (`../kansoku/docs/guides/web-enrichment.md` and the "Session
measures" section of `../kansoku/docs/guides/query-metrics.md`). Kansoku classifies every web
event at ingestion: browser, OS, device class, optional country, and a **channel** computed from
UTM tags and the referrer (`email`, `paid_social`, `paid_search`, `other_campaign`,
`organic_search`, `organic_social`, `referral`, `other`, `direct`). A **session** is a visit
(the producer's session id within one source service); its attributes, including channel,
`referrer_host`, the `utm_*` tags and `entry_page`, come from its first page view. This is
**first-touch attribution**: a visit belongs to the source of its first page. `/metrics/sessions`
counts sessions (`measure=count`, additive across buckets), their bounce rate
(`measure=bounce_rate`) and average observed duration (`measure=average_duration_seconds`),
grouped by up to two such dimensions; filters on this route select whole sessions by those
first-touch attributes. Filters on `page-views`, `users` and `custom` select each event by its
own attributes, so an acquisition filter there would select only landing pages.

**What plan 18 provides** (`docs/plans/18-build-the-reports-page-and-its-web-tab.md`), all under
`apps/web/src/features/reports/` unless noted:

- `search.ts`: `reportSearchSchema` (`from`, `to`, `filter` — an array of `{dimension, value}`
  with `value: string | null` — and `measure`), `ReportFilter`, `ReportDimension`,
  `REPORT_DIMENSIONS` (label and kind: `acquisition`, `visit` or `page`), `resolvePeriod`,
  `grainFor`, and `valueLabel(dimension, value)` (readable channel names, "Unknown"/"None" for
  null).
- `scope.ts`: `Population` (`session`, `event`, `both`, and `conversion` once plan 19 lands),
  `honours(population, dimension)`, `applyFilters(population, filters)`. Acquisition dimensions
  are honoured only by `session`, visit dimensions by every population except `conversion`, and
  `route` only by `event`.
- `figures.ts` (`ReportFigure`, `WEB_FIGURES`) and `headline-strip.tsx` (`HeadlineStrip`).
- `breakdowns.ts` (`Breakdown`: title, icon, views each with a dimension and columns; a column
  has a label, value kind, population and queries, reduced over the period) and
  `breakdown-panel.tsx` (`BreakdownPanel({breakdown, ...})`, which drops columns the filters
  block and names them, and offers "Open in explorer").
- `reports-layout.tsx` (header, period control, tab links, filter chips, right sidebar) and the
  routes `apps/web/src/routes/_shell/reports.tsx` and `apps/web/src/routes/_shell/reports/index.tsx`
  (the Web tab, `web-tab.tsx`, whose loader prefetches the headline queries on the server).
- `@kansoku-ui/charts`: `RankedTable` with an optional `rowHref(value)` returning a path string
  (the row's React Aria `href`; build it with `router.buildLocation(...).href`, see EP-18's
  Decision Log);
  `weightedReduceByGroup(rate, weight)` for exact bounce rate and session length per row.
- `apps/web/src/lib/links.ts`: `links.reports(search?)`.
- The filter-scope ADR in `docs/adr/` ("Report filters apply only where kansoku honours them").

**What plan 19 provides, if it has landed** (`docs/plans/19-mark-key-events-and-show-their-conversion-on-the-reports-page.md`):
`KeyEventTiles()` in `apps/web/src/features/reports/key-events/key-event-tiles.tsx` and
`useKeyEvents()` in `apps/web/src/features/reports/key-events/use-key-events.ts`. Check whether
those files exist before M1's last step and before M4.

**Tests**: unit tests with Vitest beside the code; browser tests with Playwright in
`apps/web/e2e/reports/` (project `reports`, created by plan 18), using `test`, `expect`,
`gotoShell`, `resetFake` and `FAKE` from `apps/web/e2e/shell/fixtures.ts`. The fake answers any
grouping from a fixed vocabulary per dimension
(`packages/testing/src/fake/metrics/shared.ts`, `VOCABULARY`), for example `channel` →
`direct`, `organic_search`, `paid_search`, `referral`, `organic_social`, `email`, and
`referrer_host` → `google.com`, `twitter.com`, `news.ycombinator.com`, `github.com`, `null`.

**ADRs**: [ADR-2](../adr/0002-the-shell-owns-layout-sheets-and-the-tab-workspace.md) (routed
pages in the shell; state in the URL), [ADR-3](../adr/0003-metricchart-is-the-single-chart-boundary.md)
(drawing only through `@kansoku-ui/charts`; absent values stay absent),
[ADR-7](../adr/0007-what-the-ui-deliberately-does-not-do.md) (no kansoku endpoint changes: the
missing figures become requests, already filed as IR-4 to IR-6),
[ADR-8](../adr/0008-a-chart-may-combine-several-aggregate-answers.md) (a table joins at most
eight answers), and plan 18's filter-scope ADR. Cross-repository:
`mori://shinzui/kansoku/okf/adrs/concepts/ADR-13` (server enrichment and first-touch acquisition)
and `mori://shinzui/kansoku/okf/adrs/concepts/ADR-12` (whole retained web sessions).


## Plan of Work

### Milestone 1: the Marketing tab

Add `apps/web/src/features/reports/marketing-tab.tsx` and the route
`apps/web/src/routes/_shell/reports/marketing.tsx`, whose loader prefetches the headline queries
on the server as the Web tab's does. Add "Marketing" to the tab links in `reports-layout.tsx`
with the description "Where visits come from, and how visits from each source behave," and add
`links.reportsMarketing(search?)` to `apps/web/src/lib/links.ts`. Tab links keep the current
`from`, `to` and `filter`.

In `breakdowns.ts` add the acquisition breakdowns. Each column groups `/metrics/sessions` by the
view's dimension at grain `month` and reduces over the period: **Sessions** (`measure=count`,
summed), **Bounce rate** (`bounce_rate` weighted by `count` with `weightedReduceByGroup`) and
**Session length** (`average_duration_seconds` weighted the same way, value kind `seconds`). That
is three answers per view, within ADR-8's limit. Population `session` for all three.

- **Channels**: one view grouped by `channel`, subtitle "Visits by where their first page came
  from". Values through `valueLabel`.
- **Sources**: views "Referrer" (`referrer_host`, null shown as "Direct / none"), "UTM source",
  "UTM medium", "UTM campaign" and "Landing page" (`entry_page`), subtitle "Click a row for its
  report".

The tab renders `HeadlineStrip` with `WEB_FIGURES`, then (if
`apps/web/src/features/reports/key-events/key-event-tiles.tsx` exists) `KeyEventTiles`, then the
two panels side by side (`grid-cols-1 xl:grid-cols-2`). If plan 19 has not landed, leave a note
in this plan's Progress that plan 19 adds the tiles here.

Acceptance for M1: `/reports/marketing` shows the tab selected, the headline tiles, a Channels
table with "Organic search" and its bounce rate as a percentage, and a Sources table whose view
toggle changes the first column's header; switching tabs keeps the period in the URL.

### Milestone 2: the segment page

Add `apps/web/src/features/reports/segment.ts` with the segment search schema: the report search
plus `dimension` (a `ReportDimension`), `value` (`string | null`) and `tab` (`web` or
`marketing`, the tab to return to). Add `links.reportSegment({dimension, value, tab, search})`.

Pass `rowHref` to `RankedTable` from `BreakdownPanel` for every breakdown on both tabs, linking to
the segment page with the row's dimension and value and the current period and filters. A row
for the value `other` produced by folding (if any) has no link.

Add the route `apps/web/src/routes/_shell/reports/segment.tsx` and
`apps/web/src/features/reports/segment-page.tsx`. The page:

- Header: a back link to the origin tab, the title `valueLabel(dimension, value)`, the subtitle
  `"<Dimension label> · <what this selects>"`, where what it selects comes from the dimension's
  kind: acquisition → "visits whose first page came from here", visit → "visits on this
  <device/browser/OS/country>", page (`route`) → "views of this page".
- Actions: **Filter all reports** navigates to the origin tab with the current filters plus
  `{dimension, value}` (replacing an existing filter on the same dimension); **Open in
  explorer** opens the sessions count (or, for `route`, page views) over the period with the
  segment filter, kind `line`.
- Body: the segment's value is appended to the report filters for everything on the page.
  `HeadlineStrip` with `WEB_FIGURES` (the scope rule blocks, for example, page views on an
  acquisition segment and sessions on a page segment, and the blocked tiles say why), the main
  chart from plan 18 with the same rule, then every breakdown from the Web and Marketing tabs
  except those whose views are all grouped by the segment's own dimension (a view grouped by it
  is dropped from a multi-view breakdown). A panel whose every column is blocked is omitted.
- Right sidebar: what the page can and cannot show, including that kansoku cannot yet list the
  pages viewed during visits from a source (it filters page views by each view's own request);
  name this as a known gap requested from kansoku as
  `mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-9`, which M6 adopts.

Acceptance for M2: clicking "Organic search" in the Channels table opens
`/reports/segment?dimension=channel&value=organic_search&tab=marketing…`; the Sessions and
Bounce rate tiles show values and the Page views tile is blocked; the page has Entry pages,
Devices and Countries panels and no Channels panel; "Filter all reports" lands on
`/reports/marketing` with the chip "Channel: Organic search"; clicking `/pricing` in the Web tab's
Top pages opens a segment page whose Page views tile has a value and whose Sessions tile is
blocked; a referrer row whose value is null opens a segment page titled "Direct / none".

### Milestone 3 (gated on IR-4): visitors per source

Start only after kansoku has implemented
`../kansoku/docs/improvement-requests/count-unique-users-over-a-whole-range.md` and plan 18's M4
has added the whole-range grain to `packages/api` and the fake. Add a **Visitors** column first
in the Channels and Sources tables: `/metrics/acquisition` `measure=users` grouped by the view's
dimension at the whole-range grain, population `session`. Put it first so the share bar shows
visitors.

Acceptance for M3: the tables have a Visitors column whose values are at most the sessions on the
same row.

### Milestone 4 (gated on IR-5): conversions per source

Start only after kansoku has implemented
`../kansoku/docs/improvement-requests/attribute-conversions-to-first-touch-acquisition.md` and
plan 19's M1 has landed (it provides `useKeyEvents()`, whose conversion goals are the conversion
events). Read kansoku's guide for the parameter and measure names it chose (the request
suggested a `conversionEvents` list and converted-users and conversion-rate measures on
`/metrics/acquisition`). Then: refresh the vendored contracts
(`bun run --filter @kansoku-ui/testing refresh-contracts`); add the parameter and measures to
the `acquisition` variant of `MetricQuery` in `packages/api/src/query/model.ts`, its search
schema in `packages/api/src/query/search.ts`, and the wire encoding; teach the fake's
`acquisition` (`packages/testing/src/fake/metrics/series.ts`) to answer them with converted users
below its users and a rate equal to their quotient; and add **Converted** and **Rate** columns to
the Channels and Sources tables, using the conversion goals from `useKeyEvents()`. With no
conversion goal marked, the panels show "Mark a conversion goal to see conversions" linking to
`/events`. These parameters and measures are the interface plan 19's M4 consumes.

Acceptance for M4: with `user_registered` marked as a goal, the Channels table shows Converted
and Rate columns; a real-session run agrees with a direct `curl` of the same acquisition query.

### Milestone 5 (gated on IR-6): AI assistants

Start only after kansoku has implemented
`../kansoku/docs/improvement-requests/classify-ai-assistant-referrals-as-a-channel.md`. Add the
channel value kansoku chose (the request suggested `ai_assistant`) to `valueLabel` as "AI
assistants" and to the fake's `channel` vocabulary in `packages/testing/src/fake/metrics/shared.ts`,
and update any test that counts channel rows.

Acceptance for M5: the Channels table shows an "AI assistants" row against the fake.

### Milestone 6 (gated on IR-9): events inside a source's visits

Start only after kansoku has implemented
`../kansoku/docs/improvement-requests/filter-and-group-events-by-their-session-attributes.md`
and `docs/plans/18-build-the-reports-page-and-its-web-tab.md` is Complete (this milestone changes
its scope rule and figures). Today an acquisition filter (channel, referrer, UTM tag, landing
page) blocks every figure counted from events (page views, daily visitors, views per session, the
Top pages view), because kansoku filters an event by its own request and only the landing page
carries the source. IR-9 asks kansoku for session-scoped dimensions that select an event by the
first-touch attributes of the session it belongs to; the request suggested a `session:` prefix
(`session:channel`, `session:referrer_host`, `session:utm_campaign`, `session:entry_page`, …) on
`/metrics/page-views`, `/metrics/users` and `/metrics/custom`.

First read kansoku's query guide for the names and routes kansoku actually chose, and refresh the
vendored contracts (`bun run --filter @kansoku-ui/testing refresh-contracts`). Then:

- In `packages/api/src/query/dimensions.ts`, add the session-scoped form to `Dimension`,
  `parseDimension` and `formatDimension`, limited to the attributes kansoku accepts, and record
  in `packages/api/src/query/model.ts` which routes accept it so the explorer offers it only
  there.
- In the explorer's dimension picker and filter editor
  (`apps/web/src/features/explore/dimension-picker.tsx`, `filter-editor.tsx`,
  `apps/web/src/features/explore/dimensions.ts`), show these dimensions under a "Visit (first
  page)" heading with readable labels, so a query opened from Reports with such a filter can be
  read and edited.
- In the fake, make `vocabularyOf` in `packages/testing/src/fake/metrics/shared.ts` give a
  session-scoped dimension the vocabulary of its attribute, accept it as a filter and grouping
  on the routes kansoku accepts it on, and reject it elsewhere with kansoku's error code, so the
  fake keeps answering like kansoku.
- In `apps/web/src/features/reports/scope.ts`, let the `event` and `both` populations honour
  acquisition dimensions by sending them as the session-scoped dimension, and keep `route`
  blocked on `session`. Key-event tiles (population `conversion`) are unchanged here.
- Update plan 18's filter-scope ADR in `docs/adr/` (the mapping is now part of the rule), the
  segment page's right-sidebar text (the gap is closed), and this plan's Decision Log.

Acceptance for M6: on `/reports` with a `channel` filter, the Daily visitors, Page views and
Views per session tiles show values and the Top pages view lists rows; the segment page for
`channel=organic_search` shows a Pages panel; "Open in explorer" from the filtered Page views
tile opens a tab whose filter reads "Channel (first page) is Organic search"; in the real
session the filtered page-view total agrees with a direct `curl` of
`/metrics/page-views` with the session-scoped filter.


## Concrete Steps

From `/Users/shinzui/Keikaku/bokuno/kansoku-project/kansoku-ui`:

```bash
bun run fake        # terminal 1
bun run dev         # terminal 2, http://localhost:3000
bun run test
bun run test:e2e --project reports
bun run check
```

Put this plan's browser tests in `apps/web/e2e/reports/marketing.spec.ts` and
`apps/web/e2e/reports/segment.spec.ts`. Extend `apps/web/e2e/real/session.spec.ts` with a step
that opens `/reports/marketing`, clicks the first Channels row, and screenshots both pages when
`SHOTS` is set.

Commit at each accepted milestone with the trailers:

```text
feat(reports): add the Marketing tab and segment pages

MasterPlan: docs/masterplans/3-build-the-reports-page.md
ExecPlan: docs/plans/20-build-the-marketing-tab-and-the-segment-drill-down-page.md
Intention: intention_01m6qe47bnetnv1vk9e30w358x
```


## Validation and Acceptance

Browser tests against the fake, each starting with `resetFake(page)`:

- `marketing.spec.ts`: the tab is selected at `/reports/marketing`; the Channels table lists
  "Organic search" with a `%` bounce rate and a session length; the Sources toggle "UTM campaign"
  shows "launch"; the period chosen on the Web tab is kept when switching tabs; the headline
  values are in the HTML of `GET /reports/marketing`.
- `segment.spec.ts`: the flows in M2's acceptance, plus "Open in explorer" from a segment page
  opening `/explore/<id>` with the segment's filter in its URL, and a segment page for
  `device_class=mobile` showing values on all six headline tiles.

Unit tests: `segment.test.ts` for the search schema and for "Filter all reports" replacing an
existing filter on the same dimension; tests for which breakdowns the segment page keeps for an
acquisition, a visit and a page dimension.

Visual check (ADR-5): read both tabs and a segment page in both themes.


## Idempotence and Recovery

All changes are additive routes, components and breakdown definitions; nothing is written to
kansoku. Tests reset the fake. The gated milestones change `packages/api` and the fake together
with the UI; if kansoku's chosen names differ from the request, follow kansoku and record it in
the Decision Log.


## Interfaces and Dependencies

Defines, for the other children of `docs/masterplans/3-build-the-reports-page.md`:
`apps/web/src/features/reports/marketing-tab.tsx` (where plan 19 adds `KeyEventTiles` if it
lands second), `segment.ts` and `links.reportSegment`, `links.reportsMarketing`, and, in M4, the
acquisition conversion parameter and measures in `packages/api` and the fake, which plan 19's M4
consumes; in M6, the session-scoped dimensions in `packages/api` and the fake, and the
`event`-population mapping in `scope.ts`.

Prerequisites: milestone M3 of `docs/plans/18-build-the-reports-page-and-its-web-tab.md` (the
ranked table with `rowHref`, the breakdown model, the scope rule and the search model). M3 here
needs plan 18's M4; M4 here needs plan 19's M1 and kansoku's implementation of
`mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-5`; M5 needs
`mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-6`; M6 needs plan 18 Complete and
`mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-9`.

Revision 2026-11-06: EP-18 implemented `RankedTable.rowHref` as a function returning a path
string rather than router link props; the interface line above now says so.
