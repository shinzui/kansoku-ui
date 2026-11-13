---
id: 38
slug: filter-and-break-down-reports-by-site
title: "Filter and break down Reports by site"
kind: exec-plan
created_at: 2026-11-13T15:46:15Z
provenance:
  created_by:
    model: "claude-opus-5-5"
    harness: "claude-code"
    at: 2026-11-13T15:46:15Z
  revisions:
    - model: "claude-opus-5-5"
      harness: "claude-code"
      at: 2026-11-13T15:49:29Z
      mode: "implement"
      note: "Milestones implemented"
    - model: "claude-opus-5-5"
      harness: "claude-code"
      at: 2026-11-13T16:10:13Z
      mode: "implement"
      note: "Milestone 3 verified against a real kansoku; plan completed"
---

# Filter and break down Reports by site

This ExecPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.
Record friction met while implementing in the friction-log bundle as it occurs (see FRICTION.md).


## Purpose / Big Picture

One kansoku account can hold several sites. Kansoku tells them apart by `source_service` and
by the URL `host` of each event: the Labs intranet (`mori://tan/tan-ng-labs`) sends every
intranet site to one shared `intranet` account. Today every number on the Reports page
(`/reports`, with its Web, Marketing and Health tabs) is the total of all those sites, and the
only way to see one site is to rebuild the report by hand in the explorer.

After this change a reader can narrow the whole Reports page to one site and compare sites
side by side in a table. The Web tab gains a **Sites** panel listing each host with its
visitors, sessions and page views. Clicking a row opens the segment page for that site
(`/reports/segment?dimension=host&value=…`), and "Filter all reports" there turns it into a
removable chip reading `Site: docs.example.com` that every figure on every tab honours. The chip
lives in the URL, so a filtered report is a link. Wherever sessions are counted, the interface
says that a visit is counted under the site of its first page, while page views and visitors
count each page on its own site.

This plan implements the improvement request
[IR-2](../improvement-requests/filter-and-break-down-reports-by-host.md) and does not change
kansoku.

To see it working: run `bun run dev` at the repository root (it starts the fake kansoku and the
app), open `http://localhost:3000/reports`, find the Sites panel, click `docs.example.com`,
press "Filter all reports", and watch every tile, chart and table change while the chip
`Site: docs.example.com` appears.


## Progress

- [x] Milestone 1 (2026-11-13): `host` is a report dimension of a new kind, `site`, labelled
  **Site** ("No site" when null), that every population honours and that is sent to kansoku as
  `host` on every route (never `session:host`). ADR-9 records the new kind. Evidence:
  `apps/web/src/features/reports/host-filter.test.ts` checks every Web, Health and key-event
  figure and every Web, Marketing and Health breakdown column under a site filter: none blocked,
  every query carries `host:eq:docs.example.com`, none `session:host`, and beside a channel filter
  page views send `session:channel` and `host`. `bun run test` 894 passed; `bun run check` and
  `okf validate docs/adr --strict` pass. The chip and tiles in the browser are checked by
  Milestone 2's spec.
- [x] Milestone 2 (2026-11-13): the Web tab's Sites panel (first, spanning two columns), the
  segment page for a site, the "No site" row, the note under a site chip, and the site
  paragraphs in the segment and Reports explanations. The fake's request log now records each
  request's query string. Evidence: `apps/web/e2e/reports/sites.spec.ts` 6 of 6 pass (rows for
  the three hosts plus "No site", segment and Filter all reports, chip survives reload, every
  aggregate request on Web, Marketing and Health carries `host:eq` and none `session:host`, removal
  drops `host` from URL and requests); reports, fake and request-log specs 87 of 88 pass, the
  one failure (`health-partial.spec.ts` custom dates) passes alone with and without this change;
  `bun run test` 895 passed; `bun run check` passes. Light and dark screenshots read.
- [x] Milestone 3 (2026-11-13): checked against a real kansoku (gate clone at kansoku 7ff3401,
  fresh account `ep38`) with two hosts and one session that spans both (IR-2 AC-4). The step
  "Sites count a visit under its first page's site and a page view under its own" in
  `apps/web/e2e/real/session.spec.ts` passes against the production build:

  ```text
  sites: kansoku: {"sessions":{"a.gate.example":1,"b.gate.example":1},"visitors":{"a.gate.example":1,"b.gate.example":2}}
  sites: page views on B: {"host":2,"session:host":1}
  sites: panel: {"a.gate.example":{"visitors":"1","sessions":"1","pageViews":"1"},"b.gate.example":{"visitors":"2","sessions":"1","pageViews":"2"}}
  ```

  `s-cross` counts as a session only under A, and its page view on B counts under B. Under the chip
  `Site: b.gate.example`, the tiles read Visitors 2, Page views 2 and Sessions 1, the note
  shows, nothing is "Not available", and Pages lists `/guide` and `/pricing` but not A's
  `/start`. `session:host` would have counted one page view on B, not two. Light and dark
  screenshots read.


## Surprises & Discoveries

- In a one-third-width column the Sites table clipped its Page views column: host names are much
  longer than countries or devices. The panel is `wide` (two of three columns at `xl`), which
  also makes the Web tab's four panels fill two rows.

- The fake's request log held only paths, so a spec could not see filters. It now records
  `query` (the query string), which never carries a credential.


## Decision Log

- Decision: Host is a new dimension kind, `site`, rather than a documented use of `visit`,
  `acquisition` or `page`.
  Rationale: each existing kind implies a rule that is wrong for host. `page` is blocked on
  sessions, which would leave visitors per session, bounce rate and session length unavailable
  for one site and defeat the request. `acquisition` is rewritten to `session:<dimension>` on
  event routes, which would count a page view under the host its visit started on. `visit`
  claims the value is the same on every event of a visit, which is false for a session that
  crosses hosts. A separate kind lets `honours`, `scopeQuery` and the copy each say what is
  true.
  Date: 2026-11-13

- Decision: A host filter stays `host` on page-views, users and custom; it is never rewritten
  to `session:host`. On sessions and acquisition it is sent as `host`, which kansoku reads as
  the host of the session's first page.
  Rationale: IR-2's AC-4 asks for page views counted under their own host and sessions under
  their first page's host, and that is exactly kansoku's unprefixed `host` on each route. With
  `session:host`, a page view on site B within a visit that began on site A would be counted
  under A, so the Pages table under a B filter would list A's pages. A source filter beside it
  is still rewritten to `session:channel`, so "Site: B" with "Channel: Organic search" means
  page views on B in visits that arrived from search.
  Date: 2026-11-13

- Decision: The reader-facing label is **Site**; events with no host are labelled **No site**.
  Rationale: "host" is kansoku's word; readers think of sites. Kansoku normalizes an absent
  host to null (server-sent events have no URL), and the existing default label "Unknown"
  would suggest a site the lookup failed to identify.
  Date: 2026-11-13

- Decision: Figures that combine page views and sessions (views per session, population `both`)
  honour a host filter.
  Rationale: the numerator counts page views on the site and the denominator sessions that
  started on it. They differ only for sessions crossing hosts within one `source_service`, which
  the copy under the chip names. Blocking would hide a figure that is right for every visit
  that stays on one site.
  Date: 2026-11-13


## Outcomes & Retrospective

Completed 2026-11-13. IR-2's five acceptance criteria are met: host is a report filter labelled
**Site** that every figure on the Web, Marketing and Health tabs honours. The Web tab ranks sites
by visitors, sessions and page views. A real kansoku confirms the attribution the copy states: a
visit counts under the site of its first page, and a page view under its own site. IR-2 is
marked completed in `docs/improvement-requests/`.

The one design risk was whether a host filter on event routes should be `host` or
`session:host`. The real gate settles it: with `session:host`, a site's page views would include
pages on other sites and drop its own pages reached from elsewhere. ADR-9 records the `site`
kind; no further ADR change is needed.

Seen at the gate, outside this plan: kansoku's custom route returns only days that have data. On
an account with a single day of visitors, the Visitors chart therefore draws one point and no
visible line, with or without a site filter. That is a charting follow-up (draw a lone point as
a dot), not a site-filter defect.

No friction was recorded under this plan.


## Context and Orientation

The app is a TanStack Start (React) application in `apps/web`. It never talks to kansoku from
the browser: every query goes through the app's own server, which calls kansoku's
`/metrics/<route>` endpoints ([ADR-1](../adr/0001-the-start-server-is-the-only-kansoku-caller.md)).
In development and in Playwright tests that server talks to a **fake kansoku**, a synthetic
implementation in `packages/testing/src/fake/` that answers the same routes with deterministic
numbers; releases are gated against a real kansoku
([ADR-5](../adr/0005-a-fake-kansoku-is-the-default-backend-and-a-real-one-gates-releases.md)).
A query is a `MetricQuery` value (`packages/api/src`), with a `route` (`sessions`,
`page-views`, `custom`, `acquisition`, …), a period, a `timeGrain`, optional `groupBy`, and
`filters`, a list of AND-ed groups of terms such as `{dimension: "host", op: "eq", value: "docs.example.com"}`.

The Reports page lives in `apps/web/src/features/reports/`. The pieces this plan touches:

- `search.ts` declares the report's URL. `REPORT_DIMENSION_IDS` is the list of dimensions a
  report filter may name, and `REPORT_DIMENSIONS` gives each a reader label and a **kind**. A
  report filter is `{dimension, value}`; value null means "not set" and is sent as kansoku's
  `unset`. `valueLabel` turns a raw value into what the reader sees ("Direct / none" for a
  missing referrer). `filterLabel` writes the chip text, `Channel: Organic search`.
- `scope.ts` is the only place the filter rule is written. Every figure declares a
  **population**, what its queries count: `session` (kansoku's sessions and acquisition routes,
  which select whole visits by their first page view), `event` (page-views, users and custom,
  which select each event by its own request), `both` (a figure combining the two, such as
  views per session), and `conversion` (key-event people, credited to their first visit, which
  honours what sessions honour). `honours(population, dimension)` decides by the dimension's
  kind whether a filter means what its chip says on that population; `applyFilters` returns the
  filter groups a figure sends and the filters it cannot honour, which make the figure render
  "Not available with a Page filter" with a reason from `blockedReason`. `scopeQuery` rewrites
  an `acquisition`-kind filter to kansoku's session-scoped form (`channel` → `session:channel`)
  on event routes, so a source filter selects every page of the visits from that source.
- `breakdowns.ts` declares the tables. A `Breakdown` is a card with one or more views; a view
  groups by one `dimension` and has columns (`VISITORS_COLUMN`, `SESSIONS_COLUMN`,
  `PAGE_VIEWS_COLUMN`, …), each with its own population and queries. `WEB_BREAKDOWNS` is the Web
  tab's list (Pages, Locations, Devices); `marketingBreakdowns` builds the Marketing tab's.
- `breakdown-panel.tsx` renders a breakdown with `RankedTable` (`packages/charts/src/ranked-table.tsx`).
  Each row is a link to the **segment page** for its value when the view's dimension is a
  report dimension (`isReportDimension` in `segment.ts`). The bar behind each row is its share
  of the largest row, not of a total, and the table has no total row.
- `segment.ts` and `segment-page.tsx` implement the segment page: the report with one more
  filter, headed by the value, with "Filter all reports" turning the segment into a chip.
  `segmentSelects(dimension)` writes its subtitle ("Device · visits on this device"), and
  `SegmentExplanation` in `segment-page.tsx` adds a paragraph in the right sidebar by kind.
- `filter-chips.tsx` renders the chips; `reports-layout.tsx` places them above the tabs.
- `figures.ts` (Web headline tiles), `health/errors.ts` and `health/vitals.ts` (Health tab),
  and `key-events/figures.ts` (key-event tiles) declare the figures. Key-event tiles under a
  filter ask kansoku's acquisition route, which is always grouped, so they group by the first
  filter's dimension (`groupingOf`), leaving one group.

Kansoku's behaviour for `host` was checked in its query guide and source
(`mori://shinzui/kansoku`, `docs/guides/query-metrics.md` and
`kansoku-core/src/Kansoku/Metrics/Query/Dimension.hs`; the artifact-level URI for the guide is
pending). `host` is a built-in dimension on every metrics route: the URL's domain lowercased,
with port and trailing dots removed, or null when the event has no URL. On page-views, users
and custom it is the event's own host, and those routes also accept `session:host`, the host of
the visit's first page. On sessions and acquisition, "common/enrichment dimensions use
first-page attribution, otherwise the earliest web event": a session is grouped and filtered by
the host of its first page view. A session key is account + `source_service` + the producer's
session ID, and "spans all retained web events, across insert batches, midnight and hosts", so
one visit can cross hosts when sites share a `source_service` and session ID. `source_service`
and `host` do not establish cross-site browser identity, so one person on two sites may be one
visitor or two, depending on the browser SDK's cookie configuration; this plan does not address
that.

The fake kansoku already knows `host`: `packages/testing/src/fake/metrics/shared.ts` gives it
the values `www.example.com`, `app.example.com`, `docs.example.com` and null, and it accepts
`host` in `groupBy` and filters on every route. It records every request it receives, readable
at `GET http://127.0.0.1:8090/__fake/requests` during Playwright runs.

Relevant ADRs. [ADR-9](../adr/0009-report-filters-apply-only-where-kansoku-honours-them.md)
is the rule this plan extends: a report filter is an equality on one report dimension; each
figure declares a population and applies only filters that population honours; a figure that
cannot honour one says "Not available" instead of showing an unfiltered number; acquisition
filters go to event routes in `session:` form. Its Consequences say a new kind or population is
added in `scope.ts` and noted in the ADR, which Milestone 1 does.
[ADR-7](../adr/0007-what-the-ui-deliberately-does-not-do.md) forbids computing analytics in the
browser that kansoku did not answer, so per-site numbers must come from kansoku's grouping and
filtering, never from splitting totals. [ADR-15](../adr/0015-a-person-view-reads-only-kansokus-users-resource.md)
covers the separate per-user site filter (`docs/plans/37-filter-a-user-s-event-history-by-site.md`),
which uses kansoku's users resource, not metrics, and is not changed here.


## Plan of Work

### Milestone 1: host as a report filter

In `apps/web/src/features/reports/search.ts`, add `"site"` to `DimensionKind`, documented as
"the host of each event, and of a session's first page", and add `host` to
`REPORT_DIMENSION_IDS` after `route` (a reader meets the site before the page) with
`{ label: "Site", kind: "site" }`. In `valueLabel`, return `"No site"` for a null host.

In `scope.ts`, make `honours` return true for every population when the kind is `site`, and
document why in its comment: kansoku attributes a session to the host of its first page and an
event to its own, which is what the chip means on each. `scopeQuery` needs no change, because
it rewrites only `acquisition` kinds, but its comment should say a site stays on the event.

Check the places that switch on kind. `segment-page.tsx` computes `population` for "Open in
explorer" as `event` only for `page`; a site segment's explorer query should be page views
(`event`), since a reader asking about a site most often wants traffic on it, so treat `site`
like `page` there (but keep key-event tiles, which `page` hides). `segmentSelects` gains a case
for `host`: "page views on this site, and visits that started on it". `SegmentExplanation`
gains a `site` paragraph (Milestone 2 writes the copy). `scope.test.ts` currently derives the
expected rule from the kinds `visit`/`acquisition`/`page`; extend it for `site`.

Add a test, `apps/web/src/features/reports/host-filter.test.ts`, that enumerates every Reports
figure and breakdown column (`WEB_FIGURES`, `ERROR_FIGURES`, the vitals figures and breakdowns,
`ERROR_BREAKDOWNS`, `WEB_BREAKDOWNS`, `marketingBreakdowns(["purchase"])`, and
`keyEventFigure` for a page and a conversion key event), applies a host filter through
`applyFilters` and `scopeQuery` exactly as the components do, and asserts that nothing is
blocked and that every resulting query has a `{dimension: "host", op: "eq"}` term and no
`session:host` term. This is IR-2's AC-3 at unit level; it fails today because `host` is not a
report dimension.

Update ADR-9 in place (`docs/adr/0009-report-filters-apply-only-where-kansoku-honours-them.md`)
to add the `site` kind and its rule, and run `okf validate docs/adr --strict`.

At the end of the milestone, `http://localhost:3000/reports?filter=%5B%7B%22dimension%22%3A%22host%22%2C%22value%22%3A%22docs.example.com%22%7D%5D`
shows the chip `Site: docs.example.com`, no tile says "Not available", and the vitest suite passes.

### Milestone 2: the Sites panel and the copy

In `breakdowns.ts`, add a Web breakdown `{ id: "sites", title: "Sites", icon: <a lucide icon such as AppWindowIcon or ServerIcon> }`
with one view grouped by `host`: `valueHeader: "Site"`, columns `VISITORS_COLUMN`,
`SESSIONS_COLUMN`, `PAGE_VIEWS_COLUMN`, and a `subtitle` that states both caveats in one
sentence, for example "A visit counts under the site of its first page; a person on two sites
is in both rows." Put it first in `WEB_BREAKDOWNS`, since a multi-site reader starts there.
The Web tab grid is three columns at `xl`, so four panels wrap; that is acceptable, but check
the screenshot. `segmentBreakdowns` already omits the view grouped by the segment's own
dimension, so a site's segment page drops the Sites panel automatically.

Rows link to the segment page because `host` is now a report dimension. The null row shows
"No site" through `valueLabel`.

Explain the attribution where a host filter is active. Add a short line under the chips in
`filter-chips.tsx` (or beside them in `reports-layout.tsx`), rendered only when a `host` filter
is present, with `data-testid="site-filter-note"`: "Sessions, bounce rate and session length
count a visit under the site of its first page; page views and visitors count each page on its
own site." Add the `site` paragraph to `SegmentExplanation` with the same meaning and the
non-additivity caveat.

Add Playwright coverage in `apps/web/e2e/reports/sites.spec.ts` against the fake: the Sites
panel lists the fake's three hosts plus "No site"; clicking `docs.example.com` opens the segment
page with `dimension=host`; "Filter all reports" produces the chip `Site: docs.example.com`;
reloading keeps it; the fake's request log (cleared with `POST /__fake/reset` first) shows every
`/metrics/*` request made while the chip is active carrying `host` `eq` `docs.example.com` and
none carrying `session:host`; removing the chip leaves the URL without `filter` and later
requests without `host`; the note appears only with the chip; the Marketing and Health tabs
under the chip show no "Not available" tile. Take light and dark screenshots of the Web tab with
the Sites panel and read them.

### Milestone 3: a real kansoku

Against a real kansoku (see Concrete Steps), seed one account with events on two hosts in one
`source_service`: a session `s-cross` whose first page view is on `a.gate.example` and whose
second is on `b.gate.example`, a session `s-b` entirely on `b.gate.example`, and one person
active on both hosts. Add a step to `apps/web/e2e/real/session.spec.ts` that seeds this and
asserts on the Sites panel: Sessions is 1 for `a.gate.example` and 1 for `b.gate.example`
(`s-cross` counted only under its first host), Page views is 1 for `a` and 2 for `b` (each view
under its own host), and Visitors on both rows include the person active on both. This is
IR-2's AC-4. Record the numbers in Progress.


## Concrete Steps

All commands run from the repository root,
`/Users/shinzui/Keikaku/bokuno/kansoku-project/kansoku-ui`, unless stated.

Focused checks while developing:

```bash
bun run test -- apps/web/src/features/reports
bun run check
```

`bun run check` runs the TypeScript compiler over every package, `oxlint`, and the formatter
check; it must print no errors. The full suite is `bun run test` (vitest).

Playwright against the fake (the config starts the fake on port 8090 and the dev server):

```bash
cd apps/web
bun run test:e2e -- reports/
```

For Milestone 3, run a real kansoku as described in `docs/user/` and in the gate notes of
earlier plans (for example `docs/plans/37-filter-a-user-s-event-history-by-site.md`, Milestone
3): from a separate clone at a short path, start its stack with
`KANSOKU_SERVER_PORT=18080` and process-compose on port 18081, issue a service key with
`kansoku-server issue-key --kind service --account <name>`, then, in `apps/web`, build and run
the real gate step:

```bash
cd apps/web
bun run build
PLAYWRIGHT_BASE_URL=http://127.0.0.1:3100 KANSOKU_BASE_URL=http://127.0.0.1:18080 \
  KANSOKU_SERVICE_TOKEN=<token> bun run test:e2e:real -g "Sites"
```

Each `/v1/batch` event must carry `receivedAt` and `context` (`{}` is fine), and a `page_view`
needs `properties.url`; ingested events take a few seconds to become readable.


## Validation and Acceptance

IR-2's acceptance criteria map onto this plan as follows. AC-1 (host is a filter, chip, URL,
removal, requests carry `host:eq` only while active): Milestone 2's Playwright spec. AC-2 (a Web
breakdown by host with visitors, sessions and page views whose rows select the host): Milestone
2's spec, using the fake's grouped answers. AC-3 (under a host filter every figure on every tab
is scoped, none silently unfiltered): Milestone 1's `host-filter.test.ts` for every figure and
column, and Milestone 2's request-log check and "no Not available tile" check. AC-4 (first-page
attribution for sessions, own-host for page views, and copy saying so): Milestone 3 against a
real kansoku, and the note and explanation copy from Milestone 2. AC-5 (rows not presented as
additive; a labelled no-host row): the panel has no total row and its bars are relative to the
largest row; the subtitle says a person can be in both rows; the null row reads "No site".

The whole change is accepted when `bun run test`, `bun run check`, and
`bun run test:e2e -- reports/` pass, Milestone 3's real step passes, and the screenshots show
the panel and note legible in both themes.


## Idempotence and Recovery

Every change is additive to the Reports feature; reverting the commits restores the previous
behaviour. A URL with a host filter opened by an older build is dropped by the URL schema's
`catch`, so links fail safe. The real-kansoku seed uses deterministic `eventId`s, so re-running
the step deduplicates instead of doubling counts.


## Interfaces and Dependencies

No new library. After Milestone 1, in `apps/web/src/features/reports/search.ts`:

```typescript
export type DimensionKind = "acquisition" | "visit" | "page" | "site"
// REPORT_DIMENSION_IDS includes "host"; REPORT_DIMENSIONS.host = { label: "Site", kind: "site" }
```

In `apps/web/src/features/reports/scope.ts`, `honours(population, "host")` is true for every
`Population`, and `scopeQuery` leaves `host` terms unchanged on every route. After Milestone 2,
`WEB_BREAKDOWNS` in `apps/web/src/features/reports/breakdowns.ts` starts with the `sites`
breakdown, whose single view groups by `host`. Kansoku must accept `host` in `groupBy` and
`filter` on sessions, acquisition, page-views, users and custom, which every kansoku since its
session-scoped dimensions (its IR-9) does.
