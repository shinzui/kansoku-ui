---
id: 19
slug: mark-key-events-and-show-their-conversion-on-the-reports-page
title: "Mark key events and show their conversion on the Reports page"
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
      at: 2026-11-06T15:48:01Z
      mode: "implement"
      note: "Implement M1 to M3: key-event convention, marking, tiles; ADR-10"
    - model: "claude-opus-5-5"
      harness: "claude-code"
      at: 2026-11-06T19:26:14Z
      mode: "implement"
      note: "M4 (IR-5): key-event tiles honour source and device filters"
---

# Mark key events and show their conversion on the Reports page

This ExecPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.
Record friction met while implementing in the friction-log bundle as it occurs (see FRICTION.md).


## Purpose / Big Picture

A *key event* is an event that matters to the business: a **conversion goal** such as
`user_registered` or `subscription_started`, or an **important** event worth watching that is
not a goal. After this plan, an analyst can open an event's page in the event catalog
(`/events/<name>`), mark it as a conversion goal or as important, and see on the Reports page
one tile per key event: the share of the period's visitors who did it, a sparkline of how many
people did it each day, and the change against the previous period. A "Converted" tile shows
the share of visitors who reached any conversion goal. The catalog lists which events are key
events.

To see it working: start the fake kansoku and the app, open `/events/user_registered`, choose
"Conversion goal" under "Key event", open `/reports`, and read the new "user_registered" tile
and the "Converted" tile. Unmark the event and the tiles disappear.

This plan is a child of `docs/masterplans/3-build-the-reports-page.md`. It needs the Reports
page from `docs/plans/18-build-the-reports-page-and-its-web-tab.md` (milestone M1).


## Progress

- [x] M1 — The key-event convention, its parser, the hook that lists key events, and the ADR.
  Accepted 2026-11-06: `convention.test.ts` (build, parse, eight rejections, sorting and
  duplicates) and the `allDefinitionsQuery` paging tests in `apps/web/src/lib/queries.test.ts`
  pass; [ADR-10](../adr/0010-key-events-are-kansoku-saved-ratio-metrics.md) validates strictly.
- [x] M2 — Marking and unmarking from the event page, and the catalog column.
  Accepted 2026-11-06: `apps/web/e2e/reports/key-events.spec.ts` (mark, re-mark, unmark; badge
  in the server HTML; `page_view` not markable; the limit of eight; a mis-shaped `key:` metric;
  kansoku's `invalid_metric` shown) passes, as do the `catalog` and `saved` projects.
- [x] M3 — Key-event tiles and the Converted tile on the Reports page (and on the Marketing tab
  if `docs/plans/20-build-the-marketing-tab-and-the-segment-drill-down-page.md` has added it).
  Accepted 2026-11-06: the Reports-page tests in `apps/web/e2e/reports/key-events.spec.ts`
  (three tiles with rates, deltas and captions; their values in `GET /reports` HTML, nine
  `stat-value`s in all; blocked under a `device_class` filter; explorer opens daily people; the
  empty state links to `/events`; a mis-shaped `key:` metric draws no tile) pass, with the full
  fake-backed suite (274 tests) and 630 unit tests. Screenshots read in both themes. The
  Marketing tab does not exist yet, so plan 20 adds `KeyEventTiles` to it.
- [x] M4 (gated on `mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-5` and on the
  IR-5 milestone of `docs/plans/20-build-the-marketing-tab-and-the-segment-drill-down-page.md`) —
  key-event tiles that honour acquisition and visit filters.
  Accepted 2026-11-06 against the fake: with a `channel` or a `device_class` filter the three
  tiles show a percentage captioned "of these visitors", with a page filter they say why they
  are not available, and a filtered tile opens in the explorer as acquisition converted users
  (`key-events.spec.ts`); a source's segment page shows the tiles, in its server HTML, and a
  page's segment page shows none (`segment.spec.ts`); the queries and the combine are unit-tested
  (`key-events/figures.test.ts`, `scope.test.ts`). ADR-9 and ADR-10 are updated. The plan's
  "same value as a direct `curl` with no filter" became a filtered comparison, a new
  real-session step that reads existing goals and runs at the release gate (see Decision Log).


## Surprises & Discoveries

- The fake kansoku answers every ratio with an independent seeded value, so on the fake
  "Converted" can be lower than one of its goals (33% beside 91% in the 2026-11-06
  screenshots). Against a real kansoku Converted is at least the largest goal's rate. Nobody
  should read the fake's key-event numbers as consistent with each other.
- 2026-11-06 (M4): `/metrics/acquisition` is always grouped (an omitted `groupBy` means
  `channel`, `requestedGroupingWith … ["channel"]` in kansoku's `Kansoku.Metrics.Query`), and
  per-group conversion rates cannot be recombined into one when a group converts nobody (the
  population behind a zero rate is unknown). So the plan's "switch every tile to that measure,
  ungrouped" cannot be done for an unfiltered tile. A filtered tile can group by the dimension
  its first filter fixes, leaving one group whose rate is exact.
- Event names have no spaces, so a long one (`subscription_started`) ran under the tile's
  explorer button. Titles now carry a `<wbr>` after each underscore and may break anywhere as a
  last resort; this applies to every headline tile with an icon.


## Decision Log

- Decision: A key event is stored as a kansoku saved ratio metric named
  `key:<role>:<event>`, with `role` `conversion` or `important`; its numerator is the unique
  users of the event and its denominator the unique users of `page_view`.
  Rationale: the owner chose saved metrics on 2026-11-05 over a kansoku-ui configuration and over
  a new kansoku resource; kansoku-ui stores nothing (ADR-7), and the ratio is exactly the tile's
  headline over the period.
  Date: 2026-11-06
- Decision: At most eight key events.
  Rationale: each tile costs three kansoku queries; eight keeps the strip readable and the load
  bounded, in the spirit of ADR-8's eight-part limit.
  Date: 2026-11-06
- Decision: Until IR-5, key-event tiles honour no report filter and show the blocked state when
  any filter is active.
  Rationale: kansoku filters each event by its own request; conversion events are often sent by
  a server with no device, country or referrer, so any filter would drop them and show a false
  zero.
  Date: 2026-11-06
- Decision: The sparkline and caption of a key-event tile are always daily unique people, even
  when the period is drawn by week.
  Rationale: the caption says "<n> people on an average day", which weekly buckets could not
  give; this matches the Daily visitors tile. A 366-day period is 366 points, far under
  kansoku's bound.
  Date: 2026-11-06
- Decision: `StatTile` gains a `caption` slot and accepts a node as its title; `ReportFigure`
  gains `icon`, `iconLabel`, and an optional `caption` from `combine`.
  Rationale: the tile must say what its percentage is of ("of visitors · 1,672 people on an
  average day") and show the role; a caption inside the card keeps ADR-3's rule that tiles are
  drawn by the chart package.
  Date: 2026-11-06
- Decision: When two saved metrics mark the same event, the conversion goal wins and the other
  is listed as not a key event on the event's page.
  Rationale: kansoku's unique names allow `key:conversion:x` and `key:important:x` together; one
  tile per event keeps Converted and the strip unambiguous.
  Date: 2026-11-06


- Decision (M4): Unfiltered tiles keep the saved ratio (share of page viewers who did the event);
  filtered tiles use `/metrics/acquisition?measure=conversion_rate&timeGrain=none` grouped by the
  first filter's dimension, with `converted_users` per day as the sparkline and "of these
  visitors · <n> people" as the caption; the `conversion` population honours what `session`
  honours.
  Rationale: kansoku has no ungrouped acquisition answer (Surprises), so one definition for both
  is not available; each tile is compared only with itself, and its caption says which question
  it answers. An improvement request for an ungrouped acquisition answer, or a population
  measure, would let the two converge.
  Date: 2026-11-06
- Decision (M4): The segment page now shows key-event tiles, except for a page segment.
  Rationale: plan 20 left them out only because they honoured no filter; a source's or device's
  segment is now exactly the question they answer, and a page filter would block every tile.
  Date: 2026-11-06

## Outcomes & Retrospective

2026-11-06, M1 to M3 (the ungated milestones) complete. An analyst marks an event as a
conversion goal or as important from `/events/<name>`; the mark is a saved ratio metric in the
account ([ADR-10](../adr/0010-key-events-are-kansoku-saved-ratio-metrics.md)), badged in the
catalog and in `/saved-metrics`. The Web tab shows a second row of server-rendered tiles,
"Converted" and one per key event, each the exact share of the period's visitors with the daily
people as its sparkline and caption; under any report filter they show the blocked state with
the reason, recorded as the `conversion` population in
[ADR-9](../adr/0009-report-filters-apply-only-where-kansoku-honours-them.md).

Left: M4, gated on kansoku's IR-5 and on plan 20's IR-5 milestone; and rendering
`KeyEventTiles` on the Marketing tab, which plan 20 does because it lands second. No friction
was recorded under this plan. The real-session step reports the key-event tiles, or that there
are none, and never marks an event; it runs at the MasterPlan's release gate.

2026-11-06, M4 complete. Kansoku delivered IR-5 the same day. Under a source or device filter,
and on a source's or device's segment page, every key-event tile is the exact share of the
people those first visits brought who did the event, conversions sent from a server included;
only a page filter blocks them. The unfiltered tile keeps its saved-ratio definition, because
kansoku's acquisition route is always grouped; the two are told apart by their captions, and
ADR-10 records why. Only the real-session comparison remains, at the release gate. No friction
was recorded for M4.


## Context and Orientation

**The repository** is a Bun workspace: `apps/web` (TanStack Start application, routes in
`apps/web/src/routes/`, features in `apps/web/src/features/`), `packages/api`
(`@kansoku-ui/api`: query model and wire schemas), `packages/charts` (`@kansoku-ui/charts`:
everything that draws a kansoku answer), `packages/ui` (`@kansoku-ui/ui`: components) and
`packages/testing` (a deterministic fake kansoku used by development and every test). The
application's server is the only caller of kansoku: the browser calls typed server functions in
`apps/web/src/server/kansoku.ts`, wrapped as TanStack Query options and mutation hooks in
`apps/web/src/lib/queries.ts`.

**Saved metrics.** Kansoku (`../kansoku/docs/guides/query-metrics.md`, section "Custom
metrics") stores account-scoped *metric definitions*: `POST /metric-definitions` creates one,
`PUT /metric-definitions/{id}` replaces it, `DELETE` removes it, and `GET
/metric-definitions?first=100&after=<cursor>` lists them in pages (Relay style: `edges` and
`pageInfo.hasNextPage`/`endCursor`, at most 100 per page). Names are unique within an account,
1..200 characters; a duplicate name is HTTP 400 `invalid_metric`. A *ratio* definition is
`{name, description, numerator, denominator}` where each side is a simple definition
`{name, eventNames, aggregation, aggregationProperty, filters, groupBy, timeGrain}` with empty
`groupBy` and `null` `timeGrain`. Running `GET /metrics/custom?metric=<name>&from&to` returns one
unbucketed point (`bucket: null`) whose value is numerator ÷ denominator over the whole range;
with `unique_count` on both sides that is "unique users who did the event ÷ unique users who
viewed a page", exact over the period. Ad hoc, `GET /metrics/custom?events=a,b&aggregation=ratio&denominatorEvents=page_view`
gives the same ratio for users who did any of `a`, `b`; and
`events=a&aggregation=unique_count&timeGrain=day` gives the daily unique users of `a`.

In kansoku-ui the wire types are in `packages/api/src/wire/definition.ts` (`RatioMetric`,
`MetricDefinition`, `SavedMetric`, `isRatioDefinition`), the queries and mutations in
`apps/web/src/lib/queries.ts` (`definitionsQuery(connectionId, page)`, `useCreateDefinition`,
`useUpdateDefinition`, `useDeleteDefinition`, which invalidate the cached definitions), and the
saved-metrics screens in `apps/web/src/features/definitions/` (list at `/saved-metrics`, detail
at `/saved-metrics/$id`). `apps/web/src/features/definitions/definition-schemas.ts` shows how
the app names ratio sides (`"<name> numerator"`, `"<name> denominator"`). The fake kansoku
stores definitions in memory (`packages/testing/src/fake/store.ts`), answers a saved ratio with
one value per group (`packages/testing/src/fake/metrics/custom.ts`), and is reset by tests.

**The event catalog.** `/events` lists the events kansoku's schema registry publishes
(`apps/web/src/features/catalog/catalog-table.tsx`, rows built by `catalogRows` in
`apps/web/src/features/catalog/dimensions.ts`), and `/events/$name` shows one event
(`apps/web/src/features/catalog/event-detail.tsx`) with "Explore this event" and "Count this
event" buttons.

**The Reports page** comes from `docs/plans/18-build-the-reports-page-and-its-web-tab.md`.
What this plan uses from it, under `apps/web/src/features/reports/`: `search.ts`
(`ReportSearch`, `ReportFilter`, `resolvePeriod`, `grainFor`), `scope.ts` (`Population`,
`honours`, `applyFilters`: a figure applies only the report filters its population honours and
otherwise shows a "Not available with a <Dimension> filter" state), `figures.ts` (`ReportFigure`:
title, value kind, population, queries, `combine`, `explore`), `headline-strip.tsx`
(`HeadlineStrip({figures})`, tiles with `data-testid="report-tile-<id>"`), `web-tab.tsx` (the
Web tab, which renders the headline strip and then the main chart), and the route loader in
`apps/web/src/routes/_shell/reports/index.tsx`, which prefetches the headline queries on the
server. `useOpenInExplorer()` (`apps/web/src/features/overview/open-in-explorer.ts`) opens a
query in an explorer tab. The ADR written by plan 18 under `docs/adr/` ("Report filters apply
only where kansoku honours them") states the filter-scope rule this plan extends.

**ADRs.** [ADR-1](../adr/0001-the-start-server-is-the-only-kansoku-caller.md): kansoku is
reached only through server functions. [ADR-3](../adr/0003-metricchart-is-the-single-chart-boundary.md):
tiles render through `StatTile` from `@kansoku-ui/charts`. [ADR-7](../adr/0007-what-the-ui-deliberately-does-not-do.md):
the UI persists nothing of its own, which is why key events live in kansoku.
[ADR-8](../adr/0008-a-chart-may-combine-several-aggregate-answers.md): a presentation joins at
most eight answers. The filter-scope ADR from plan 18.


## Plan of Work

### Milestone 1: the convention, the parser and the list

Create `apps/web/src/features/reports/key-events/convention.ts`:

```typescript
export type KeyEventRole = "conversion" | "important"
export interface KeyEvent {
  id: string          // the saved metric's id
  event: string
  role: KeyEventRole
  description: string
  metricName: string  // key:<role>:<event>
}
export const MAX_KEY_EVENTS = 8
export function keyEventName(role: KeyEventRole, event: string): string
export function keyEventDefinition(role: KeyEventRole, event: string, description: string): RatioMetric
export function parseKeyEvent(saved: SavedMetric): KeyEvent | null
```

`keyEventDefinition` builds `{name: "key:<role>:<event>", description, numerator: {name:
"<name> numerator", eventNames: [event], aggregation: "unique_count", aggregationProperty:
null, filters: [], groupBy: [], timeGrain: null}, denominator: {… eventNames: ["page_view"] …}}`.
`parseKeyEvent` returns a `KeyEvent` only when the name matches
`^key:(conversion|important):(.+)$`, the definition is a ratio, the numerator's `eventNames` is
exactly `[event]` with `unique_count` and no filters, and the denominator is exactly
`["page_view"]` with `unique_count` and no filters; anything else (including a saved metric
someone edited by hand) is not a key event. Unit-test both directions and each rejection.

Add `allDefinitionsQuery(connectionId)` to `apps/web/src/lib/queries.ts`: a query that calls
`listDefinitions` with `first: 100` and follows `pageInfo.endCursor` while `hasNextPage`, up to
ten pages, returning every saved metric; its key is under `[...connectionKey(id),
"definitions", "all"]` so the existing definition mutations invalidate it. Create
`apps/web/src/features/reports/key-events/use-key-events.ts` exporting `useKeyEvents()`: the
parsed key events sorted with conversion goals first, then by event name, plus the saved
metrics that use the `key:` prefix but failed to parse (so the UI can say so).

Write the ADR (follow `agents/skills/exec-plan/ADR.md`; the handle comes from
`okf id next docs/adr --profile docs/adr/profile.dhall ADR`): "Key events are kansoku saved
ratio metrics", stating the name, the exact shape, that parsing is strict, the limit of eight,
and the rejected alternatives (a kansoku-ui file, which ADR-7 excludes; a new kansoku resource
or a tag field on saved metrics, which may be requested from kansoku later if the naming
convention proves fragile).

Acceptance for M1: unit tests for the convention and the paging query pass; the ADR validates.

### Milestone 2: marking key events

In `apps/web/src/features/catalog/event-detail.tsx` add a "Key event" section below the header:
a `ToggleGroup` (single selection) of "Not a key event", "Conversion goal" and "Important", the
current choice read from `useKeyEvents()`, and a one-line explanation ("Conversion goals count
toward Converted on the Reports page; important events are shown but not counted"). Choosing a
role on an unmarked event calls `useCreateDefinition` with `keyEventDefinition(role, name, "")`;
changing the role calls `useUpdateDefinition` with the new name and the existing description;
choosing "Not a key event" calls `useDeleteDefinition`. While a mutation runs, the group is
disabled; on failure the section shows the kansoku problem (for example `invalid_metric` when a
different saved metric already holds that name, with a link to it via `links.definition(id)`).
When eight key events exist, roles on unmarked events are disabled with the reason. Mark
`page_view` as not markable (its rate would always be 100%). Link "Edit description" to the
saved metric's page when the event is marked.

In the catalog table, add a "Key event" column showing a `Badge` ("Conversion" or "Important")
from `useKeyEvents()`; in `apps/web/src/features/definitions/definitions-page.tsx`, show the same
badge beside saved metrics that parse as key events, so it is clear why they exist.

Acceptance for M2: in `apps/web/e2e/reports/key-events.spec.ts`, marking `user_registered` as a
conversion goal shows the badge in `/events` and a saved metric `key:conversion:user_registered`
in `/saved-metrics`; switching to "Important" renames it; unmarking removes it.

### Milestone 3: the tiles

Create `apps/web/src/features/reports/key-events/key-event-tiles.tsx` exporting
`KeyEventTiles()`. It builds one `ReportFigure` per key event, with population `conversion`:
queries are (1) custom `metric: "<metricName>"` over the period (unbucketed ratio) and (2)
custom `events: [event]`, `aggregation: "unique_count"` at the period's grain; `combine`
returns the second answer as the sparkline series and the first answer's single value as the
headline; value kind `ratio`; title the event name with a small role icon (lucide `Flag` for a
goal, `Star` for important); note "of visitors · <n> people on an average day". When at least
one conversion goal exists, a first "Converted" figure uses an ad-hoc ratio
(`events` = all conversion goals, `aggregation: "ratio"`, `denominatorEvents: ["page_view"]`)
and the daily unique users of those events. "Open in explorer" opens the daily unique-count
query with kind `line`. Render them with `HeadlineStrip` in a second row under the Web tab's
headline tiles. With no key events, render a compact empty state: "No key events yet. Mark an
event as a conversion goal from its page in the event catalog," linking to `links.events()`.

Extend `apps/web/src/features/reports/scope.ts` with the `conversion` population, which honours
no report dimension (see the Decision Log); the tiles therefore show the blocked state whenever
a report filter is active, with the explanation "Key events are not filtered: kansoku filters
each event by its own request, and conversions are often sent from a server".

Prefetch on the server: in the Web tab's loader, prefetch `allDefinitionsQuery` and, for the
parsed key events, each tile's headline query for the current period, so the rates are in the
server HTML like the other tiles.

If `apps/web/src/features/reports/marketing-tab.tsx` exists (plan 20 has landed), render
`KeyEventTiles` under its headline strip as well. If it does not, plan 20 will do it.

Acceptance for M3: after marking `user_registered` as a goal and `feature_used` as important,
`/reports` shows tiles "Converted", "user_registered" and "feature_used" with percentages and
deltas, and their values are in the HTML of `GET /reports`; with a `device_class` filter the
three tiles are in the blocked state; with no key events the empty state links to `/events`.

### Milestone 4 (gated on IR-5): filtered key-event tiles

Do not start until kansoku has implemented
`../kansoku/docs/improvement-requests/attribute-conversions-to-first-touch-acquisition.md`
(`status: implemented`) and plan 20's IR-5 milestone has added the conversion measure to
`packages/api` and the fake. Read kansoku's guide for the measure's population and timing
rules. Then switch every key-event tile to that measure on `/metrics/acquisition`, ungrouped,
with the tile's events as the conversion events, so the filtered and unfiltered tiles use one
definition; give the `conversion` population the same honoured dimensions as `session`; keep the
saved ratio metrics as the record of which events are key events. Update the tile note, the
right-sidebar text, the key-event ADR, and the MasterPlan's Progress.

Acceptance for M4: with a `channel` filter the key-event tiles show values; with no filter they
show the same value as a direct `curl` of the acquisition conversion query in the real session.


## Concrete Steps

From `/Users/shinzui/Keikaku/bokuno/kansoku-project/kansoku-ui`:

```bash
bun run fake        # terminal 1
bun run dev         # terminal 2, http://localhost:3000
bun run test
bun run test:e2e --project reports
bun run check
okf validate docs/adr --strict --profile docs/adr/profile.dhall --profile-enforce --log-enforce
```

The `reports` Playwright project is created by plan 18; put this plan's tests in
`apps/web/e2e/reports/key-events.spec.ts`. Each test starts with `resetFake(page)` from
`apps/web/e2e/shell/fixtures.ts`, which also clears saved definitions.

Commit at each accepted milestone with the trailers:

```text
feat(reports): show key-event conversion on the Reports page

MasterPlan: docs/masterplans/3-build-the-reports-page.md
ExecPlan: docs/plans/19-mark-key-events-and-show-their-conversion-on-the-reports-page.md
Intention: intention_01m6qe47bnetnv1vk9e30w358x
```


## Validation and Acceptance

Unit tests: `apps/web/src/features/reports/key-events/convention.test.ts` (build and parse,
rejections for wrong prefix, wrong role, extra filters, wrong denominator, a simple definition)
and a test of the paging in `allDefinitionsQuery` with a mocked `listDefinitions` returning three
pages.

Browser tests in `apps/web/e2e/reports/key-events.spec.ts` against the fake: the marking flow
of M2; the tiles of M3 including their presence in `GET /reports` HTML; the blocked state under a
filter; the limit of eight (create eight through the UI or the fake's API, then see the roles
disabled on a ninth event); a saved metric named `key:conversion:x` with a different shape
appears in `/saved-metrics` without the badge and does not produce a tile.

Real session: in `apps/web/e2e/real/session.spec.ts`, after plan 18's `/reports` step, report
the key-event tiles' text when any exist (the step must not create definitions in a real
account).


## Idempotence and Recovery

Marking and unmarking are kansoku writes in the active account. Tests run only against the fake,
which is reset per test. In a real account, a key event is an ordinary saved metric that can be
deleted from `/saved-metrics`; nothing else is stored. If a mark fails halfway (created but the
UI did not refresh), reloading shows the true state because it is read from kansoku.


## Interfaces and Dependencies

Defines, for the other children of `docs/masterplans/3-build-the-reports-page.md`:

- `apps/web/src/features/reports/key-events/convention.ts`: `KeyEvent`, `KeyEventRole`,
  `keyEventName`, `keyEventDefinition`, `parseKeyEvent`, `MAX_KEY_EVENTS`.
- `apps/web/src/features/reports/key-events/use-key-events.ts`: `useKeyEvents()`.
- `apps/web/src/features/reports/key-events/key-event-tiles.tsx`: `KeyEventTiles()`.
- `apps/web/src/lib/queries.ts`: `allDefinitionsQuery`.
- The `conversion` population in `apps/web/src/features/reports/scope.ts`.

Prerequisites: milestone M1 of `docs/plans/18-build-the-reports-page-and-its-web-tab.md`
(the route, search model, scope rule, figure model and headline strip). M4 additionally needs
kansoku's implementation of `mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-5` and
the IR-5 milestone of `docs/plans/20-build-the-marketing-tab-and-the-segment-drill-down-page.md`.
