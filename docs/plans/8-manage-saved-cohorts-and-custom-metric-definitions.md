---
id: 8
slug: manage-saved-cohorts-and-custom-metric-definitions
title: "Manage saved cohorts and custom metric definitions"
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
      at: 2026-11-04T17:35:05Z
      mode: "implement"
      note: "EP-8 implemented: cohorts and definitions, forms, hand-off, explorer integration"
---

# Manage saved cohorts and custom metric definitions

This ExecPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.
Record friction met while implementing in the friction-log bundle as it occurs (see FRICTION.md).


## Purpose / Big Picture

Kansoku keeps two kinds of saved analytical resources per account. A **cohort** is a named
set of identified users: either **behavioural** (users who did, or did not do, up to four
things within a lookback window, optionally narrowed by their current traits) or **static**
(an uploaded list of user IDs). A **custom metric definition** is a named, saved query:
either **simple** (count, unique count, sum, or average over one or more events, with saved
filters, grouping, and grain) or a **ratio** of two simple definitions. Both are created and
edited through kansoku's HTTP API, and both are then usable from every metric route: a
cohort as a filter (`cohort:eq:<uuid>`) or a grouping (`cohort:<uuid>`), a definition by
name on `/metrics/custom`.

Until this plan, the UI can only read: the explorer built by
`docs/plans/6-build-the-metric-explorer-for-time-series-and-grouped-metrics.md` lists
existing cohorts in its dimension picker but cannot create one, and a definition can be run
only if someone made it with `curl`. After this plan, an analyst opens the Cohorts section,
sees every cohort of the active connection with its kind and current size, creates a
behavioural cohort with the same filter editor the explorer uses, uploads a static member
list, previews members for a date range, and deletes a cohort with a warning about the saved
definitions that will break. In the Saved metrics section the analyst lists definitions,
creates simple and ratio definitions in a form that refuses what kansoku would refuse, runs
any definition in a new explorer tab, and, from the explorer, saves the current exploration
as a definition with one click. These are the only screens in the application that change
anything in kansoku. Running `bun run test:e2e --project saved` from the repository root
passes a Playwright suite that exercises all of it against the fake kansoku server.


## Progress

- [x] M1 — Cohort list and detail: `/cohorts` lists cohorts of the active connection in a
  TanStack Table over Relay pages with the cursor in the URL, a kind badge, and a size column
  for the default range; `/cohorts/$id` shows the definition, a members preview for a chosen
  range, and a delete action that names dependent definitions; the `cohort` sheet kind opens
  from the explorer; `apps/web/e2e/saved/cohorts-read.spec.ts` passes against the fake.
  (2026-11-04: `cohorts-read.spec.ts` passes: list, kinds, sizes, the cursor in the URL, detail, range re-fetch, delete naming dependents, and `cohort_not_found`.)
- [x] M2 — Cohort editors: creating and editing behavioural cohorts (conditions with
  did/didNot, within-days, occurrence bounds, condition filters through `FilterEditor` and
  `EventPicker`, user-trait filters) and static cohorts (name, then a member upload that
  dedupes, trims, and caps at 50,000 IDs) through `@tanstack/react-form`; kansoku's
  `invalid_cohort` and `invalid_filter` problems render verbatim;
  `apps/web/e2e/saved/cohorts-write.spec.ts` passes.
  (2026-11-04: `cohorts-write.spec.ts` passes: the guide's `power_users` and `q3_beta`, field errors, four conditions, kind immutability, verbatim `invalid_cohort`, and the 1024-character and 50,000 refusals.)
- [x] M3 — Definition list, detail, editors, and the save-from-explorer handoff:
  `/saved-metrics`, `/saved-metrics/$id`, and `/saved-metrics/new` exist; simple and ratio
  definitions can be created, edited, and deleted; `/saved-metrics/new?from=<encoded
  MetricQuery>` prefills a simple definition from an exploration and lists what it dropped;
  the `definition` sheet kind opens from the explorer; `apps/web/e2e/saved/definitions.spec.ts`
  passes.
  (2026-11-04: `definitions.spec.ts` passes: simple and ratio, the grammar string in the raw view, `invalid_metric`, edit and delete, Run in explorer, and both hand-off outcomes.)
- [x] M4 — Explorer integration and the suite: a cohort created here appears in the
  explorer's `DimensionPicker` as `cohort:<uuid>` and in `FilterEditor` as the `cohort`
  dimension without a reload; "Run in explorer" on a definition opens a metric tab with route
  `custom` and the definition's name; `bun run test:e2e --project saved` passes every spec
  under `apps/web/e2e/saved/`, and `bun run check` and `bun run test` stay clean.
  (2026-11-04: `explorer-integration.spec.ts` passes: a new cohort reaches both pickers without a reload and its sheet opens; `bun run test:e2e -- --project saved` shows 21 passed.)


## Surprises & Discoveries

- A schema passed as a TanStack Form validator pins its errors on fields with no field instance (a condition's event, a ratio's numerator), and they never clear, so `canSubmit` stays false and a corrected form silently will not submit. Forms with nested values validate inside `onSubmit` with `issuesOf` and hold the issues themselves.
- The shadcn `Textarea` is `field-sizing-content`; with 50,000 lines every keystroke would lay them all out, so the member list is fixed height. The app handles 50,001 IDs in under 200 ms; it is Playwright's `fill` that takes minutes at that size, so the spec pastes.
- The fake logs paths and not query strings, so the plan's "request log shows the cohort id" is asserted on the URL's filter and on the fake receiving the metric request; the unit tests of `toWireParams` cover the serialization.
- The list tables use `@tanstack/react-table` for the row model and React Aria's collection table for rendering; there is no client sorting, because a Relay page is ordered by the server.


## Decision Log

- Decision: Cohort and definition forms are built with `@tanstack/react-form` and validated
  with zod schemas derived from `@kansoku-ui/api`'s wire schemas (`cohortDefinition`,
  `metricDefinition`, `ratioMetric`), so a body the form accepts is one kansoku accepts; the
  server's problem document is still rendered verbatim whenever kansoku disagrees.
  Rationale: The MasterPlan fixes TanStack Form for non-trivial forms and names the wire
  schemas as the single source of kansoku's shapes
  (`mori://shinzui/kansoku/okf/adrs/concepts/ADR-19`,
  `mori://shinzui/kansoku/okf/adrs/concepts/ADR-20`). Duplicating the rules by hand would
  drift; trusting the form alone would hide server-side rules such as unique names.
  Date: 2026-11-04

- Decision: All mutations go through the server functions plan 2 defined
  (`createCohort`, `updateCohort`, `deleteCohort`, `replaceCohortMembers`,
  `createDefinition`, `updateDefinition`, `deleteDefinition`) and invalidate
  `cohortsQuery` or `definitionsQuery` through the mutation helpers in
  `apps/web/src/lib/queries.ts`; this plan adds no server function and no direct fetch.
  Rationale: The MasterPlan's credential boundary makes the Start server the only caller of
  kansoku; the service token must never reach the browser.
  Date: 2026-11-04

- Decision: The explorer's "Save as metric definition" handoff is a navigation to
  `/saved-metrics/new?from=<encoded MetricQuery>`; this plan owns the mapping from a
  `MetricQuery` to a simple definition and drops, with a visible notice, whatever a
  definition cannot carry (route-specific options, the date range, cohort grouping).
  Rationale: Plan 6 owns the explorer and only needs a link target; the definition schema is
  this plan's domain, so the lossy mapping and its explanation belong here.
  Date: 2026-11-04


## Outcomes & Retrospective

Complete on 2026-11-04. Analysts can list, create, edit, and delete cohorts and definitions, upload static members, and move between saved resources and the explorer in both directions; 21 browser specs cover it against the fake. The session against a real kansoku belongs to the Phase 3 gate. No friction entries were recorded under this plan.


## Context and Orientation

This repository is the kansoku analytics UI, a bun workspace coordinated by
`docs/masterplans/1-build-the-kansoku-analytics-ui.md`; read its Integration Points first,
because every name below comes from there. **Kansoku** is the analytics service checked out
beside this repository at `../kansoku`. Its cohort and definition contracts are documented
in `../kansoku/docs/guides/query-metrics.md` (sections "Cohorts", "OR filters", and
"Custom metrics") and typed in `../kansoku/docs/api/openapi.json` (schemas `Cohort`,
`CohortDefinition`, `CohortCondition`, `CohortMembers`, `CohortSize`, `MetricDefinition`,
`RatioMetric`, `CustomDefinition`, `SavedMetric`, `Connection_Cohort`,
`Connection_SavedMetric`, `Connection_Text`, `PageInfo`, `RelayPageError`,
`ProblemDetails`). The browser never calls kansoku directly; it calls **server functions**
(TanStack Start functions that run on the Node server and hold the service token) defined in
`apps/web/src/server/kansoku.ts`.

### What exists when this plan starts

Its hard dependency, `docs/plans/6-build-the-metric-explorer-for-time-series-and-grouped-metrics.md`,
is Complete, which transitively means plans 1 to 5 are too. Concretely:

`packages/api` (`@kansoku-ui/api`) exports the wire schemas under `packages/api/src/wire/`
(`cohort`, `cohortDefinition`, `cohortCondition`, `cohortMembers`, `cohortSize`,
`metricFilter`, `metricDefinition`, `ratioMetric`, `customDefinition`, `savedMetric`,
`connection<T>`, `relayPageError`, `problemDetails`), the `MetricQuery` model and
`metricQuerySearchSchema` under `packages/api/src/query/`, the public bounds in
`packages/api/src/limits.ts` (including the 50,000 static-member cap, the eight filter groups
of eight OR terms, and the Relay page maximum of 100), and `KansokuError` (`{status, code,
title, detail, retryable, parameter?}`).

`apps/web/src/server/kansoku.ts` exports `listCohorts`, `getCohort`, `createCohort`,
`updateCohort`, `deleteCohort`, `listCohortMembers`, `replaceCohortMembers`,
`getCohortSize`, `listDefinitions`, `getDefinition`, `createDefinition`,
`updateDefinition`, `deleteDefinition`, and `getSchemaCatalog`, each taking
`connectionId`. `apps/web/src/lib/queries.ts` exports `cohortsQuery(connectionId, page)`,
`definitionsQuery(connectionId, page)`, and `schemaCatalogQuery(connectionId)` as TanStack
Query `queryOptions`, plus mutation helpers that invalidate them. Every key starts with
`["kansoku", connectionId]`.

`apps/web/src/shell/` (plan 4) owns the layout. The route files `/cohorts`, `/cohorts/$id`,
`/saved-metrics`, `/saved-metrics/new`, and `/saved-metrics/$id` already exist as
placeholders under `apps/web/src/routes/_shell/`; this plan replaces their components and
never renames them. The typed link builders `links.cohort(id)` and `links.definition(id)`
exist in `apps/web/src/lib/links.ts`; `formatNumber`, `formatDateRange`, and
`formatRelativeTime` exist in `apps/web/src/lib/format.ts`. The right sheet
(`apps/web/src/shell/right-sheet.tsx`) exposes `registerSheet(kind, Component)` where the
component receives `{ref, close}`, and `useRightSheet().open({kind, ref})`. The right
sidebar (`apps/web/src/shell/right-sidebar.tsx`) accepts page content through
`<RightSidebarContent>`. The tab workspace (`apps/web/src/shell/tabs/`) exposes
`openTab(kind, state?, title?)` to create a tab of a registered kind and navigate to it.

`apps/web/src/features/explore/` (plan 6) exports `FilterEditor` (edits `FilterGroup[]`:
AND groups of OR terms, each term `{dimension, op, value?}`), `EventPicker` (one or many
registered event names from the schema catalog, with version notes), `DimensionPicker`,
and `DateRangeControl`; it registered the `metric` tab kind whose state holds a
`MetricQuery`, and its "Save as metric definition" action navigates to
`/saved-metrics/new?from=<encoded MetricQuery>` where the encoding is the same
`metricQuerySearchSchema` serialization the tab route uses.

`packages/ui` (`@kansoku-ui/ui`) holds the shadcn React Aria components; the ones this plan
needs are `table`, `pagination`, `badge`, `button`, `field`, `input`, `input-group`,
`textarea`, `select`, `toggle-group`, `dialog`, `alert-dialog`, `tabs`, `tooltip`,
`empty`, `skeleton`, and `sonner` (toasts). Lists are composed per shadcn's data-table
recipe over `@tanstack/react-table` 9.3.1, as the MasterPlan fixes (the aria registry has no
`data-table` item).

`packages/testing` (plan 3) provides the **fake kansoku server** (`bun run fake`, port
8090) with in-memory cohorts and definitions, Relay pagination, and the documented problem
codes; Playwright starts it.

**ADR context.** `docs/adr/` is bootstrapped by plan 1 and plan 2 writes its first record
(the server-side credential boundary); read what exists there. Cross-repository decisions
binding this plan: `mori://shinzui/kansoku/okf/adrs/concepts/ADR-19` (saved query-time
cohorts and static membership: PostgreSQL owns definitions, kind is immutable, membership is
evaluated at query time over `[to − withinDays, to)`, static uploads replace at most 50,000
IDs), `mori://shinzui/kansoku/okf/adrs/concepts/ADR-20` (custom metric definitions and
bounded OR filters: definitions contain no SQL, names are labels, request filters conjoin with
saved filters), `mori://shinzui/kansoku/okf/adrs/concepts/ADR-8` (RFC 9457 problem
details), and `mori://shinzui/kansoku/okf/adrs/concepts/ADR-9` (bounded complete
responses).

### The contracts, as kansoku defines them

The paragraphs below condense the guide and the OpenAPI document; those files are the
authority when something here is unclear.

**Cohort definitions.** `POST /cohorts` and `PUT /cohorts/{id}` take a
`CohortDefinition`: `{name, kind: "behavioural" | "static", conditions?: CohortCondition[],
traits?: MetricFilter[]}`. Names are unique within an account. Updating preserves the kind;
the kind is immutable after creation. A behavioural definition has one to four conditions
plus optional trait filters; a trait-only definition may omit conditions; a static
definition has neither. All conditions and trait filters are ANDed. A `CohortCondition` has
exactly one of `did` or `didNot` (an event name, which need not be registered), `withinDays`
in 1..365, optional `atLeast` and `atMost` (non-negative occurrence counts; without bounds
the minimum is one; an upper bound alone includes zero occurrences), and optional `filters`
in the metric-filter grammar (JSON terms `{dimension, op, value}` or `{or: [...]}`). Event
property filters must be declared for that event; `traits` accepts only `user:` filters;
condition filters also accept `org:` traits including numeric `org:seats`. Membership is
evaluated at query time over each condition's `[to − withinDays, to)` window and selects
identified users; anonymous-only subjects fall into the `out` group. The response is a
`Cohort`: `{id: uuid, definition, createdAt, updatedAt}`. Invalid definitions return 400
`invalid_cohort`; unknown or foreign IDs return 404 `cohort_not_found`; a bad filter returns
400 `invalid_filter`. `DELETE /cohorts/{id}` returns `true`; after deletion every metric
reference and every saved definition that references the cohort fails with
`cohort_not_found`.

**Static members.** `PUT /cohorts/{id}/members` with `{userIds: string[]}` replaces the
whole list: at most 50,000 non-empty IDs of at most 1024 characters, duplicates removed by
the server, an empty list clears the cohort, repeated uploads are safe, and the response is
`CohortSize` `{size}`. `GET /cohorts/{id}/members?from=&to=` returns a Relay connection of
strings (`Connection_Text`: `{edges: [{node: string, cursor}], pageInfo}`); for behavioural
cohorts it lists identified users observed in `[from, to)` who satisfy the definition
anchored on `to`, for static cohorts all uploaded IDs regardless of events.
`GET /cohorts/{id}/size?from=&to=` returns `{size}` for the same population.

**Relay pagination.** `GET /cohorts`, `GET /cohorts/{id}/members`, and
`GET /metric-definitions` take `first` (0..100) with `after`, or `last` (0..100) with
`before`; the default page is 20 when neither is given; combining the two directions is an
error. The response has `edges` (`{node, cursor}`) and `pageInfo` (`hasNextPage`,
`hasPreviousPage`, `startCursor?`, `endCursor?`). Cursors are opaque; return them unchanged.
Pagination faults are 400 with the Relay JSON error shape `{code, message, retryable,
parameter}` (`RelayPageError`), not a problem document; the API client already turns both
into `KansokuError`. Definition pages order by UUID; concurrent edits can change a walk.

**Custom metric definitions.** A simple `MetricDefinition` is `{name, description?,
eventNames, aggregation, aggregationProperty?, filters, groupBy, timeGrain?}`: `name` has
1..200 characters and is unique within the account; `eventNames` has 1..100 names
(unregistered names are allowed, but property dimensions then cannot be validated);
`aggregation` is `count`, `unique_count`, `sum`, or `average`; `sum` and `average` require
`aggregationProperty`, a numeric property declared across every listed event;
`filters` is a list of grammar strings (each string is one AND group; alternatives inside it
are separated by `|`, as in `prop:plan:eq:pro|prop:plan:eq:enterprise`; `set`/`unset` omit
the operand; a literal `|` in an operand needs the JSON form), at most eight groups of eight
terms and 16 KiB combined with request filters; `groupBy` has up to two full dimension names;
`timeGrain` defaults to day. A `RatioMetric` is `{name, description?, numerator,
denominator}` whose components are simple definitions with empty `groupBy` and null
`timeGrain`; ratios are unbucketed, reject event-property grouping, and return zero for a
zero denominator. `CustomDefinition` is the union of the two. `POST /metric-definitions`
and `PUT /metric-definitions/{id}` return a `SavedMetric` `{id, definition, createdAt,
updatedAt}`; a duplicate name or invalid body returns 400 `invalid_metric`; unknown IDs
return 404 `metric_not_found`; `DELETE` returns `true`. A saved definition is run with
`GET /metrics/custom?metric=<name>&from=&to=` plus optional `groupBy`, `timeGrain`, and
`filter`, which override or conjoin with the saved defaults; in the query model that is the
`custom` route with `metric` set.

Two terms used below: a **Relay page** is one `{edges, pageInfo}` answer; the **default
range** is the explorer's default date preset (the last 30 days ending today, from
`presets.ts` in `@kansoku-ui/api`), which this plan uses wherever a size or member preview
needs a range the analyst has not yet chosen.


## Plan of Work

### Milestone 1 — cohort list, detail, and the cohort sheet

Create `apps/web/src/features/cohorts/` with `cohorts-page.tsx`, `cohort-detail.tsx`,
`cohort-sheet.tsx`, `cohort-columns.tsx`, `members-preview.tsx`, and `register.ts`
(which calls `registerSheet("cohort", CohortSheet)` and is imported from
`apps/web/src/features/index.ts`).

`cohorts-page.tsx` replaces the placeholder component of `apps/web/src/routes/_shell/cohorts/index.tsx`.
The route's `validateSearch` is a zod schema `{after?: string, before?: string, first?:
number, last?: number}`, so the current Relay page lives in the URL. The page reads
`cohortsQuery(connectionId, page)` with `useQuery`, and renders a TanStack Table (columns
from `cohort-columns.tsx`: name as a link to `links.cohort(id)`, kind as a `Badge`
("behavioural" or "static"), a conditions summary such as "did feature_used ≥3 in 30d · did
not subscription_cancelled in 90d · 1 trait", size, and updated-at through
`formatRelativeTime`). The size column renders a small per-row `useQuery` on
`getCohortSize` for the default range with a skeleton while loading, so a page of 20 issues
20 light requests; it is a column the analyst can hide. Below the table, previous and next
controls use `pageInfo` and write `after`/`before` into the search parameters through typed
navigation. The page header has a "New cohort" button that opens the creation dialog from
Milestone 2 (render a disabled button with a tooltip "Coming in the next milestone" until
then). An empty connection shows the `empty` component with the same button.

`cohort-detail.tsx` replaces `apps/web/src/routes/_shell/cohorts/$id.tsx`. It loads the
cohort with `getCohort`, shows the definition as a readable description (one line per
condition, the trait filters, and the kind), the created and updated timestamps, and two
actions: "Use in explorer" (opens a metric tab with `openTab("metric", createDefault())`
after adding the filter term `{dimension: "cohort", op: "eq", value: id}`) and "Delete". The
`members-preview.tsx` section has a `DateRangeControl` (no grain) defaulting to the default
range, shows `getCohortSize` for that range as a headline number, and lists one Relay page
of `listCohortMembers` in a plain table with previous and next controls, keeping its own
`after`/`before` in component state (not the URL, to keep the page's URL about the cohort).
Deleting opens an `alert-dialog` whose body says that metric queries and saved definitions
referencing this cohort will fail with `cohort_not_found`, and lists the saved definitions
that reference the cohort id in any filter string (scan `definitionsQuery` pages until
`hasNextPage` is false, or the first 100, and say "and more" if the walk stopped); confirming
calls `deleteCohort`, invalidates `cohortsQuery`, toasts "Deleted <name>", and navigates to
`/cohorts`.

`cohort-sheet.tsx` is the `cohort` sheet kind: given `ref` (the cohort id) it shows the same
definition summary and size for the default range, with "Open" linking to the detail page.
Plan 6's `DimensionPicker` and `FilterEditor` call `useRightSheet().open({kind: "cohort",
ref: id})` from their cohort entries' info affordance once this kind exists; until then those
affordances are hidden, which is why this plan, not plan 6, adds the call.

### Milestone 2 — cohort editors

Create `apps/web/src/features/cohorts/cohort-form.tsx` (shared by create and edit),
`condition-editor.tsx`, `static-members-editor.tsx`, and `cohort-schemas.ts`.

`cohort-schemas.ts` derives the form schema from the wire schema: `cohortDefinition`
refined so that `kind === "behavioural"` requires 1..4 conditions or at least one trait,
`kind === "static"` forbids both, each condition has exactly one of `did` and `didNot`, and
`traits` contains only terms whose dimension starts with `user:`; `withinDays` is an integer
in 1..365; `atLeast` and `atMost` are optional non-negative integers with `atLeast <=
atMost` when both are present. The form's internal value type is the editor's shape (the
`FilterGroup[]` that `FilterEditor` edits, rather than wire filter JSON); `toWireDefinition`
and `fromWireDefinition` convert.

`cohort-form.tsx` uses `@tanstack/react-form`. Read the pinned version's documentation in the
local corpus before writing it: `/Users/shinzui/Keikaku/hub/tanstack/tanstack-form-project/form/docs/framework/react/quick-start.md`
(`createFormHookContexts`, `createFormHook`, `useAppForm`, `form.AppField`, `form.AppForm`,
Standard Schema validators), `docs/framework/react/guides/validation.md` (zod passed as
`validators.onChange` or `onSubmit`; schema errors arrive in `state.errorMap` keyed by field
name), `docs/framework/react/guides/arrays.md` (`mode="array"`, `pushValue`,
`removeValue`, `moveValue`, subfields named `conditions[${i}].withinDays`),
`docs/framework/react/guides/form-composition.md`, and
`docs/framework/react/guides/submission-handling.md` (`onSubmitMeta`). Create the
app-wide hook once in `apps/web/src/lib/form.ts` with `createFormHookContexts` and
`createFormHook`, binding field components built on `@kansoku-ui/ui/components/field`
(`TextField`, `NumberField`, `SelectField`, `SwitchField`) and a `SubmitButton`; this plan
creates that module and later plans reuse it. The cohort form has fields `name` (1..200
characters, required), `kind` (a toggle group, disabled when editing because the kind is
immutable), `conditions` (an array field rendering `condition-editor.tsx` per row with
"Add condition" disabled at four), and `traits` (a `FilterEditor` restricted to `user:`
dimensions, which the editor supports through its `allowedNamespaces` prop that plan 6
provides for the experiment builder's same restriction).

`condition-editor.tsx` renders one condition: a did/did-not toggle; an `EventPicker` for the
event name (single selection, allowing a free-text unregistered name with a hint that
property filters then cannot be validated); a `withinDays` number input (1..365) with
preset links 7, 30, 90, 365; optional `atLeast` and `atMost` inputs shown behind an
"occurrence bounds" disclosure, with the explanation that no bounds means at least once and
an upper bound alone includes zero; and a `FilterEditor` for condition filters, which allows
`prop:` dimensions of the chosen event, `org:` traits, and builtin dimensions, and shows a
notice when `didNot` is chosen that the complete occurrence test is negated.

On submit, the form calls `createCohort` or `updateCohort` through the mutation helper,
which invalidates `cohortsQuery`; success toasts and navigates to the detail page. A
`KansokuError` from the server (`invalid_cohort`, `invalid_filter`, or a 400 `invalid_cohort`
whose detail says the name is taken) is rendered verbatim in a problem block above the submit
button — title, code, detail — and, when `parameter` names a field, also as that field's
error. Creation opens from the list page's "New cohort" button in a `dialog`; editing opens
from the detail page's "Edit" button and navigates to the same dialog with the existing
definition loaded.

`static-members-editor.tsx` lives on the detail page of a static cohort. It offers a
`textarea` (one ID per line, commas and whitespace also accepted as separators) and a file
input for `.txt` or `.csv` read in the browser; it trims, drops empty lines, dedupes
case-sensitively, shows "N unique IDs (M duplicates removed)", refuses any ID longer than
1024 characters with the offending line numbers, refuses more than 50,000 unique IDs with the
message naming the cap from `limits.ts`, and warns in red that uploading replaces the whole
list (an empty upload clears it, behind an explicit "Clear all members" confirmation).
Submit calls `replaceCohortMembers`, shows the returned size, and invalidates the size and
members queries. Behavioural cohorts do not render this editor.

### Milestone 3 — definitions

Create `apps/web/src/features/definitions/` with `definitions-page.tsx`,
`definition-detail.tsx`, `definition-form.tsx`, `definition-schemas.ts`,
`from-query.ts`, `definition-sheet.tsx`, and `register.ts` (registering the
`definition` sheet kind).

`definitions-page.tsx` replaces `apps/web/src/routes/_shell/saved-metrics/index.tsx` with
the same Relay-paged TanStack Table shape as the cohort list: name linking to
`links.definition(id)`, a kind badge ("simple" or "ratio"), a summary ("sum of amount over
payment_completed by prop:plan, daily" or "unique_count of a ÷ count of b"), and updated-at.
"New definition" navigates to `/saved-metrics/new`.

`definition-detail.tsx` replaces `apps/web/src/routes/_shell/saved-metrics/$id.tsx`: the
readable definition, the raw JSON behind a disclosure, timestamps, and three actions:
"Run in explorer" (calls `openTab("metric", state)` where `state` is the metric tab's flat state (the `MetricQuery` fields plus chart
options, as plan 6's `metricTabSearchSchema` defines it) for the `custom` route with `metric: definition.name`, the default range, and, for a simple definition, the
saved `groupBy` and `timeGrain` copied in so the explorer shows them as the request
overrides they are), "Edit" (opens the form), and "Delete" (an `alert-dialog`; confirming
calls `deleteDefinition`, invalidates `definitionsQuery`, toasts, and navigates to the list).

`definition-schemas.ts` derives the form schema from `metricDefinition` and `ratioMetric`:
a discriminator `kind: "simple" | "ratio"` in the form value; `name` 1..200; `eventNames`
1..100 and non-empty; `aggregationProperty` required when `aggregation` is `sum` or
`average` and forbidden otherwise; `groupBy` at most two distinct dimensions; ratio
components with empty `groupBy` and no `timeGrain`; filters edited as `FilterGroup[]` and
serialized to grammar strings by `filterGroupToGrammar(group)` (terms joined with `|`, `set` and
`unset` without an operand, values JSON-encoded when they are not plain identifiers, and
the JSON `{or: [...]}` form used automatically when any operand contains `|`). Plan 2 provides
`filterGroupToGrammar` and its inverse `parseFilterGrammar` in `packages/api/src/query/filters.ts`;
extend their unit tests with round trips of the guide's examples
(`prop:plan:eq:pro|prop:plan:eq:enterprise`, `source:eq:web`, `cohort:eq:<uuid>`).

`definition-form.tsx` uses the app form hook: a kind toggle (simple or ratio, disabled when
editing); `name` and `description`; for simple, an `EventPicker` (multiple, up to 100, free
text allowed), an `aggregation` select, an `aggregationProperty` combobox listing the
numeric properties declared across every selected event per the schema catalog (free text
allowed with a warning when a selected event does not declare it), a `FilterEditor`, a
`DimensionPicker` (up to two), and a `timeGrain` select; for ratio, two nested component
editors ("Numerator" and "Denominator") each with events, aggregation, property, and
filters, and no grouping or grain. Submit calls `createDefinition` or `updateDefinition`;
`invalid_metric`, `invalid_filter`, and `metric_not_found` problems render verbatim as in the
cohort form, with the duplicate-name case surfaced on the `name` field when the detail says
so.

`from-query.ts` implements the handoff: `/saved-metrics/new` validates an optional `from`
search parameter with `metricQuerySearchSchema` and, when present, calls
`definitionFromQuery(query)`, which returns `{definition, dropped: string[]}`. The mapping:
`events`, `page-views`, `feature-adoption`, `revenue`, `organizations`, and ad-hoc `custom`
queries become a simple definition whose `eventNames` are the names from an `event_name`
`eq`/`in` filter term (or, for `page-views`, `["page_view"]`, for `feature-adoption`,
`["feature_used"]`, for `revenue`, `["payment_completed"]` with aggregation `sum` of
`amount`, and for ad-hoc `custom`, its `events`, `aggregation`, and `property`), `filters`
from the remaining groups through `filterGroupToGrammar`, `groupBy` from the query (dropping any
`cohort:<uuid>` grouping with the reason "definitions cannot group by cohort membership; add
a cohort filter instead"), and `timeGrain` from the query; the date range is always dropped
("definitions are run over a range you choose at query time"); route options such as
`includeBots`, `window`, `measure`, and `aggregate` are dropped by name; an ad-hoc ratio
`custom` query (one with `denominatorEvents`) becomes a ratio definition; every other route
(users, sessions, acquisition, stickiness, lifecycle, conversion, retention, funnel, paths,
experiments) yields no definition and the page shows "This analysis cannot be saved as a
metric definition" with the reason and an empty form. The page renders the prefilled form
with a dismissible notice listing `dropped`.

`definition-sheet.tsx` is the `definition` sheet kind (quick view with "Run in explorer" and
"Open"); plan 6's explorer opens it from the `custom` route's metric name field once it
exists.

### Milestone 4 — explorer integration and the suite

Wire the two sheet calls in plan 6's components (`DimensionPicker`'s cohort entries and the
`custom` route's metric field), guarded by `hasSheetKind("cohort")` so plan 6's own suite
is unaffected if this plan is reverted. Confirm that creating a cohort in one tab and
switching to a metric tab shows it in `DimensionPicker` without a reload: the creation
mutation invalidates `cohortsQuery`, which the picker reads. Add the `saved` Playwright
project to `apps/web/playwright.config.ts` (copy the `explore` project's shape) and finish
the specs described under Validation and Acceptance.


## Concrete Steps

Commands run from the repository root. For manual work start the fake and the app in two
terminals:

```bash
bun run fake
```

```bash
KANSOKU_BASE_URL=http://127.0.0.1:8090 KANSOKU_SERVICE_TOKEN=ksk_s_fake bun run dev
```

Open `http://localhost:3000/cohorts`. The fake starts with no cohorts, so the page shows the
empty state until you create one.

Create the feature directories:

```bash
mkdir -p apps/web/src/features/cohorts apps/web/src/features/definitions apps/web/e2e/saved
```

Register both sheet kinds by importing `apps/web/src/features/cohorts/register.ts` and
`apps/web/src/features/definitions/register.ts` from `apps/web/src/features/index.ts`.

The app-wide form hook, created once in `apps/web/src/lib/form.ts`:

```typescript
import { createFormHook, createFormHookContexts } from "@tanstack/react-form"

import { NumberField, SelectField, SubmitButton, SwitchField, TextField } from "@/components/form-fields"

export const { fieldContext, formContext, useFieldContext, useFormContext } = createFormHookContexts()

export const { useAppForm, withForm } = createFormHook({
  fieldContext,
  formContext,
  fieldComponents: { TextField, NumberField, SelectField, SwitchField },
  formComponents: { SubmitButton },
})
```

The behavioural condition rows use the array mode documented in the corpus's
`docs/framework/react/guides/arrays.md`:

```tsx
<form.Field name="conditions" mode="array">
  {(field) => (
    <>
      {field.state.value.map((_, index) => (
        <ConditionEditor key={index} form={form} index={index} onRemove={() => field.removeValue(index)} />
      ))}
      <Button isDisabled={field.state.value.length >= 4} onPress={() => field.pushValue(emptyCondition())}>
        Add condition
      </Button>
    </>
  )}
</form.Field>
```

Verify the grammar serializer against the guide's examples with a unit test in
`packages/api/src/query/filters.test.ts`:

```typescript
import { describe, expect, it } from "vitest"

import { parseFilterGrammar, filterGroupToGrammar } from "./filters"

describe("filter grammar strings", () => {
  it("round-trips an OR group of plan terms", () => {
    const text = "prop:plan:eq:pro|prop:plan:eq:enterprise"
    expect(filterGroupToGrammar(parseFilterGrammar(text))).toBe(text)
  })

  it("uses the JSON form when an operand contains a pipe", () => {
    const group = { terms: [{ dimension: "prop:note", op: "eq", value: "a|b" }] }
    expect(filterGroupToGrammar(group).startsWith("{")).toBe(true)
  })
})
```

Check, test, and run the browser suite after each milestone:

```bash
bun run check
bun run test
bun run test:e2e --project saved
```

Expected final transcript shape for the last command:

```text
Running 9 tests using 4 workers
  9 passed (38.0s)
```


## Validation and Acceptance

All specs run against the fake kansoku server, which starts empty, keeps cohorts and
definitions in memory for the run, and allocates UUIDs; specs create what they need and use
`gotoShell` from `apps/web/e2e/shell/fixtures.ts`.

`apps/web/e2e/saved/cohorts-read.spec.ts`: with the fake reset through `POST /__fake/reset` and three cohorts created through
its public API (`POST /cohorts` from the spec's `beforeEach` using Playwright's `request`
fixture), `/cohorts`
lists three rows with kind badges and sizes; `?first=2` shows two rows and a working "Next"
that writes `after=` into the URL; the detail page shows the definition summary, the size
headline, and a member list for the default range; changing the preview range re-fetches
the size; the delete dialog of a cohort referenced by a seeded definition names that
definition; confirming navigates to `/cohorts` with one row fewer.

`apps/web/e2e/saved/cohorts-write.spec.ts`: "New cohort" opens the dialog; submitting an
empty name shows the field error; a behavioural cohort `power_users` with a condition "did
feature_used at least 3 within 30 days with prop:feature eq export" and a second condition
"did not subscription_cancelled within 90 days" and a trait `user:plan eq pro` is created,
and the detail page shows all three; "Add condition" is disabled after four; editing the
cohort shows the kind control disabled and saving a changed name updates the list; creating
a second cohort with the same name renders the fake's `invalid_cohort` problem verbatim
with its code visible; a static cohort `q3_beta` is created, the textarea upload
`alice\nbob\nalice\n` reports "2 unique IDs (1 duplicate removed)" and the size headline
reads 2 after submit; pasting an ID of 1025 characters is refused with the line number; a
fixture of 50,001 generated IDs is refused with the cap message.

`apps/web/e2e/saved/definitions.spec.ts`: "New definition" renders the simple form; choosing
`sum` reveals the property combobox and submitting without it shows the field error;
creating `paid_revenue` (sum of `amount` over `payment_completed`, filter
`prop:plan in [pro, enterprise]`, group by `prop:plan`, daily) succeeds and the detail shows
the grammar string `prop:plan:in:["pro","enterprise"]` in the raw view; creating a ratio
`checkout_rate` (unique_count of `payment_completed` over unique_count of `user_registered`)
succeeds and its summary reads "unique_count of payment_completed ÷ unique_count of
user_registered"; a duplicate name renders `invalid_metric` verbatim; "Run in explorer"
opens a new tab whose address encodes `route=custom` and `metric=paid_revenue` and whose
chart renders after the run; opening `/saved-metrics/new?from=<encoded revenue query with
groupBy prop:plan and a date range>` prefills `payment_completed`, `sum`, `amount`, and
`prop:plan`, and the notice lists the dropped date range; opening it with an encoded
retention query shows "cannot be saved" with the reason.

`apps/web/e2e/saved/explorer-integration.spec.ts`: create cohort `beta` in one browser tab,
open a metric tab, and find `cohort:<uuid>` (labelled "beta") in `DimensionPicker` and the
`cohort` dimension in `FilterEditor` without reloading; choosing it as a filter and running
produces a request to the fake whose `filter` parameter contains the cohort id (assert
through the fake's request log endpoint `GET /__fake/requests`, provided by plan 3); the
info affordance on the cohort entry opens the `cohort` sheet with the definition summary.

Required acceptance for the plan: the four specs pass with `bun run test:e2e --project
saved`; `bun run check` and `bun run test` are clean; and a manual session against the fake
reproduces the guide's `power_users` and `q3_beta` examples and the `paid_revenue`
definition through the UI, with the fake's request log showing bodies identical in content
to the guide's JSON. Repeating the same session against a real kansoku belongs to the Phase 3
release gate owned by `docs/plans/9-build-the-overview-page-and-event-catalog.md`.


## Idempotence and Recovery

Every step adds files under `apps/web/src/features/cohorts/`,
`apps/web/src/features/definitions/`, `apps/web/src/lib/form.ts`,
`apps/web/src/components/form-fields.tsx`, and `apps/web/e2e/saved/`, replaces placeholder
components in existing route files, and adds import lines to
`apps/web/src/features/index.ts`; re-running a step rewrites the same files. The fake server
holds cohorts and definitions in memory, so restarting it resets state; its `/__fake/reset`
endpoint is safe to call repeatedly. Against a real kansoku, cohort and definition creation
are real writes to the account the connection's service token belongs to: use a development
account's token for manual checks, and delete what you created. Deleting a cohort is
irreversible in kansoku (member facts are hidden and references fail with
`cohort_not_found`); the UI's confirmation dialog is the only guard, so never automate the
delete flow against a real connection. Static member replacement is idempotent on the
server (repeated uploads of the same list are safe) and serialized per cohort by kansoku.


## Interfaces and Dependencies

Hard prerequisite, declared by the MasterPlan: `docs/plans/6-build-the-metric-explorer-for-time-series-and-grouped-metrics.md`
Complete, which transitively requires plans 2, 3, 4, and 5. Verify before starting that
`apps/web/src/server/kansoku.ts` exports the fourteen cohort, definition, and catalog server
functions named in Context and Orientation; that `apps/web/src/lib/queries.ts` exports
`cohortsQuery`, `definitionsQuery`, `schemaCatalogQuery`, and the mutation helpers; that
`apps/web/src/features/explore/` exports `FilterEditor` (with `allowedNamespaces`),
`EventPicker`, `DimensionPicker`, and `DateRangeControl`; that `apps/web/src/shell/tabs/`
exports `openTab`; that the five route files exist as placeholders; and that the fake server
exposes `POST /__fake/reset` and `GET /__fake/requests`. If something is missing, raise it
against the owning plan rather than adding a local copy.

Libraries: `@tanstack/react-form` 1.33.5 (the MasterPlan warns that the registry also
carries an unrelated ancient `4.0.2`; pin `1.33.5`), added to `apps/web/package.json` by
this plan since no earlier plan needs it; `@tanstack/react-table` 9.3.1 (already a
dependency of `packages/ui`; add it to `apps/web` if plan 6 did not); `zod` 4.6.7;
`@tanstack/react-query` 5.105.x through the query helpers; `@kansoku-ui/ui/components/*`
only for primitives, adding any missing one with `bunx shadcn@4.23.0 add <name>` inside
`packages/ui`.

Interfaces this plan provides: the sheet kinds `cohort` and `definition`; the app form hook
in `apps/web/src/lib/form.ts` and the bound field components in
`apps/web/src/components/form-fields.tsx`, which later forms (connection settings, if plan 4
or plan 10 grow one) reuse; `definitionFromQuery` in
`apps/web/src/features/definitions/from-query.ts`; and plan 2's
`filterGroupToGrammar` and `parseFilterGrammar` in `packages/api/src/query/filters.ts`,
which the fake server may also use to parse saved filter strings.
