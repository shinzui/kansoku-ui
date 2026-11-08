---
id: 3
slug: build-the-reports-page
title: "Build the Reports page"
kind: master-plan
created_at: 2026-11-06T03:24:39Z
intention: "intention_01m6qe47bnetnv1vk9e30w358x"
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
      at: 2026-11-06T15:48:01Z
      mode: "implement"
      note: "Coordinate EP-19 implementation; registry and progress"
    - model: "claude-opus-5-5"
      harness: "claude-code"
      at: 2026-11-06T19:26:14Z
      mode: "implement"
      note: "Coordinate the IR-4, IR-5 and IR-6 gated milestones; registry and progress"
    - model: "claude-opus-5-5"
      harness: "claude-code"
      at: 2026-11-08T01:16:46Z
      mode: "update"
      note: "Hand the Health tab over to MasterPlan 4"
---

# Build the Reports page

This MasterPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.


## Vision & Scope

This repository is the web UI for **kansoku**, a self-hosted analytics service in the sibling
repository `mori://shinzui/kansoku` (checked out at `../kansoku`; its guides and source are cited
by project-relative path because Mori has no artifact-level URI for them yet). MasterPlans 1 and
2 (`docs/masterplans/1-build-the-kansoku-analytics-ui.md`,
`docs/masterplans/2-expand-the-chart-library-with-cohort-analyses-and-richer-chart-forms.md`)
are complete: a TanStack Start application in `apps/web` whose server is the only caller of
kansoku, a chart package `packages/charts` (`@kansoku-ui/charts`), a typed API package
`packages/api` (`@kansoku-ui/api`), and a deterministic fake kansoku in `packages/testing`.
Every kansoku metric route answers with one shape, a `MetricResult`:
`{metric, points: [{bucket, group, value}]}`.

The UI today has an **overview** (`/`, a fixed set of six tiles and three panels over the last
thirty closed days) and an **explorer** (`/explore`, one query per tab). Neither answers the
everyday web-analytics questions at a glance: how much traffic did the site get, from where, on
which pages and devices, how much of it converted, and how does a single source or page behave.
The owner asked for a **Reports** page modelled on the reports of Dataflare, an open-source
web-analytics product (source at https://github.com/ISNIT0/glass-analytics, cloned locally at
`/Users/shinzui/Keikaku/dashboards/glass-analytics`; live demo at
https://dataflare.dev/demo/#/reports?project=demo). Its reports are fixed compositions with
three tabs (Web, Marketing, Health), a period selector, a previous-period comparison on every
number, ranked tables whose rows drill into a page about one value, and "key events": events
marked as goals whose conversion rate is shown as a headline. A 2026-11-05 investigation compared
each part with kansoku's API and decided what to integrate; that decision is recorded below and
in `mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-4` to `IR-8`.

When this MasterPlan is complete, an analyst can:

- **Open `/reports` from the rail** and read the Web tab for a chosen period (7, 14, 30 or 90
  closed days, or last month): headline tiles for daily visitors, page views, sessions, bounce
  rate, session length and views per session, each with a sparkline and a change against the
  previous period; a main chart of the chosen measure with the previous period dashed behind
  it; and ranked tables of top, entry and exit pages, countries, and device class, browser and
  operating system. Every tile, chart and table opens the same query in the explorer.
- **Mark an event as a key event** (a conversion goal, or an event that is merely important)
  from its page in the event catalog, and see one tile per key event on the Reports page with
  the share of visitors who did it, its daily trend and its change, plus an overall
  "Converted" tile across all conversion goals.
- **Read the Marketing tab**: ranked tables of first-touch channels and of sources (referrer,
  UTM source, medium, campaign, landing page) with sessions, bounce rate and session length.
- **Click any row** of any table to open a page about that one value (for example the referrer
  `news.ycombinator.com` or the page `/pricing`), and from there **filter every report** by it.

Three improvement requests filed in kansoku complete the picture when they land, and each
child plan carries a final milestone gated on the request it needs:

- `mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-4` (unique users over a whole
  range) turns "daily visitors" into exact visitors for the period and adds a Visitors column
  to every table.
- `mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-5` (conversions attributed to
  first-touch acquisition) adds Converted and Rate columns to the channel and source tables and
  lets key-event tiles honour acquisition filters.
- `mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-6` (an `ai_assistant` channel)
  adds the "AI assistants" channel label.
- `mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-9` (session-scoped dimensions)
  lets page views and visitors honour source filters, so the page for one source also shows the
  pages its visitors viewed, its page views and its visitors.

Explicitly excluded, with reasons:

- **The Health tab** (JavaScript errors, broken pages, web vitals, slowest pages). Kansoku has
  no error or vital events and no percentile aggregation;
  `mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-7` and
  `mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-8` request them, and the browser
  SDK in `mori://shinzui/kansoku-ts` must capture them. A future child plan, *Build the Health
  tab of the Reports page*, will be written and added to the registry once both requests are
  implemented. It will also supersede the part of
  [ADR-7](../adr/0007-what-the-ui-deliberately-does-not-do.md) that excludes arbitrary
  percentiles. Until then no file exists for it.
- **"Not found" pages**: kansoku's `page_view` carries only a URL, no title or status.
- **Rage clicks, dead clicks and failed requests**: they come from session replay, which kansoku
  does not have.
- **"Show the SQL" and agent prompt cards**: kansoku exposes no SQL by design (ADR-7), and the UI
  has no agent integration. Every panel's "Open in explorer" is the way to see the exact query.
- **Any change to kansoku's endpoints**, per ADR-7: gaps become improvement requests.
- **Page views and top pages inside a source's sessions, until IR-9 lands.** Kansoku filters
  page views and users by each event's own attributes, never by the attributes of the session
  the event belongs to, so "the pages people from Hacker News viewed" has no honest answer today.
  Until IR-9 is implemented, the segment page shows what kansoku can answer for a source (its
  sessions, entry and exit pages, devices, countries) and says what it cannot; EP-20's IR-9
  milestone then adds the rest.


## Decomposition Strategy

The page splits by the question it answers, into three plans, ordered by what they share.

**EP-18 (the Reports page and its Web tab)** builds everything the other tabs stand on: the
route and its rail entry, the period and filter model in the URL, the rule that decides which
report filters a number can honour, exact reductions for rates over a period, the headline tile
strip, the main chart, the ranked table, and the Web tab's content. Every later plan reuses
these, so they belong to the first plan rather than to a separate foundation plan that would
produce nothing an analyst can see.

**EP-19 (key events)** is a self-contained loop: how a key event is stored as a kansoku saved
metric, how the event catalog marks and unmarks it, and how its tiles are drawn on the Reports
page. It touches the catalog and the saved-metric code that the other plans do not.

**EP-20 (the Marketing tab and the segment page)** adds the acquisition tables and the
drill-down page, and the "filter all reports" action that turns a row into a report filter. The
drill-down page belongs with Marketing because most drill-downs start from a source row and
because both need the same per-dimension knowledge of which numbers a filter can honour.

The improvement-request work is not a separate plan. Each request changes one or two figures
that one plan already owns, and adopting it means extending the API model, the fake kansoku and
those figures together; a gated final milestone in the owning plan keeps that change with the
code it affects.

Alternatives considered and rejected. *A separate foundation plan for the page shell, filter
model and table* (it would deliver no visible report and would have to guess the needs of the
tabs; the Web tab is the representative consumer that proves the shared pieces). *One plan per
tab including Health* (Health cannot start, and writing a plan against request parameters
kansoku has not named yet would need rewriting). *Folding key events into EP-18* (it would
double EP-18 and mix catalog and saved-metric changes into the page work). *Extending the
overview instead of adding a page* (the overview is a deliberately fixed composition over all
events, per ADR-7; the reports are web analytics with their own period and filters, and the two
coexist).

**Key events are stored as kansoku saved ratio metrics.** The owner chose this on 2026-11-05
over a kansoku-ui configuration file and over requesting a new kansoku resource. A key event is
a saved metric named `key:<role>:<event>` (`role` being `conversion` or `important`) whose
numerator is the unique users of the event and whose denominator is the unique users of
`page_view`. EP-19 defines the convention precisely and records it as an ADR.

**ADR context.** Local records, by path:

- [ADR-1](../adr/0001-the-start-server-is-the-only-kansoku-caller.md): the Start server is the
  only kansoku caller. Each figure is a server-function call through `metricQuery` in
  `apps/web/src/lib/queries.ts`, cached per connection.
- [ADR-2](../adr/0002-the-shell-owns-layout-sheets-and-the-tab-workspace.md): the shell owns
  layout and the right sidebar. Reports is an ordinary routed page in the shell, like the
  overview, not a tab kind; its state is the URL's search parameters.
- [ADR-3](../adr/0003-metricchart-is-the-single-chart-boundary.md): screens render results
  through the chart package. The ranked table is therefore added to `packages/charts` beside
  `ResultTable`, and reductions name themselves ("daily average").
- [ADR-5](../adr/0005-a-fake-kansoku-is-the-default-backend-and-a-real-one-gates-releases.md):
  every automated test runs against the fake; a session against a real kansoku gates the
  release, and someone looks at the pages.
- [ADR-7](../adr/0007-what-the-ui-deliberately-does-not-do.md): no endpoint changes, no SQL, no
  persisted dashboards. The Reports page is a fixed composition, like the overview.
- [ADR-8](../adr/0008-a-chart-may-combine-several-aggregate-answers.md): one presentation may
  combine up to eight independent answers joined in the browser. The ranked table and the
  derived tiles (bounce rate, views per session) rely on it.

Cross-repository: `mori://shinzui/kansoku/okf/adrs/concepts/ADR-9` (bounded, complete-or-error
answers of at most 10,000 points), `mori://shinzui/kansoku/okf/adrs/concepts/ADR-13`
(server enrichment and first-touch acquisition) and
`mori://shinzui/kansoku/okf/adrs/concepts/ADR-12` (whole retained web sessions), which define
what the session and acquisition figures mean.

New ADRs this initiative creates: EP-18 records **how report filters apply** (which figures can
honour a filter on which dimension, and that the others say so instead of showing unfiltered
numbers); EP-19 records **the key-event convention**.


## Exec-Plan Registry

| # | Title | Path | Hard Deps | Soft Deps | Status |
|---|-------|------|-----------|-----------|--------|
| 18 | Build the Reports page and its Web tab | docs/plans/18-build-the-reports-page-and-its-web-tab.md | None | None | Complete |
| 19 | Mark key events and show their conversion on the Reports page | docs/plans/19-mark-key-events-and-show-their-conversion-on-the-reports-page.md | EP-18 M1 | EP-20 | Complete |
| 20 | Build the Marketing tab and the segment drill-down page | docs/plans/20-build-the-marketing-tab-and-the-segment-drill-down-page.md | EP-18 M3 | EP-19 | Complete |

Status values: Not Started, In Progress, Complete, Cancelled.
Hard Deps and Soft Deps reference other rows by their # prefix (e.g., EP-1, EP-3).
A whole-child hard dependency requires that child to be Complete. If only a milestone's
accepted output is needed, name it explicitly (e.g., EP-1 M1) and explain it below.

Each plan also has external, request-gated milestones that are not part of its initial
acceptance (see Dependency Graph). A plan is Complete when its ungated milestones are accepted;
its gated milestones are tracked in Progress below until the request lands, and the registry
row returns to In Progress while one is being implemented.


## Dependency Graph

EP-18 comes first. Its milestone M1 delivers the `/reports` route, the period and filter search
model (`apps/web/src/features/reports/search.ts`), the filter-scope rule
(`apps/web/src/features/reports/scope.ts`) and the headline tile strip. Its milestone M3
delivers the ranked table in `packages/charts`. EP-19 needs only M1 (a page to put its tiles on
and the scope rule that says when they apply), so it may start as soon as M1 is accepted. EP-20
needs M3 (the ranked table and its row-link slot) and so starts after EP-18's M3. EP-19 and
EP-20 can then proceed in parallel.

EP-19 and EP-20 are softly coupled in one place: the Marketing tab shows the key-event tiles
under its headline strip, as the Web tab does. Whichever of the two lands second adds the tiles
to the Marketing tab, by rendering `KeyEventTiles` from
`apps/web/src/features/reports/key-events/key-event-tiles.tsx` in
`apps/web/src/features/reports/marketing-tab.tsx`. Both plans state this.

Request-gated milestones. Check a request's status in
`../kansoku/docs/improvement-requests/` (the `status` field of the file named in each plan) and
in kansoku's query guide before starting; a gated milestone starts only when kansoku has
implemented the request on a commit kansoku-ui can test against, and its first step is to read
the parameter names kansoku actually chose.

- IR-4 → EP-18's gated milestone adds the whole-range grain to `packages/api` and the fake, and
  switches the Web tab to exact visitors. EP-20's IR-4 milestone (Visitors columns in the
  acquisition tables) hard-depends on it.
- IR-5 → EP-20's gated milestone adds the conversion measure to `packages/api` and the fake and
  adds the Converted and Rate columns. EP-19's gated milestone (key-event tiles under
  acquisition filters) hard-depends on it.
- IR-6 → EP-20's gated milestone adds the channel label and the fake's vocabulary value.
- IR-9 → EP-20's gated milestone adds the session-scoped dimensions to `packages/api` and the
  fake, and changes the filter-scope rule so that `event` figures honour acquisition filters
  through them. It touches EP-18's `scope.ts` and figures, so EP-18 must be Complete first; the
  key-event tiles of EP-19 are unaffected (their population stays as EP-19 defines it).


## Integration Points

**The report search model** (`apps/web/src/features/reports/search.ts`): the period (`from`,
`to`) and the list of report filters (`filter`, an array of `{dimension, value}` objects that
TanStack Router serializes as JSON) in the URL of every Reports route. Defined by EP-18; EP-20
adds the segment page's own parameters (`dimension`, `value`, `tab`) in its route file and produces filters through "Filter all reports"; EP-19
reads it. No other plan changes the parameter names.

**The filter-scope rule** (`apps/web/src/features/reports/scope.ts`): which report dimensions a
figure can honour, by the figure's population (`session` for the sessions and acquisition routes,
`event` for page-views, users and custom). Defined by EP-18 and recorded in its ADR; EP-19 adds
a third population, `conversion`, for key-event tiles (none until IR-5); EP-20 uses it for the
segment page and the Marketing tables, and its IR-9 milestone is the only change to which
dimensions the `event` population honours: an acquisition filter is then sent to event routes
as the session-scoped dimension kansoku defines (for example `session:channel`). The representative check is EP-18's acceptance test that
a `channel` filter applies to the sessions tile and marks the page-views tile as not filterable.

**The tile strip and figure model** (`apps/web/src/features/reports/figures.ts`,
`headline-strip.tsx`): a figure is a title, a value kind, the query for a period and filters, how
it reduces, and its population. Defined by EP-18; EP-19 and EP-20 add figures.

**The ranked table** (`packages/charts/src/ranked-table.tsx`, exported from
`@kansoku-ui/charts`): a composed answer (one part per column, joined on one grouping dimension)
drawn as a sorted table with a share bar in the first numeric column and an optional link per
row. Defined by EP-18; EP-20 supplies row links to the segment page and new columns.

**The exact weighted reduction** (`weightedReduce` in `packages/charts/src/transform/reduce.ts`)
and the stat tile's precomputed headline option (`statHeadline` in
`packages/charts/src/options.ts`). Defined by EP-18; used by EP-20 for bounce rate and session
length per row and per tile.

**Key-event helpers** (`apps/web/src/features/reports/key-events/`): the name convention, the
parser that recognises a saved metric as a key event, and the hook that lists them. Defined by
EP-19; EP-20 reads the conversion events from it in its IR-5 milestone.

**The API model and the fake for request parameters** (`packages/api/src/query/model.ts`,
`packages/api/src/query/search.ts`, `packages/testing/src/fake/metrics/series.ts` and
`custom.ts`): the whole-range grain is added by EP-18's IR-4 milestone, the conversion measure
by EP-20's IR-5 milestone, the session-scoped dimensions (`packages/api/src/query/dimensions.ts`
and the fake's filter and grouping in `packages/testing/src/fake/metrics/shared.ts`) by EP-20's
IR-9 milestone. Each later consumer uses them unchanged.

**The rail and links** (`apps/web/src/shell/navigation.ts`, `apps/web/src/lib/links.ts`): EP-18
adds the `reports` section and `links.reports`; EP-20 adds `links.reportsMarketing` and
`links.reportSegment`.


## Progress

Created 2026-11-06. EP-18's ungated milestones M1 to M3 were accepted on 2026-11-06: the page,
the search model, the filter-scope rule recorded as
[ADR-9](../adr/0009-report-filters-apply-only-where-kansoku-honours-them.md), the headline
tiles, the main chart, and the ranked table with the Web tab's panels. Note for EP-20:
`RankedTable`'s `rowHref` returns a path string (a React Aria row link), not router `LinkProps`;
see EP-18's Decision Log.

EP-19's ungated milestones M1 to M3 were accepted on 2026-11-06: key events are saved ratio
metrics ([ADR-10](../adr/0010-key-events-are-kansoku-saved-ratio-metrics.md)), marked from the
event page, and drawn as a second row of tiles on the Web tab with the `conversion` population
(honours no filter until IR-5).

EP-20's ungated milestones M1 and M2 were accepted on 2026-11-06: the Marketing tab (with
`KeyEventTiles`, since EP-19 landed first), the segment page at `/reports/segment`, row links on
every Reports table, and "Filter all reports"; ADR-9 records the segment rule. Every child's
ungated work is complete; what remains is gated on kansoku and on the release gate below.

Request-gated milestones. Kansoku's request files still read IR-4, IR-5 and IR-6 `accepted` and
IR-9 `completed`, but kansoku delivered all four on 2026-11-06 (its plans 60, 56, 58 and 59 are
complete, at `c77ebba`), with the parameter names the requests proposed, so every gate is open:

- EP-18 — IR-4, exact visitors: accepted 2026-11-06 as EP-18's M4, against the fake (the
  whole-range grain is `QueryGrain`'s `none` in `packages/api`, the fake and the explorer).
- EP-19 — IR-5, key-event tiles under acquisition filters (also needs EP-20's IR-5 milestone):
  accepted 2026-11-06 as EP-19's M4, against the fake. Filtered tiles use the acquisition
  conversion rate grouped by the filtered dimension; unfiltered tiles keep the saved ratio,
  because kansoku's acquisition route has no ungrouped answer (ADR-10).
- EP-20 — IR-4 Visitors columns (M3), IR-6 AI assistants (M5) and IR-5 Converted and
  Conversion rate columns (M4): accepted 2026-11-06 against the fake. IR-9 (page views, visitors and top pages under source filters and on source segment
  pages): accepted 2026-11-06 as EP-20's M6, against the fake; its real-kansoku comparison is
  part of the release gate.

Every request-gated milestone is accepted as of 2026-11-06; EP-18 to EP-20 are Complete with
all their milestones. What remains is the release gate, whose real-session steps now also
compare whole-range visitors, conversions by channel and a filtered key-event tile with direct
kansoku answers.

Release gate, after EP-18 to EP-20 are Complete:

- [ ] A session against a real kansoku (see `apps/web/e2e/real/session.spec.ts` and
  `docs/plans/10-package-the-application-for-deployment.md` for how it is run) opens the Web and
  Marketing tabs, a segment page, and a key event's tile; the screenshots are read in both
  themes, and the numbers agree with direct `curl` queries for the same period, including a
  channel-filtered page-view total against `/metrics/page-views` with `session:channel`.


## Surprises & Discoveries

- 2026-11-06 (EP-19): `StatTile` now takes a `caption` and a node title, and `ReportFigure` an
  `icon`, `iconLabel` and a `caption` from `combine`. EP-20's figures may use them; the headline
  strip breaks titles after underscores so long identifiers do not run under the explorer
  button. The fake answers every ratio independently, so its key-event numbers are not
  consistent with one another (Converted can be below a goal's rate).
- 2026-11-06 (EP-20): shared pieces EP-18 owns changed under EP-20: `BreakdownPanel` takes the
  `tab` its row links return to and de-duplicates queries its columns share; `RankedTable` wraps
  headers in narrow tables; `MainChart` opens on a measure the filters allow; and the Reports
  layout keeps only report keys from its search and matches tab links exactly (TanStack's `Link`
  otherwise marks `/reports` current on every child page). The gated milestones that touch
  these files should start from the current code, not from EP-18's plan text.
- 2026-11-06 (EP-20 M6): kansoku completed IR-9 (`0654b8c`) and, the same day, IR-8 (client
  error and web-vital events). IR-7 (percentiles) is still `proposed`, so the Health plan still
  waits. The `session:` dimension is now part of `packages/api`'s `Dimension`, the explorer and
  the fake; an acquisition report filter reaches event routes through `scopeQuery` in
  `apps/web/src/features/reports/scope.ts` (ADR-9). Key-event tiles are unchanged, as planned.
- 2026-11-06: kansoku has already started IR-7 (percentile aggregation) as its ExecPlan 55
  (`mori://shinzui/kansoku/plans/55-add-percentile-aggregation-to-custom-metrics`), so the
  Health tab may become plannable sooner than IR-8 alone suggests.


- 2026-11-06 (gated milestones): kansoku delivered IR-4, IR-5 and IR-6 (its plans 60, 56, 58)
  while their request files still read `accepted`; the gated milestones started on the evidence
  of kansoku's completed plans and acceptance runs at `c77ebba`, which is what "implemented on a
  commit kansoku-ui can test against" asks. IR-7 (percentiles, kansoku plan 55) and IR-8 are both
  delivered too, so the Health plan this MasterPlan defers can now be written.
- 2026-11-06 (EP-19, EP-20): `/metrics/acquisition` is always grouped (`channel` by default), so
  no single conversion rate exists for an unfiltered period. EP-20's tables are unaffected (they
  are grouped); EP-19's filtered key-event tiles group by the filtered dimension, and its
  unfiltered tiles keep the saved ratio (ADR-10). An ungrouped acquisition answer would be a new
  improvement request.
- 2026-11-06 (all children): Playwright against the dev server failed tests at random once the
  Reports pages made more requests, because Vite replays a closed page's aborted request as an
  error on the next page (FRIC-4, recorded under EP-18). The Playwright dev server now runs
  without the overlay; every child's browser tests depend on that.

## Decision Log

- Decision: Build Reports as a new routed page (`/reports`) beside the overview, with Web and
  Marketing tabs and a segment page; leave the Health tab out until IR-7 and IR-8 land.
  Rationale: the owner's 2026-11-05 review of Dataflare's reports against kansoku's API; Health
  needs events, an SDK change and an aggregation kansoku does not have.
  Date: 2026-11-06
- Decision: Store key events as kansoku saved ratio metrics named `key:<role>:<event>`.
  Rationale: chosen by the owner on 2026-11-05; it needs no kansoku-ui persistence (ADR-7) and
  no new kansoku resource, and the ratio is exactly the tile's headline.
  Date: 2026-11-06
- Decision: Show only figures whose population honours the active report filters, and say so on
  the others, rather than showing unfiltered numbers beside filtered ones.
  Rationale: kansoku filters events by their own request attributes but sessions by their
  first-touch attributes; a `channel` filter on page views would select only landing pages.
  Date: 2026-11-06
- Decision: Adopt each improvement request as a gated final milestone in the plan that owns the
  affected figures, not as a separate plan, and write the Health plan only after its requests
  land.
  Rationale: the request parameter names are kansoku's to choose; plans written against guessed
  names would need rewriting.
  Date: 2026-11-06

- Decision: File `mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-9` for
  session-scoped dimensions and adopt it as a gated milestone in EP-20 instead of leaving the gap
  as an exclusion.
  Rationale: the owner asked on 2026-11-06 for the request and the plan update; a source's page
  without its page views and pages is the largest remaining hole in the segment page.
  Date: 2026-11-06

- Decision: Plan the Health tab in its own MasterPlan,
  `docs/masterplans/4-build-the-health-tab-of-the-reports-page.md`, rather than as a fourth child
  here. It supersedes this plan's "future child plan, *Build the Health tab of the Reports page*".
  Rationale: IR-7 and IR-8 are delivered and kansoku-js 0.1.1 captures errors and vitals, so the
  tab is plannable; it needs two new kansoku requests (IR-13, IR-14), its own release gate and its
  own intention, while this MasterPlan is complete apart from its release gate.
  Date: 2026-11-08

Revision 2026-11-06: added IR-9 (session-scoped dimensions) as a request EP-20 adopts in a new
gated milestone, turned the "page views inside a source's sessions" exclusion into that gated
work, corrected the report search model's filter encoding to match EP-18, and noted kansoku's
plan for IR-7.


## Outcomes & Retrospective

2026-11-06, interim. All three children's ungated milestones are complete: the Reports page
with its Web and Marketing tabs, key events marked from the catalog and shown as tiles, and a
segment page for any row, with ADR-9 (report filters and segments) and ADR-10 (key events)
recording the durable decisions; IR-9's gated milestone also landed once kansoku completed it.
The initiative is not complete: the other request-gated milestones wait on kansoku (IR-4, IR-5,
IR-6, all `accepted`), and the release gate (a real-kansoku session read in both themes) has not
run. No friction was recorded under any child, so there is
no recurring friction to cite. The ADR distillation pass is due when the gated work and release
gate are done.

2026-11-06, later. Kansoku delivered IR-4, IR-5 and IR-6, and every gated milestone landed:
exact whole-range visitors and Visitors columns (EP-18 M4, EP-20 M3), the AI assistants channel
(EP-20 M5), Converted and Conversion rate by source (EP-20 M4), and key-event tiles that honour
source and device filters, also on segment pages (EP-19 M4). ADR-9 and ADR-10 record the changed
rules. The initiative is complete except for the release gate. One friction entry was recorded
(FRIC-4, the dev server's replayed aborted request, under EP-18); it did not recur under another
child as a separate entry, though every child's browser tests met it.
