---
id: 33
slug: store-saved-analyses-through-the-server-boundary-and-open-them-as-tabs
title: "Store saved analyses through the server boundary and open them as tabs"
kind: exec-plan
created_at: 2026-11-12T23:42:46Z
intention: "intention_01m79221wyec78jyq4bzzbj5s5"
master_plan: "docs/masterplans/7-build-the-insights-library-of-saved-analyses.md"
provenance:
  created_by:
    model: "claude-opus-5-5"
    harness: "claude-code"
    at: 2026-11-12T23:42:46Z
  revisions:
    - model: "claude-opus-5-5"
      harness: "claude-code"
      at: 2026-11-13T04:57:10Z
      mode: "implement"
      note: "Implemented M1 to M3 against the fake; M4 gated on IR-19"
---

# Store saved analyses through the server boundary and open them as tabs

This ExecPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.
Record friction met while implementing in the friction-log bundle as it occurs (see FRICTION.md).


## Purpose / Big Picture

kansoku-ui is getting an Insights page: a shared library of saved analyses (trends, funnels and
retention analyses) that anyone using the same kansoku account can reopen. This plan builds
everything underneath that page except the page itself. When it is done:

- the UI server can create, list, read, replace and delete saved analyses in kansoku on the
  browser's behalf, and the fake kansoku used in development and tests holds them too;
- one module turns an open analysis tab into a saved-analysis document and back. A saved analysis
  keeps a relative date range such as "Last 30 days", so it shows current data when reopened;
- visiting `/insights/<id>` opens that saved analysis as an ordinary Explorer tab, linked to the
  saved analysis so later work can save changes back to it. That URL is the link people share.

To see it working after Milestone 3: start the development server against the fake kansoku,
create a saved funnel with one `curl` to the fake, open `http://localhost:3000/insights/<id>`, and
the browser lands on `/explore/<tabId>` showing a funnel tab titled with the analysis's name,
with its saved steps and the last 30 days as its range.

The Insights library page and the save actions in the tabs are separate plans
(`docs/plans/34-build-the-insights-library-page.md` and
`docs/plans/35-save-and-update-analyses-from-the-analysis-tabs.md`). They build on what this plan
provides.


## Progress

- [x] M1: The `analyses` resource exists in `@kansoku-ui/api` (wire schemas and client methods) and
  in the fake kansoku (validation, revisions, ordering, kind filter, limit, an "absent" control),
  with unit and fake-server tests passing. Done 2026-11-12: `packages/api/src/wire/analysis.ts`,
  `client.analyses`, `isAnalysesUnavailable`; the fake's `packages/testing/src/fake/analyses.ts`.
  `bun run test` 816 passed; the client and fake suites cover every case listed under M1.
- [x] M2: The saved-analysis document codec encodes and decodes metric, funnel and retention tabs,
  with relative and fixed ranges, and rejects what it cannot read; unit tests pass. Done
  2026-11-12: `apps/web/src/features/insights/document.ts`; `document.test.ts` 12 passed.
  `presetIdOf` moved to `packages/api/src/query/presets.ts` (with `rangePreset`); the Explorer's
  date-range control delegates to it.
- [x] M3: Server functions, query and mutation helpers, linked tabs and the `/insights/$id` route
  work end to end against the fake: a Playwright test seeds an analysis and lands on its tab.
  Done 2026-11-12: `apps/web/e2e/insights/open.spec.ts` 4 passed (lands on the linked funnel tab,
  a second visit focuses it, not found, unavailable, newer document); store link tests in
  `apps/web/src/shell/tabs/store.test.ts`. A placeholder `/insights` route stands until plan 34.
- [x] M4 (gated on kansoku's IR-19 being delivered): the wire schemas and client match the
  delivered kansoku resource, fixtures are recorded from a real kansoku, and the real-session
  test creates, reopens, replaces and deletes an analysis. Done 2026-11-13: kansoku marked IR-19
  completed (`c9b9815`); the schemas, client and fake match it; `analysis*.json` fixtures in
  `packages/api/src/wire/__fixtures__/` were recorded from a disposable kansoku at `c9b9815` and
  validate in `wire.test.ts`; the real-session case "a saved analysis round-trips through
  kansoku's analyses resource" passed against the production build (with the token check), and
  its screenshots of `/insights` and the linked tab were read in both themes.


## Surprises & Discoveries

- kansoku delivered IR-19 (its plan 69, M1–M2, with the routes in its committed OpenAPI) while
  the request still read `status: proposed`. The delivered shape differs from the proposal in four
  ways: `revision` is a JSON integer; create answers 200, not 201; delete answers 200 with `true`,
  not 204; the problem codes are `analysis_revision_conflict` and `analysis_limit_reached`, not
  `revision_conflict` and `analysis_limit`. Routes, field names, kinds, limits, the `kind`
  filter and `?revision=` on delete match. Order is `updatedAt` descending with `id` ascending.

- A 204 response cannot be built with an empty-string body (`new Response("", { status: 204 })`
  throws), so the client test stub passes `null` for 204. The fake answers a delete with 204 and
  no body, as IR-19 proposes; the client's `deleteResource` accepts any 2xx.


## Decision Log

- Decision: The fake kansoku implements the resource exactly as kansoku's IR-19 proposes it
  (route `/analyses`, revision as an opaque string), and every assumption about the shape is
  confined to `packages/api/src/wire/analysis.ts`, the `analyses` methods of
  `packages/api/src/client.ts` and the fake. M4 reconciles them with what kansoku delivers.
  Rationale: the library can be built and tested now without waiting for kansoku, and a shape
  change later touches three files.
  Date: 2026-11-12

- Decision: The collection marker is a `resource` field on `KansokuError`, set by the client's
  `analyses.list` and `analyses.create` (both on `/analyses`) and carried through `toJSON` and
  `fromJSON`, so `isAnalysesUnavailable` works in the browser after the server-function boundary.
  The fake keeps analyses in their own `AnalysisLibrary` with its own ID range
  (`00000000-0000-4000-a000-…`) and orders pages by a write sequence, so two writes in the same
  second still list newest first.
  Rationale: a failed save must be able to say "unavailable" as well as a failed list; the fake's
  timestamps have one-second resolution.
  Date: 2026-11-12

- Decision: The codec parses a tab's state with its own `from` and `to` rather than placeholder
  dates, then drops them; `encodeAnalysis` and `decodeAnalysis` return result unions
  (`{ ok: true, kind, documentVersion, document }` or `{ ok: false, reason }`).
  Rationale: real dates satisfy any date refinement a schema has, and callers (save dialog,
  starters, previews) all need the reason text rather than an exception.
  Date: 2026-11-12

- Decision: The document is typed as a JSON object (`JsonValue`/`JsonObject`, with a recursive
  `jsonValue` schema in `packages/api/src/wire/analysis.ts`) rather than
  `Record<string, unknown>`.
  Rationale: TanStack Start's server functions reject `unknown` as possibly unserializable, so the
  server functions would not typecheck with it.
  Date: 2026-11-12

- Decision: A linked tab's baseline is the document re-encoded from the decoded state with the
  saved range (`baselineOf` in `apps/web/src/features/insights/open.ts`), not the stored document
  verbatim.
  Rationale: a document written by another client, or one with defaults omitted (for example no
  `filters`), would otherwise read as changed the moment it opens.
  Date: 2026-11-12

- Decision: On a 404 from `get`, `/insights/$id` asks the collection for one row, and shows
  "not available" when that says the resource is missing; otherwise "no longer exists".
  Rationale: `GET /analyses/{id}` answers 404 both for a deleted analysis and on a kansoku without
  the resource; only the collection can tell them apart.
  Date: 2026-11-12

- Decision: A minimal `/insights` index route ships with this plan so `links.insights()`
  typechecks; plan 34 replaces its body with the library page.
  Rationale: TanStack Router's typed links refuse a route that does not exist.
  Date: 2026-11-12

- Decision: Keep `SavedAnalysis.revision` a string in the UI. The wire schema accepts an integer
  (or text) and turns it into text, and the client's `replace` sends it back as an integer.
  Rationale: the revision is stored in tab links and only compared for equality; keeping the
  exported type stable meant `apps/web` did not change, as M4 intended.
  Date: 2026-11-13

- Decision: Record the analyses wire fixtures directly from the real kansoku into
  `packages/api/src/wire/__fixtures__/` instead of through `packages/testing/src/scripts/record.ts`.
  Rationale: the recorder rewrites every fixture from the real service, which would have changed
  dozens of unrelated files; four hand-recorded answers pin the shapes this plan depends on.
  Date: 2026-11-13

- Decision: `/insights/$id` belongs to this plan, not to the library page plan.
  Rationale: it is the one consumer of "open a saved analysis" that needs no library. It makes
  M3 observable in a browser, and the library's cards can then simply link to it.
  Date: 2026-11-12


## Outcomes & Retrospective

Completed 2026-11-13. The UI server creates, lists, reads, replaces and deletes saved analyses in
kansoku; the fake holds them as kansoku does; one codec turns a tab into a versioned document with
a relative range and back; tabs carry a link to the analysis they came from; and `/insights/<id>`
opens one or explains why it cannot. M3's end-to-end test served as the initiative's integration
check, and plans 34, 35 and 36 built on its interfaces without changing them.

Building against the proposal first paid off: kansoku's delivered shape differed in four details
(integer revisions, 200 for create and delete, two problem codes), and the reconciliation touched
only the wire schema, the client and the fake, as the Decision Log intended.

Friction: FRIC-8 (server functions reject `unknown`) accepted, the JSON type is the answer and
ADR-14 records it; FRIC-9 (route tree regenerates only under Vite) accepted, cheap and rare;
FRIC-10 (the pre-commit hook lints untracked drafts) accepted, keep drafts lint-clean.


## Context and Orientation

kansoku is the analytics backend; kansoku-ui (this repository) is its web UI. The UI is a TanStack
Start application in `apps/web` with shared packages under `packages/`. The terms used below:

- A **connection** is one configured kansoku server plus a service token, chosen in the UI's
  footer. Every server function takes a `connectionId`. A kansoku *account* is what a service token
  belongs to; saved analyses are per account, so they are per connection in the UI.
- A **server function** is a TanStack Start `createServerFn` that runs on the UI's Node server.
  The browser calls it like an RPC. All kansoku calls go through them.
  [ADR-1](../adr/0001-the-start-server-is-the-only-kansoku-caller.md) says browsers never call
  kansoku and service tokens stay on the server.
- A **tab** is one analysis in the Explorer workspace at `/explore/$tabId`. Tabs have a *kind*
  registered with `registerTabKind` in `apps/web/src/shell/tabs/registry.ts`: `metric` (the metric
  explorer, registered in `apps/web/src/features/explore/register.ts`), `funnel`, `retention`,
  `paths` and `experiment` (registered in `apps/web/src/features/analyses/register.ts`). Each kind
  has a zod `searchSchema` for its state, mirrored in the URL. Tabs live in the browser's
  localStorage under `kansoku-ui.tabs.v1`, through the store in `apps/web/src/shell/tabs/store.ts`
  (`openTab`, `duplicateTab`, `updateState`, `setActive`, `readTabs`, `useTabs`, ...).
  [ADR-2](../adr/0002-the-shell-owns-layout-sheets-and-the-tab-workspace.md) records that the shell
  owns the tab workspace.
- A tab's **state** is its kind's search form: for a metric tab, `MetricTabState` in
  `apps/web/src/features/explore/search.ts` (a `MetricQuerySearch` from
  `packages/api/src/query/search.ts`, plus chart options such as `kind`, `compose`, `ma`); for a
  funnel tab, `FunnelState` in `apps/web/src/features/analyses/funnel/funnel-state.ts`; for a
  retention tab, `RetentionState` in `apps/web/src/features/analyses/retention/retention-state.ts`.
  All of them carry absolute `from` and `to` dates as `YYYY-MM-DD` strings.
- **Range presets** are in `packages/api/src/query/presets.ts` (`rangePresets`, `RangePresetId`:
  `last-7-days`, `last-14-days`, `last-30-days`, `last-90-days`, `this-month`, `last-month`,
  `year-to-date`). Each preset computes a half-open range from today's UTC date and a `closedDay`
  flag. `closedDay` is true for routes whose ranges must end at today (`isClosedDayRoute` in
  `packages/api/src/query/model.ts`). `presetIdOf` in
  `apps/web/src/features/explore/date-range-control.tsx` finds the preset a range matches.
- **Relay pages** are kansoku's cursor pagination (`first`/`after`/`last`/`before`). The schema is
  `connectionOf` in `packages/api/src/wire/relay.ts`.

The existing saved-metric resource is the pattern to copy at every layer:

- wire schemas: `packages/api/src/wire/definition.ts` (`savedMetric`), exported through
  `packages/api/src/wire/index.ts` and `packages/api/src/index.ts`;
- client methods: `definitions` in `packages/api/src/client.ts` (`list`, `create`, `get`,
  `update`, `delete`, using the file's `request` and `deleteResource` helpers). Errors are
  `KansokuError` (`packages/api/src/errors.ts`), which carries the HTTP `status`;
- server functions: `listDefinitions` … `deleteDefinition` in `apps/web/src/server/kansoku.ts`;
- query keys and mutations: `definitionsQuery`, `allDefinitionsQuery`, `useCreateDefinition` and
  the others in `apps/web/src/lib/queries.ts`. Every key starts with `connectionKey(connectionId)`;
- the fake: the `definitions` map and its methods in `packages/testing/src/fake/store.ts`, routed in
  `packages/testing/src/fake/server.ts` (see `ALLOWED_METHODS` and the `/metric-definitions`
  branches), tested in `packages/testing/src/fake/server.test.ts`. The fake also has test controls
  under `/__fake/` (`reset`, `fail`, `health`, `requests`);
- browser tests seed the fake through its public API, as in `apps/web/e2e/saved/fixtures.ts`.

The kansoku side: kansoku has no saved-analysis resource yet. This initiative filed
`mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-19` (file
`docs/improvement-requests/save-named-analyses-for-an-account.md` in the kansoku checkout at
`../kansoku`). It proposes, and this plan assumes until M4:

```text
GET    /analyses?first&after&last&before&kind     Relay connection of SavedAnalysis, updatedAt desc
POST   /analyses                                  body AnalysisInput → 201 SavedAnalysis
GET    /analyses/{id}                             SavedAnalysis, or 404 problem
PUT    /analyses/{id}                             body AnalysisInput & { revision } → SavedAnalysis, 409 when stale
DELETE /analyses/{id}?revision=…                  204, 409 when stale, 404 when absent

AnalysisInput  = { name: 1..120 chars trimmed, description?: ≤ 500 chars,
                   kind: "trends" | "funnel" | "retention",
                   documentVersion: positive integer,
                   document: JSON object, ≤ 32 KiB serialized }
SavedAnalysis  = AnalysisInput & { id, revision: string, createdAt, updatedAt }
```

At most 1,000 analyses per account; one more is a 409 problem with type `analysis_limit`.

Relevant decisions: [ADR-14](../adr/0014-saved-analyses-are-a-kansoku-resource-opened-as-tabs.md)
is the decision this initiative rests on. kansoku stores saved analyses. The document is
kansoku-ui's own versioned format with a relative range. Opening one makes an ordinary tab linked
to it. Paths and experiment tabs are not saved. A kansoku without the resource shows "unavailable"
rather than any local fallback. [ADR-5](../adr/0005-a-fake-kansoku-is-the-default-backend-and-a-real-one-gates-releases.md)
says the fake is the default backend for development and tests, its output is validated by the
production wire schemas, and a real kansoku gates releases.
[ADR-7](../adr/0007-what-the-ui-deliberately-does-not-do.md) keeps endpoint changes in kansoku.


## Plan of Work


### Milestone 1: the resource in the API package and the fake

Create `packages/api/src/wire/analysis.ts` with zod schemas `analysisKind`
(`z.enum(["trends", "funnel", "retention"])`), `analysisInput`, and `savedAnalysis` as described
above. `document` is `z.record(z.string(), z.unknown())`; `revision` is a string. Export them, and
their inferred types `AnalysisKind`, `AnalysisInput` and `SavedAnalysis`, from the wire index and
the package index. Add `ANALYSIS_LIMITS` (name 120, description 500, document 32768 bytes, count
1000) beside them, so the fake and the UI's forms share one set of numbers.

In `packages/api/src/client.ts` add an `analyses` group mirroring `definitions`:
`list(page, { kind })`, `get(id)`, `create(input)`, `replace(id, input, revision)` and
`delete(id, revision)`, with `connectionOf(savedAnalysis)` for the page. Add a helper
`isAnalysesUnavailable(error: unknown): boolean` to `packages/api/src/errors.ts`. It is true for a
`KansokuError` whose status is 404 or 405 *from the collection route*. A supported collection never
answers 404, so this is how the UI tells "this kansoku has no saved analyses" from "this analysis
was deleted". Give the client's list call a way to mark its error as coming from the collection,
for example a `resource: "analyses"` field on the error, so the helper does not have to guess from
a message.

In the fake (`packages/testing/src/fake/store.ts`, `server.ts`), add an `analyses` map with the
five operations and the IR-19 rules: field validation with 400 problems naming the field;
`revision` as a counter rendered as a string, advanced on every replace; 409 problem
`revision_conflict` on a stale replace or delete; the 1,000 limit (make it a store option so a
test can set it to 2); `updatedAt` descending order with the ID as tie-break and stable cursors;
and the `kind` filter. Reuse the store's `paginate` helper, sorting before paging. Add
`/analyses/{id}` to `ALLOWED_METHODS`. Add a test control,
`POST /__fake/absent` with body `{ "routes": ["/analyses"] }`, which makes those paths answer 404
as a kansoku without IR-19 does. `POST /__fake/reset` clears it. Validate fake responses with the
production schemas in tests, as the existing definitions tests do.

Acceptance: `packages/testing/src/fake/server.test.ts` covers create, list order after a replace,
the kind filter across two pages, a stale replace and delete, each validation rejection, the limit,
and the absent control. A client test in `packages/api` (beside the existing client tests in
`packages/api/src/client.test.ts`) checks the request shapes, and that `isAnalysesUnavailable` is
true for a 404 from the list and false for a 404 from `get`.


### Milestone 2: the saved-analysis document codec

Create `apps/web/src/features/insights/document.ts`. It is the only code that knows the document
format. ADR-14 makes the format kansoku-ui's own, versioned by `documentVersion`.

Version 1 of the document is:

```typescript
type AnalysisDocumentV1 = {
  /** The tab kind the analysis opens as; it must agree with the envelope's kind. */
  tab: "metric" | "funnel" | "retention"
  /** A relative preset resolved against today when opened, or fixed dates. */
  range: { preset: RangePresetId } | { from: string; to: string }
  /** The tab's state without `from` and `to`. */
  state: Record<string, unknown>
}
```

Write these functions:

- `analysisKindOfTab(tabKind)`: `metric` → `trends`, `funnel` → `funnel`,
  `retention` → `retention`, anything else → `null` (not saveable).
- `encodeAnalysis({ tabKind, state, range })`: returns
  `{ kind, documentVersion: 1, document }`. It strips `from` and `to` from the state and parses the
  remainder with the kind's schema (`metricTabSearchSchema`, `funnelSearchSchema`,
  `retentionSearchSchema`, imported directly from their feature modules, with placeholder dates
  for the parse). It fails with a readable reason if the state does not parse or the encoded JSON
  exceeds `ANALYSIS_LIMITS.document`.
- `decodeAnalysis(saved, today)`: returns `{ ok: true, tabKind, state, title }` with `from`/`to`
  resolved, or `{ ok: false, reason }` for an unknown `documentVersion`, a tab that disagrees with
  `kind`, an unknown preset, or a state the kind's schema rejects. It never throws. A preset is
  resolved with `rangePresets` and the route's `closedDay` (`isClosedDayRoute`; funnel and
  retention tabs use their own routes), exactly as the Explorer's date-range control does.
- `suggestRange(state, today)`: the preset the tab's current `from`/`to` matches today (reuse
  `presetIdOf`, moving it to `packages/api/src/query/presets.ts` if importing it from a component
  module is awkward), otherwise fixed dates. The save dialog in plan 35 uses this.
- `canonicalDocument(document)`: a stable JSON string (sorted keys) used to tell whether a tab has
  changed since it was opened or saved.

Acceptance: `apps/web/src/features/insights/document.test.ts` round-trips one state per kind,
including a metric tab with `compose`, overlays (`ma`, `lines`) and `groupBy`, and a retention tab
with `days` and `curves`. It covers relative and fixed ranges, `closedDay` resolution for a
closed-day route, the rejection cases above, and the size limit.


### Milestone 3: server functions, linked tabs and `/insights/$id`

In `apps/web/src/server/kansoku.ts` add `listAnalyses`, `getAnalysis`, `createAnalysis`,
`replaceAnalysis` and `deleteAnalysis`, validated with the wire schemas and the existing
`withConnection`/`withId` validators. In `apps/web/src/lib/queries.ts` add `analysesKey`,
`analysesQuery(connectionId, page, kind?)`, `allAnalysesQuery(connectionId)` (pages of 100 until
exhausted, at most 10 pages, so at most the 1,000 limit), `analysisQuery(connectionId, id)`, and
`useCreateAnalysis`, `useReplaceAnalysis` and `useDeleteAnalysis`. Each mutation invalidates the
connection's analyses keys. Do not retry a `KansokuError` with status 404, 405 or 409 (see
`shouldRetry`).

Add a link from a tab to a saved analysis. In `apps/web/src/shell/tabs/registry.ts` give `Tab` an
optional field:

```typescript
link?: {
  type: "saved-analysis"
  connectionId: string
  analysisId: string
  revision: string
  name: string
  /** canonicalDocument of the analysis as last opened or saved: the baseline for "changed". */
  baseline: string
}
```

In `apps/web/src/shell/tabs/store.ts`, `isTab` keeps a tab whose `link` is malformed but drops the
link. Add `linkTab(id, link)`, `unlinkTab(id)` and `findLinkedTab(connectionId, analysisId)`.
`duplicateTab` and "open in new tab" copies carry no link, because a copy is not the saved
analysis. `kansoku-ui.tabs.v1` stays the storage key, since the field is additive.

Create `apps/web/src/features/insights/open.ts` with
`openSavedAnalysis(saved, connectionId, today)`. If a tab is already linked to this analysis on this
connection, it focuses that tab, keeping any edits as an editor would. Otherwise it decodes the
analysis, opens a tab of the decoded kind titled with the analysis name, and links it with the
analysis's revision and `canonicalDocument(saved.document)` as the baseline. It returns the tab
ID, or the decode failure.

Create the route `apps/web/src/routes/_shell/insights/$id.tsx`. Its component reads the analysis
with `analysisQuery` for the active connection. On success it calls `openSavedAnalysis` and
replaces the location with `links.explore(tabId)`. Otherwise it renders a small page in the shell.
"This analysis no longer exists" for a 404 from `get`. "Saved analyses are not available on this
kansoku" when `isAnalysesUnavailable`. "This analysis was saved by a newer kansoku-ui" (with the
reason) for a decode failure. All three link to `/insights`. Add
`links.insight(id)` (and `links.insights()` for `/insights`, which plan 34's route will answer) to
`apps/web/src/lib/links.ts`. The route lives under `_shell`, so it is inside the frame. It sets no
rail section of its own; plan 34 adds the rail entry.

Acceptance: an end-to-end test `apps/web/e2e/insights/open.spec.ts` (with an
`apps/web/e2e/insights/fixtures.ts` exporting `createAnalysis(page, input)` that posts to the fake,
like `createDefinition` in `apps/web/e2e/saved/fixtures.ts`) seeds a funnel analysis with steps
`page_view` and `signup` and range `last-30-days`. It visits `/insights/<id>` and asserts the URL is
`/explore/<tabId>`, the tab strip shows the analysis name, and the funnel's step pickers show both
events. A second visit focuses the same tab rather than opening another. Further cases: an unknown
ID shows the "no longer exists" page; after `POST /__fake/absent` the "not available" page shows; a
document with `documentVersion: 99` shows the "newer kansoku-ui" page.


### Milestone 4 (gated): reconcile with the delivered kansoku resource

Do not start this until IR-19 is delivered. Read `status` and `targetPlan` in
`../kansoku/docs/improvement-requests/save-named-analyses-for-an-account.md` at kansoku's HEAD,
and the Progress of the kansoku plan it names. kansoku marks a delivered request
`status: completed`, but has delivered work while the request still read `accepted`, so the plan's
Progress is the better evidence.

Compare the delivered OpenAPI document (`../kansoku/docs/api/openapi.json`) with the M1 schemas:
route name, field names, revision transport (body field, query parameter or `If-Match`), conflict
status (409 or 412), the limit's problem type, and list order. Change `wire/analysis.ts`, the
client and the fake to match, keeping the client's method signatures if possible so
`apps/web` does not change. Record any change in the Decision Log, and in ADR-14 if the shape it
describes changed. Record wire fixtures from a real kansoku with the existing recorder
(`packages/testing/src/scripts/record.ts`; add analysis requests to
`packages/testing/src/scripts/requests.ts`) and validate them in `packages/api/src/wire/wire.test.ts`.
Extend `apps/web/e2e/real/session.spec.ts` with a create → open `/insights/<id>` → replace →
delete roundtrip, and run it as the project's real-kansoku session describes
(`bun run test:e2e:real` from `apps/web`, against a disposable kansoku).


## Concrete Steps

Work from the repository root unless stated otherwise. The root `README.md` lists the scripts:
`bun run fake` starts the fake kansoku on port 8090, `bun run dev` starts the UI on port 3000
(point it at the fake with `KANSOKU_BASE_URL=http://127.0.0.1:8090`, as the README says),
`bun run test` runs every Vitest suite, and `bun run check` type-checks, lints and checks
formatting.

```bash
bun install
bun run test
bun run check
cd apps/web && bun run test:e2e -- e2e/insights
```

A manual check after M3, with `bun run fake` and `bun run dev` running in two terminals:

```bash
curl -s -X POST http://127.0.0.1:8090/analyses \
  -H 'Authorization: Bearer ksk_s_spec' -H 'Content-Type: application/json' \
  -d '{"name":"Visit to signup","kind":"funnel","documentVersion":1,
       "document":{"tab":"funnel","range":{"preset":"last-30-days"},
                   "state":{"route":"funnel","filters":[],"steps":["page_view","signup"]}}}'
```

```text
{"id":"…","name":"Visit to signup","kind":"funnel","revision":"1",…}
```

Then open `http://localhost:3000/insights/<id>`.


## Validation and Acceptance

The plan is accepted when M1 to M3 pass their tests above, the full suites stay green (`bun run test` at the root and `bun run test:e2e` in `apps/web`), `bun run check` passes, and the manual check shows the funnel tab. M4 is accepted
separately, once IR-19 is delivered, by the real-session roundtrip.

The representative producer/consumer check for this initiative is M3's end-to-end test. It
exercises the fake's resource, the server functions, the codec, the tab store and the route
together. Plans 34 and 35 build on it.


## Idempotence and Recovery

All steps are additive. The fake's state is in memory and `POST /__fake/reset` clears it. The tab
link is an optional field in localStorage. Older stored tabs have none, and a malformed one is
dropped, so no migration is needed. If M4 changes the wire shape, only the three files named in the
Decision Log change.


## Interfaces and Dependencies

This plan has no prerequisite inside the initiative. M4 depends on
`mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-19` being delivered.

It defines, for plans 34 and 35:

- `packages/api/src/wire/analysis.ts`: `analysisKind`, `analysisInput`, `savedAnalysis`,
  `ANALYSIS_LIMITS` and their types; `isAnalysesUnavailable` in `packages/api/src/errors.ts`.
- `apps/web/src/server/kansoku.ts`: `listAnalyses`, `getAnalysis`, `createAnalysis`,
  `replaceAnalysis`, `deleteAnalysis`.
- `apps/web/src/lib/queries.ts`: `analysesKey`, `analysesQuery`, `allAnalysesQuery`,
  `analysisQuery`, `useCreateAnalysis`, `useReplaceAnalysis`, `useDeleteAnalysis`.
- `apps/web/src/features/insights/document.ts`: `analysisKindOfTab`, `encodeAnalysis`,
  `decodeAnalysis`, `suggestRange`, `canonicalDocument`, `DOCUMENT_VERSION`.
- `apps/web/src/features/insights/open.ts`: `openSavedAnalysis`.
- `apps/web/src/shell/tabs/registry.ts` and `store.ts`: `Tab.link`, `linkTab`, `unlinkTab`,
  `findLinkedTab`.
- `apps/web/src/lib/links.ts`: `links.insights()`, `links.insight(id)`.
- `apps/web/e2e/insights/fixtures.ts`: `createAnalysis(page, input)`.
