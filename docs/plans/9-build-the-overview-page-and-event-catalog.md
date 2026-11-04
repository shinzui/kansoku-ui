---
id: 9
slug: build-the-overview-page-and-event-catalog
title: "Build the overview page and event catalog"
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
      at: 2026-11-04T17:17:29Z
      mode: "implement"
      note: "EP-9 M1-M3 implemented: overview tiles and panels, event catalog"
---

# Build the overview page and event catalog

This ExecPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.
Record friction met while implementing in the friction-log bundle as it occurs (see FRICTION.md).


## Purpose / Big Picture

An analyst who opens the kansoku UI today lands on a placeholder. After this plan, opening
`http://localhost:3000/` shows the **overview**: five headline tiles for the active kansoku
connection over the last thirty closed days (daily active users, page views, sessions with
their bounce rate, revenue, and events), each with a sparkline and a delta against the thirty
days before, and three wider panels (events by event name, acquisition by channel, and the
user lifecycle). The numbers are already in the HTML the server sends, so the page is
readable before any JavaScript runs. Every tile and panel has an "Open in explorer" action
that creates a new exploration tab with exactly that query, so the overview is also the
fastest way into the explorer.

Opening `/events` shows the **event catalog**: every event name kansoku's schema registry
publishes, searchable, with its versions and declared properties; `/events/<name>` shows one
event in detail and says which properties can be used as `prop:` dimensions. "Explore this
event" and "Count this event" open exploration tabs filtered to that event. The catalog is
the human-readable view of the same schema query the explorer's event picker uses, so the two
never disagree.

This plan also closes the MasterPlan's **Phase 3 release gate**: every Playwright suite passes
against the fake kansoku, and one recorded session against a real local kansoku reproduces the
examples from kansoku's `query-metrics.md` guide inside the UI.


## Progress

- [x] M1 — Overview tiles with server-side prefetch: `/` renders five `stat` tiles whose
  values are present in the server-rendered HTML (`curl` shows the numbers), each with a
  sparkline and a delta versus the previous thirty days; a failing tile renders its
  `KansokuError` code in place of the number.
  (2026-11-04: the tiles' values are in the server HTML; `overview.spec.ts` covers tiles, deltas, and one failing tile showing `query_resource_limit` while the others render.)
- [x] M2 — Overview panels and "Open in explorer": three panels (events by `event_name`
  stacked columns, acquisition by `channel` bars, lifecycle stacked columns) render from the
  fake; every tile and panel action creates a `metric` tab with the same query and navigates
  to it.
  (2026-11-04: three panels render; a tile and a panel each open a metric tab with the same query and chart kind.)
- [x] M3 — Event catalog list and detail: `/events` lists the registered events with search,
  version count, and property count; `/events/$name` lists versions and properties, marks
  which properties are usable as `prop:` dimensions, and its two actions open filtered
  exploration tabs.
  (2026-11-04: `catalog.spec.ts` covers search by event and property name, the detail page's versions and dimension status, both actions, and the not-found state.)
- [x] M4 — Phase 3 release gate: `bun run test:e2e` passes every suite against the fake; a
  recorded session against a real local kansoku reproduces the `query-metrics.md` examples in
  the UI, with evidence pasted into this plan and the MasterPlan's gate checked off.
  (`bun run test:e2e`: 148 passed. `apps/web/e2e/real/session.spec.ts` against real kansoku 8171b5c: 12 passed, with the numbers in Outcomes.)


## Surprises & Discoveries

- The session ran from a fresh clone of kansoku at a short path, on ports 18080 and 18081, rather than from `../kansoku` on 8080. Kansoku's runbook asks for a new checkout with new database roots, `../kansoku` holds an initialized database that should not be disturbed, another project's containers hold 8080 and 8081 here, and PostgreSQL's socket path limit rules out the long scratch directory. Everything was removed afterwards, and `../kansoku` was untouched.
- The real API agreed with the fake on every path the UI uses: every metric in the picker answered without a schema or refusal error, as did funnel, retention, experiment, and cohort and definition writes. No wire or `prop:` mismatch appeared.
- Looking at the real screens found five visual defects no DOM assertion could: the switch's label sat on its track, because shadcn's root is the track; the toolbar overlapped the chart as a result; idle brush handles painted dark strips over the plot; weekly data got two-day tick labels; and the legend used large system-font pills. A summary also said "1 points". All are fixed in `packages/ui` and `packages/charts`, and the 148 browser tests still pass.

- The plan's prose says five tiles but lists six queries, and its gate reads an events tile, so the overview has six tiles.
- Tiles use `useQuery` over a loader's `prefetchQuery` (with `retry: false`), not `useSuspenseQuery` over `ensureQueryData` and error boundaries: `useQuery` renders cached data on the server, a prefetch cannot
  fail the page, and one failing tile shows its own problem with no further machinery.
- kansoku's acquisition route always buckets, so the panel asks for month grain and `sumByGroup` makes one point per channel for the bar chart. "Open in explorer" opens the query itself, as stacked columns.
- The fake gained `--fail <route>` and `POST /__fake/fail {routes}` so one tile can fail while the rest answer.


## Decision Log

- Decision: The overview is a fixed composition of queries, not a user-configurable
  dashboard, and its state is not persisted anywhere.
  Rationale: The MasterPlan excludes persisted dashboards because kansoku has no saved-chart
  API. A fixed overview gives the product a useful landing page without inventing a store;
  anything an analyst wants to keep goes into an exploration tab through "Open in explorer".
  Date: 2026-11-04

- Decision: The overview's range is the last thirty **closed** UTC days for every tile,
  including routes that would accept today.
  Rationale: Users, stickiness, lifecycle, and retention reject an exclusive `to` later than
  the current UTC date (`unclosed_observation_window`), and comparing a partially observed
  day against a complete one would mislead. One range for all tiles keeps the deltas
  comparable.
  Date: 2026-11-04

- Decision: Tiles are prefetched in the route loader with `queryClient.ensureQueryData` so
  the numbers are server-rendered; panels render client-side inside Suspense boundaries.
  Rationale: Start's TanStack Query guide says a plain `useQuery` without a loader prefetch is
  not server-rendered. The headline numbers are the page's content; the panels are
  secondary and may stream in.
  Date: 2026-11-04

- Decision: The catalog derives "usable as `prop:` dimension" from the registry alone: a
  property qualifies when every version that declares it gives it the same scalar type
  (`string`, `number`, `integer`, or `boolean`) and no version declares it as an array,
  object, or untyped value.
  Rationale: This is the rule kansoku's `query-metrics.md` states for property dimensions
  ("compatible scalar declaration across the selected registered events and their schema
  versions"); the UI mirrors it so the explorer's dimension picker and the catalog agree.
  Date: 2026-11-04

- Decision: Keep the walk as `apps/web/e2e/real/session.spec.ts` with its own config, excluded from `test:e2e`.
  Rationale: The next upgrade of kansoku needs the same evidence, and a rerunnable spec is cheaper than repeating a manual session. It needs a running service and writes to it, so it can never be part of the default suite.
  Date: 2026-11-04


## Outcomes & Retrospective

The overview and catalog work against the real service, and the Phase 3 release gate is closed.

```text
bun run test            378 passed (20 files)
bun run check           clean, with lint warnings only
bun run test:e2e        148 passed (3.9m)
test:e2e:production     6 passed
real session            12 passed against kansoku 8171b5c
```

The real session sent 491 events, 63 days of `page_view` and `feature_used`, then read them through the production build. For 2026-10-05 to 2026-11-04, each UI value was checked against a direct API call:

```text
overview, events tile       234    direct sum 234
overview, page-views tile   150    direct sum 150
overview, sessions tile     150    direct sum 150
page-views by week/route    /docs /, /blog, /pricing; 19 points, buckets on Mondays; direct 42, 39, 35, 34
funnel page_view,feature_used, window 86400    30 -> 30 (100%); direct 30, 30
/events                     12 of 12 names in /v1/schemas, none missing
credential boundary         real token and ksk_s_ absent from 1135 traffic entries
```

Every metric in the picker rendered. Revenue and organizations show "No data", because no such events were sent, and paths and experiment were opened with their defaults, not given a populated query. A behavioural cohort and a custom definition were created, used, and deleted through the UI.


## Context and Orientation

This repository is a bun workspace (`package.json` at the root lists `apps/*` and
`packages/*`). The application is `apps/web` (package name `@kansoku-ui/web`), a React 19
application built on **TanStack Start**, the full-stack framework over TanStack Router: pages
are files under `apps/web/src/routes/`, and **server functions** (functions created with
`createServerFn` from `@tanstack/react-start` that run only on the server but can be called
from the browser) are how the browser asks for data. The server functions that talk to
kansoku live in `apps/web/src/server/kansoku.ts` and were written by
`docs/plans/2-build-the-server-side-kansoku-connection-and-typed-api-layer.md` (EP-2). This
plan never calls kansoku directly and never sees a token; it only uses the query option
factories in `apps/web/src/lib/queries.ts`.

**Kansoku** is the analytics service in the sibling checkout `../kansoku`. Its metric routes
share one contract, quoted from `../kansoku/docs/guides/query-metrics.md`: "Every implemented
metric route requires `from` and `to` dates in `YYYY-MM-DD` format. Ranges are half-open in
UTC: `from` is inclusive and `to` is exclusive." and "Users, stickiness, retention and
lifecycle observe complete UTC days: the exclusive `to` must be no later than the current UTC
date. A later value returns permanent HTTP 400 `unclosed_observation_window`. Query through
today's date to include yesterday." So "the last thirty closed days" is `from = today − 30`,
`to = today` (today in UTC, exclusive), and the comparison period is `from = today − 60`,
`to = today − 30`. Every successful metric answer is `{metric, points: [{bucket, group,
value}]}` where `bucket` is the period start (or `null` when unbucketed), `group` is an object
of dimension name to string-or-null, and `value` is a number. Failures are RFC 9457 problem
documents with a stable `code`.

The pieces this plan composes, all defined by earlier plans under the MasterPlan's
Integration Points:

- `@kansoku-ui/api` (`packages/api`): the `MetricQuery` type and its route variants under
  `packages/api/src/query/`, `CalendarDate` from `@internationalized/date` for dates, the
  `presets.ts` helpers, `limits.ts`, and the wire types `MetricResult`, `MetricPoint`,
  `SchemaCatalog`, `KansokuError`.
- `apps/web/src/lib/queries.ts`: `metricQuery(connectionId, query)`,
  `schemaCatalogQuery(connectionId)`, and the active-connection hook the shell exposes
  (EP-4's connection context; read `apps/web/src/shell/` for its exact export).
- `@kansoku-ui/charts` (`packages/charts`): `MetricChart` with `kind` values `stat`,
  `column-stacked`, `bar`, and `table`, and the transform `toSeries`.
- The shell (EP-4, `apps/web/src/shell/`): the route tree with placeholder files
  `apps/web/src/routes/_shell/index.tsx`, `apps/web/src/routes/_shell/events/index.tsx`, and
  `apps/web/src/routes/_shell/events/$name.tsx`, which this plan replaces component-by-component
  without creating or renaming route files; the tab store under `apps/web/src/shell/tabs/`
  with `openTab(kind, state?, title?)` returning the new tab id; `links.explore(tabId)`,
  `links.event(name)` in `apps/web/src/lib/links.ts`; `formatNumber`, `formatPercent`,
  `formatDateRange` in `apps/web/src/lib/format.ts`; the right sheet
  (`useRightSheet`) and the right sidebar (`RightSidebarContent`).
- The explorer (EP-6, `apps/web/src/features/explore/`): the `metric` tab kind whose state is
  a `MetricQuery` plus chart options; "Open in explorer" means
  `openTab("metric", { ...query, kind })` (the metric tab state is flat: the
`MetricQuery` fields plus chart options, as plan 6's `metricTabSearchSchema` defines it).
- The fake kansoku (EP-3, `packages/testing`): `bun run fake` on `127.0.0.1:8090`, with
  deterministic data and a vendored copy of kansoku's `docs/contracts/events.json` served at
  `/v1/schemas`.
- UI primitives only from `@kansoku-ui/ui/components/<name>`; lists are composed with
  `@tanstack/react-table` per shadcn's data-table recipe.

The **schema catalog** (`GET /v1/schemas`, type `SchemaCatalog`) has the shape
`{catalogVersion, service, identifierKinds: string[], events: Record<string, {versions:
{version: number, note: string, properties: {name, type, required, description?, pattern?,
minimum?, multipleOf?, minLength?}[]}[]}>}`. Kansoku's published copy at
`../kansoku/docs/contracts/events.json` currently registers twelve events: `alias`,
`experiment_viewed`, `feature_used`, `group`, `identify`, `identify_once`, `page_leave`,
`page_view`, `payment_completed`, `session_start`, `subscription_started`, and
`user_registered`; `page_view` version 1 declares one required string property `url`.

ADR context. This repository's `docs/adr/` is bootstrapped by EP-1 and its first record,
written by EP-2, fixes the credential boundary this plan relies on: the Start server is the
only caller of kansoku and tokens never reach the browser. Cross-repository decisions that
bind this plan, cited by their canonical handles: `mori://shinzui/kansoku/okf/adrs/concepts/ADR-9`
(bounded complete aggregate responses: an answer is complete or a permanent problem; the
overview must render a problem code, never retry a 400),
`mori://shinzui/kansoku/okf/adrs/concepts/ADR-11` (group keys keep namespaces and nullable
values; `null` and `""` are distinct and the panels must label them `(missing)` and
`(empty)` as `toSeries` does), `mori://shinzui/kansoku/okf/adrs/concepts/ADR-8` (problem
details carry `code`, `detail`, `retryable`), and
`mori://shinzui/keiro-ui/okf/adrs/concepts/ADR-8` (shadcn on the React Aria base, Paper Mono).
No other local ADR applies.


## Plan of Work

**M1 — Overview tiles with server-side prefetch.** Create `apps/web/src/features/overview/`
with `queries.ts`, `tiles.tsx`, and `overview-page.tsx`. In `queries.ts`, define
`overviewRange(today: CalendarDate)` returning `{current: {from, to}, previous: {from, to}}`
for the last thirty closed days and the thirty before, and one exported `MetricQuery` per
tile built with the `@kansoku-ui/api` query constructors: `users` with `window: "calendar"`,
`timeGrain: "day"`; `page-views` with `timeGrain: "day"`; `sessions` with `measure: "count"`
and a second `sessions` query with `measure: "bounce_rate"`; `revenue` with `timeGrain:
"day"`; `events` with `timeGrain: "day"`. Export `overviewTileQueries(connectionId, today)`
returning the list of `metricQuery(connectionId, q)` option objects for both periods. In the
route file `apps/web/src/routes/_shell/index.tsx`, add a `loader` that computes `today`
from the server clock in UTC, awaits `Promise.all(options.map((o) =>
context.queryClient.ensureQueryData(o)))` for the current-period tile queries only (the
previous-period queries are secondary and load in the browser), and sets `headers: () =>
({"Cache-Control": "private, no-store"})` because the output depends on the connection cookie.
Compute `today` once in the loader and pass it through `loaderDeps`/route context so the
component builds identical query keys; a key that differs by a millisecond would miss the
prefetched cache. `tiles.tsx` renders each tile with `useSuspenseQuery` for the current period
and `useQuery` for the previous period; the tile shows the total (sum of daily values, or the
mean for `bounce_rate`), a sparkline through `<MetricChart kind="stat" />`, and the delta
(`(current − previous) / previous`, formatted with `formatPercent`, with an explicit "no prior
data" state when the previous total is zero). A tile whose query fails renders the
`KansokuError` `code` and `detail` inside the tile with the same footprint. Wrap each tile in
its own error boundary so one failure never blanks the page.

**M2 — Overview panels and "Open in explorer".** Add `panels.tsx` with three panels, each
a card with a title, the range, a `MetricChart`, and an action menu: events grouped by
`event_name` as `column-stacked`; acquisition with `groupBy: ["channel"]`, `measure:
"sessions"` as `bar` (unbucketed: omit `timeGrain` so the fake and kansoku return one point
per channel — verify against `query-metrics.md` that acquisition without a grain is
unbucketed; if the route always buckets, request `timeGrain: "month"` and sum per channel in
`toSeries`); lifecycle as `column-stacked` by `status`. Panels render inside
`<Suspense fallback={<Skeleton/>}>` with `useSuspenseQuery` and are not loader-prefetched.
Add the "Open in explorer" action to tiles and panels in `open-in-explorer.ts`: it calls the
tab store's `openTab("metric", { ...query, kind })` (the metric tab state is flat: the
`MetricQuery` fields plus chart options, as plan 6's `metricTabSearchSchema` defines it) and navigates with
`links.explore(tabId)`. Add a "Range" caption at the top of the page from `formatDateRange`
and a small "as of <time>" from the shell's refresh slot. Register the `overview` section's
right-sidebar content as a short explanation of the range rule with the two dates, so the
right sidebar is never empty on this page.

**M3 — Event catalog list and detail.** Create `apps/web/src/features/catalog/` with
`catalog-table.tsx`, `event-detail.tsx`, and `dimensions.ts`. `dimensions.ts` exports
`propertyDimensionStatus(event): Record<string, "usable" | "incompatible" | "non-scalar">`
implementing the Decision Log rule, and `allPropertyDimensions(catalog)` for the explorer's
reuse. `catalog-table.tsx` composes `@tanstack/react-table` with columns name (a link to
`links.event(name)`), latest version, number of versions, number of properties in the latest
version, and the latest version's note; a search input filters by name and property name
(`getFilteredRowModel`); sorting by name and version. The route component in
`apps/web/src/routes/_shell/events/index.tsx` reads `schemaCatalogQuery(connectionId)` with
`useSuspenseQuery` after a loader `ensureQueryData` so the list is server-rendered.
`event-detail.tsx` for `/events/$name` shows the event name, `identifierKinds` of the
catalog, one section per version (version number, note, properties table with name, type,
required, constraints such as `pattern`, `minimum`, `multipleOf`, `minLength`, description),
and a "Dimensions" summary listing each property with its status and the reason. Two actions:
"Explore this event" creates a `metric` tab for `events` with `filters: [{terms:
[{dimension: "event_name", op: "eq", value: name}]}]`, `timeGrain: "day"`, the overview
range, and `groupBy` empty; "Count this event" does the same with `kind: "stat"`. An unknown
name renders a not-found state with a link back to `/events`.

**M4 — Phase 3 release gate.** Run the complete Playwright suite against the fake and record
the result. Then run a real-service session: start kansoku from `../kansoku` as its
getting-started guide describes, issue a service token, send a handful of events, configure
this app with `KANSOKU_BASE_URL=http://localhost:8080` and the token, and walk the UI through
the `query-metrics.md` examples listed in Validation and Acceptance. Paste the evidence
(commands, counts observed in the UI, the kansoku commit) into this plan's Outcomes &
Retrospective, then check off the MasterPlan's "Phase 3 release gate" item and update the
registry.


## Concrete Steps

All commands run from the repository root unless stated. Start the fake and the app in two
terminals:

```bash
bun run fake
```

```text
fake kansoku listening on http://127.0.0.1:8090 (seed: stable)
```

```bash
KANSOKU_BASE_URL=http://127.0.0.1:8090 KANSOKU_SERVICE_TOKEN=ksk_s_fake bun run dev
```

```text
➜  Local:   http://localhost:3000/
```

Verify server rendering of the tiles without JavaScript:

```bash
curl -s http://localhost:3000/ | grep -o 'data-tile="[a-z-]*"[^<]*<[^>]*>[0-9.,]*' | head
```

```text
data-tile="users" ...>1,284
data-tile="page-views" ...>42,910
```

(The numbers come from the fake's deterministic seed; the exact values are stable across runs
but depend on the seed, so compare two runs rather than this transcript.)

Run the unit tests and the browser tests for this plan:

```bash
bun run test
bun run test:e2e --project overview --project catalog
```

```text
 ✓ apps/web/src/features/overview/queries.test.ts (6 tests)
 ✓ apps/web/src/features/catalog/dimensions.test.ts (5 tests)
 ...
  12 passed
```

The `queries.test.ts` cases fix `overviewRange` with a known `today` (for example
`2026-11-04` gives current `[2026-10-05, 2026-11-04)` and previous `[2026-09-05,
2026-10-05)`), and `dimensions.test.ts` covers a property declared `string` in two versions
(usable), `string` then `number` (incompatible), and an `object` (non-scalar), plus a property
missing from an older version (still usable, per kansoku: "missing declarations in older
versions are missing values").

For M4, the real-service session, in the `../kansoku` checkout (three terminals, each after
`nix develop`), following `../kansoku/docs/guides/getting-started.md`:

```bash
just up
```

```bash
just migrate
just ch-migrate plan --json
# complete the ClickHouse initialization runbook (docs/guides/clickhouse-migrations.md)
just issue-key write dev "kansoku-ui smoke writer"
just issue-key service dev "kansoku-ui"
just run
```

Each `issue-key` prints the credential exactly once. Then send a few events with the write
key, varying `eventName`, `url`, and `occurredAt` across the last ten days so the overview has
something to show (the body shape is the one in the getting-started guide; repeat with
`feature_used` and `payment_completed` per `../kansoku/docs/contracts/events.json`):

```bash
curl --fail-with-body --request POST http://localhost:8080/v1/events \
  --header "X-Api-Key: $KANSOKU_WRITE_KEY" \
  --header 'Content-Type: application/json' \
  --data '{"eventId":"ui-smoke-pv-001","eventName":"page_view","schemaVersion":1,
           "source":"web","occurredAt":"2026-11-01T12:00:00Z","receivedAt":"2026-11-01T12:00:00Z",
           "anonymousId":"ui-smoke-browser","sessionId":"ui-smoke-session",
           "url":"https://example.test/pricing","properties":{"url":"https://example.test/pricing"},
           "context":{}}'
```

```json
{"accepted": 1, "eventId": "ui-smoke-pv-001"}
```

Wait for the writer's flush (about five seconds), then start this app against the real
service and open it:

```bash
KANSOKU_BASE_URL=http://localhost:8080 KANSOKU_SERVICE_TOKEN="$KANSOKU_SERVICE_TOKEN" bun run dev
```


## Validation and Acceptance

**M1.** With the fake running, `curl -s http://localhost:3000/` contains the five tile values
(the HTML has them before any script runs). In the browser, the page shows five tiles with
sparklines and deltas; the network panel shows no request for the current-period queries after
hydration (they were transferred with the HTML) and five requests for the previous-period
queries. Stop the fake, reload: every tile shows an error state naming the failure (for the
fake stopped, the server function's transport error; with the fake's `--fail users` switch,
exactly the users tile shows the injected `query_resource_limit` code and the others render
numbers). `bun run test` passes `queries.test.ts`.

**M2.** The three panels render charts; hovering a column shows the tooltip with bucket,
group, and value; the acquisition bar chart is sorted descending. Clicking "Open in explorer"
on the events panel navigates to `/explore/<id>` where the tab strip shows a new tab and the
right sidebar's query panel shows `events`, grouped by `event_name`, the overview's range, and
the `column-stacked` chart kind; the chart is identical to the panel. The Playwright spec
`apps/web/e2e/overview/overview.spec.ts` asserts the five tiles, the three panels, and the
tab created by one "Open in explorer" click (tab count increases by one and the URL matches
`/explore/`).

**M3.** `/events` lists the twelve events from the vendored contract, the search box narrows
the list to `page_view` when typing `page`, and clicking it opens `/events/page_view` showing
version 1, the note "Initial schema (kansoku MVP).", the property `url` (string, required),
and the dimension summary marking `url` usable. "Explore this event" opens a tab whose filter
editor shows `event_name eq page_view`. `/events/does_not_exist` shows the not-found state.
`apps/web/e2e/catalog/catalog.spec.ts` asserts these steps.

**M4 — release gate.** Required acceptance, all of it:

1. `bun run check`, `bun run test`, and `bun run test:e2e` (every project: shell, explore,
   analyses, saved, overview, catalog) pass against the fake. Paste the Playwright summary line
   into Outcomes & Retrospective.
2. Against the real kansoku started as in Concrete Steps, in the UI: the overview's events
   tile shows the number of events you sent and the page-views tile shows the page views; in
   the explorer, reproduce the "Standard metric example" from `query-metrics.md` — metric
   `page-views`, grain `week`, group by `route` — and confirm the chart shows one series per
   route you sent (for example `/pricing` and `/docs`); reproduce the funnel example — steps
   `signup_started, signup_completed` are not registered events, so use `page_view,
   feature_used` with window `86400` — and confirm two steps with the counts you produced;
   open `/events` and confirm the event list matches `curl -s
   http://localhost:8080/v1/schemas | jq '.events | keys'`. Record the kansoku commit (`git -C
   ../kansoku rev-parse --short HEAD`), the commands, and the observed numbers in Outcomes &
   Retrospective.
3. In the MasterPlan `docs/masterplans/1-build-the-kansoku-analytics-ui.md`, check off the
   "Phase 3 release gate" item in Progress and set this plan's registry status to Complete.

Proposed, not required: a visual snapshot of the overview under Playwright for regression
tracking.


## Idempotence and Recovery

Every step is additive and repeatable. Re-running `bun run dev` or the tests has no side
effects beyond the fake's in-memory state, which resets on restart. The real-service session
writes events into a local development kansoku only; use distinct `eventId` values per run
because kansoku treats account/event ID as an immutable logical event and will acknowledge a
repeated id without re-counting it. If the loader prefetch and the component disagree on
query keys (symptom: a duplicate request right after hydration), compare the two
`metricQuery` calls' arguments; the fix is always to build the query once and share it. If
`unclosed_observation_window` appears on a tile, the `today` computation is not in UTC; use
`today("UTC")` from `@internationalized/date`.


## Interfaces and Dependencies

Parent-declared prerequisites, all of which must be Complete per the MasterPlan registry:
EP-2 (`docs/plans/2-build-the-server-side-kansoku-connection-and-typed-api-layer.md`) for
`metricQuery`, `schemaCatalogQuery`, the `MetricQuery` constructors, `presets.ts`, and
`KansokuError`; EP-3 (`docs/plans/3-provide-a-fake-kansoku-server-and-recorded-fixtures-for-development-and-tests.md`)
for the fake and its vendored contract; EP-4 (`docs/plans/4-build-the-application-shell-with-rail-right-sidebar-footer-sheet-and-tabs.md`)
for the route placeholders, tab store, links, formatters, and e2e fixtures; EP-5
(`docs/plans/5-build-the-chart-library-on-tanstack-charts.md`) for `MetricChart`, the
`stat`, `column-stacked`, `bar`, and `table` kinds, and `toSeries`. Soft dependency: EP-6
(`docs/plans/6-build-the-metric-explorer-for-time-series-and-grouped-metrics.md`) for the
`metric` tab kind; if EP-6 is not yet Complete, "Open in explorer" still creates the tab and
navigates, and the tab renders EP-4's "unknown kind" placeholder until EP-6 registers it.

Interfaces this plan exports for others: `apps/web/src/features/catalog/dimensions.ts`
(`propertyDimensionStatus`, `allPropertyDimensions`) which EP-6's `DimensionPicker` should
import rather than re-implement, and `apps/web/src/features/overview/queries.ts`
(`overviewRange`) which EP-6's presets may reuse for "last 30 closed days".

Libraries whose choice matters: `@tanstack/react-query` (`useSuspenseQuery`, `useQuery`,
`ensureQueryData`), `@tanstack/react-router` (`createFileRoute`, `loader`, `loaderDeps`,
`headers`), `@tanstack/react-table` 9.3.1 for the catalog table, `@internationalized/date`
for `today("UTC")` and `CalendarDate` arithmetic, `@kansoku-ui/charts` for every chart, and
`@kansoku-ui/ui/components/{card,skeleton,input,table,button,dropdown-menu,badge,empty}` for
the page furniture. Add a missing primitive with `bunx shadcn@4.23.0 add <name>` inside
`packages/ui`, never by importing `react-aria-components` here.
