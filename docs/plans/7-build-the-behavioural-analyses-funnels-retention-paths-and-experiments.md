---
id: 7
slug: build-the-behavioural-analyses-funnels-retention-paths-and-experiments
title: "Build the behavioural analyses: funnels, retention, paths, and experiments"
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
      at: 2026-11-04T17:25:28Z
      mode: "implement"
      note: "EP-7 implemented: funnel, retention, paths, and experiment tab kinds"
---

# Build the behavioural analyses: funnels, retention, paths, and experiments

This ExecPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.
Record friction met while implementing in the friction-log bundle as it occurs (see FRICTION.md).


## Purpose / Big Picture

Kansoku answers four questions that a plain time series cannot: how many users complete a
sequence of steps and how long it takes them (**funnels**), how many users come back after
they first act (**retention**), what users do before or after a given event or page
(**paths**), and how the variants of an experiment compare (**experiments**). The metric
explorer built by `docs/plans/6-build-the-metric-explorer-for-time-series-and-grouped-metrics.md`
handles every kansoku route that returns a bucketed or grouped series, but these four routes
have their own query shapes and their own chart forms, so they get their own builders.

After this plan, an analyst opens the Explore section, presses the new-tab button, and
chooses "Funnel", "Retention", "Paths", or "Experiment". Each opens as a tab in the same
tab workspace the explorer uses. The right sidebar holds that analysis's builder: a step
list for a funnel, offset chips and mode toggles for retention, an anchor event and a
direction for paths, an experiment name and a conversion event for an experiment. The tab's
content shows the answer in the chart form that fits it — step bars with conversion
percentages, a cohort-by-offset matrix, a flow diagram, grouped variant columns — with a
table view one click away. Clicking a point opens the same right sheet the explorer uses.
Copying the address bar reproduces the tab, including every option. Running
`bun run test:e2e --project analyses` from the repository root passes a Playwright suite
that exercises all four kinds against the fake kansoku server, including the two places
where the UI must refuse a query before kansoku would (a strict funnel with an event filter,
and a retention query whose range includes today).


## Progress

- [x] M1 — Funnel tab kind: the `funnel` kind is registered, its builder edits steps,
  exclusions, window, mode, counting, attribution, measure, grouping, filters, and
  aggregation, the result renders as the `funnel` chart kind with a conversion table, strict
  mode with event filters is refused before the request, and `apps/web/e2e/analyses/funnel.spec.ts`
  passes against the fake.
  (2026-11-04: `funnel.spec.ts` passes: steps, exclusions, modes, totals, timing, grouping with attribution, point inspection, and strict-mode refusal before the request.)
- [x] M2 — Retention tab kind: the `retention` kind is registered, its builder edits
  offsets, mode, cohort basis, grouping, filters, and bots, the result renders as the
  `retention-matrix` and `retention-curves` chart kinds, a range that includes today is
  refused before the request and the server's `unclosed_observation_window` problem renders
  verbatim when it arrives anyway, and `apps/web/e2e/analyses/retention.spec.ts` passes.
  (2026-11-04: `retention.spec.ts` passes: matrix, curves, percent and count, offsets, closed-day refusal, and `unclosed_observation_window` rendered verbatim under a browser clock ahead of the server's.)
- [x] M3 — Paths tab kind: the `paths` kind is registered, its builder edits the anchor,
  direction, mode, steps, top, window, allowlist, denylist, and filters, the result renders
  as the `flow` chart kind with step columns, and `apps/web/e2e/analyses/paths.spec.ts`
  passes.
  (2026-11-04: `paths.spec.ts` passes: anchors, direction, entry pages, bounds, and the flow's `(other)` and `(end)` terminal nodes.)
- [x] M4 — Experiment tab kind and the suite: the `experiment` kind is registered with its
  three measures (exposures or diagnostics, conversion, funnel), the result renders as the
  `variants` chart kind, and `bun run test:e2e --project analyses` passes every spec under
  `apps/web/e2e/analyses/` while `bun run check` and `bun run test` stay clean.
  (2026-11-04: `experiment.spec.ts` passes for all four measures; `bun run test:e2e -- --project analyses` shows 28 passed, with `bun run check` and `bun run test` clean.)


## Surprises & Discoveries

- A kind's state is flat, as the MasterPlan says, not the `{query, chartKind}` this plan sketches: `queryOfState` strips the view fields, and the shell's URL mirror keeps working unchanged. The experiment tab's view is `view`, because `measure` is the query's own field.
- Event names in steps, exclusions, anchors, and lists are text inputs with catalog suggestions rather than `EventPicker` rows, because funnels commonly use unregistered events such as `signup_started`, and twenty multi-row lists would not fit the panel. Steps reorder with up and down buttons rather than a drag handle; steps and top are number fields rather than sliders. `EventPicker` remains for choosing several registered events.
- Immature retention cells are blank with a caption ("Blank cells are not yet observable"), not hatched with a tooltip: a tooltip needs a mark, and a mark would break EP-5's rule and test that an absent offset draws nothing.
- `validateBounds` gained the strict-funnel filter rule and the experiment name pattern, instead of each builder checking them, so `/explore` URLs opened directly get them too.
- `experiment_diagnostics` now supports `variants` as well as `table` (EP-5's matrix had table only), and `toFlow` takes a `backward` option so an `end` anchor reads left to right.


## Decision Log

- Decision: The four behavioural analyses are tab kinds registered with the shell's
  `registerTabKind` and rendered inside the same `/explore/$tabId` route as the metric
  explorer, never separate pages.
  Rationale: The MasterPlan fixes the tab workspace as the container for every analysis so
  an analyst can hold a funnel and a retention matrix side by side; separate pages would
  break that and duplicate the right-sidebar and URL-mirroring machinery.
  Date: 2026-11-04

- Decision: Each kind reuses the explorer's `DateRangeControl`, `FilterEditor`,
  `EventPicker`, and `DimensionPicker` unchanged and adds only the controls kansoku's route
  needs; the builders live under `apps/web/src/features/analyses/<kind>/`.
  Rationale: The MasterPlan names EP-6 as the owner of the shared query controls and makes
  this plan hard-dependent on it; a second filter editor would drift from kansoku's grammar.
  Date: 2026-11-04

- Decision: Pre-flight validation in the browser mirrors kansoku's documented refusals
  (strict funnels reject event filters; closed-day routes reject a range that includes
  today; funnel steps are 1..20; retention offsets are at most 32 values in 1..365; path
  steps are 1..10 and top is 1..20) through `validateBounds` from `@kansoku-ui/api`, and the
  server's problem document is still rendered verbatim whenever kansoku disagrees.
  Rationale: `mori://shinzui/kansoku/okf/adrs/concepts/ADR-9` makes bound violations
  permanent 400s; refusing early saves a round trip, but the server remains the authority.
  Date: 2026-11-04


## Outcomes & Retrospective

Complete on 2026-11-04. Funnels, retention, paths, and experiments each have a tab kind and builder over the shared controls, and 28 browser specs pass against the fake. No friction entries were recorded under this plan.


## Context and Orientation

This repository is the kansoku analytics UI, a bun workspace coordinated by
`docs/masterplans/1-build-the-kansoku-analytics-ui.md`. Read that file's Integration Points
first; the names below are taken from it and must not be renamed here. **Kansoku** is the
analytics service in the sibling checkout `../kansoku`; its HTTP metrics API is documented
in `../kansoku/docs/guides/query-metrics.md` and `../kansoku/docs/api/openapi.json`. The
browser never calls kansoku: every request goes through a **server function** (a TanStack
Start function that runs on the Node server and is called from the browser like a local
async function) in `apps/web/src/server/kansoku.ts`, which holds the service token.

The pieces this plan builds on, all present in the working tree once its hard dependency
(`docs/plans/6-build-the-metric-explorer-for-time-series-and-grouped-metrics.md`, which in
turn requires plans 2, 3, 4, and 5) is complete:

`packages/api` (`@kansoku-ui/api`) owns the **metric query model** under
`packages/api/src/query/`: `MetricQuery` is a discriminated union on `route` whose variants
for this plan are `funnel`, `retention`, `paths`, `experiments`, `experiments/conversion`,
and `experiments/funnel`, each carrying the common `{from, to, timeGrain?, groupBy?,
filters}` part plus the route options listed below; `toWireParams(query)` turns a query into
the URL search parameters kansoku expects; `metricQuerySearchSchema` is the zod schema that
validates a query in the browser address bar; `validateBounds(query)` returns the
human-readable pre-flight errors; `presets.ts` defines the date presets. `packages/api/src/limits.ts`
holds the public bounds as named constants. `MetricResult` is `{metric: string, points:
{bucket: string | null, group: Record<string, string | null>, value: number}[]}`.

`apps/web/src/server/kansoku.ts` exports `runMetric({connectionId, query})`, and
`apps/web/src/lib/queries.ts` exports `metricQuery(connectionId, query)` as TanStack Query
`queryOptions` whose key starts with `["kansoku", connectionId]`. The active connection id
comes from the connection context in `apps/web/src/routes/__root.tsx`.

`apps/web/src/shell/tabs/` (built by plan 4) owns the **tab workspace**: a tab is a
persisted client-side record `{id, kind, title, state}`; `registerTabKind(kind, {label,
icon, searchSchema, component, createDefault})` adds a kind; the `/explore/$tabId` route
renders the active tab's component and mirrors its state into the search parameters, so the
`searchSchema` you register is what makes a copied address reproduce the tab. The right
sidebar is `apps/web/src/shell/right-sidebar.tsx`: render a panel into it with
`<RightSidebarContent>`. The right sheet is `apps/web/src/shell/right-sheet.tsx`:
`useRightSheet().open({kind: "point", ref})` opens the point inspector that plan 6
registered.

`apps/web/src/features/explore/` (plan 6) owns the shared controls this plan reuses:
`DateRangeControl` (presets, a calendar, and a grain selector that greys out grains the route
rejects), `FilterEditor` (AND groups of OR terms in kansoku's filter grammar), `EventPicker`
(a searchable list of registered event names from the schema catalog), and
`DimensionPicker` (builtin, `prop:`, `user:`, `org:`, and `cohort:` dimensions). Plan 6
also registered the `point` sheet kind and the `metric` tab kind; its files are the model
for the structure of each kind directory here.

`packages/charts` (`@kansoku-ui/charts`, plan 5) exports `MetricChart` with props
`{result, kind, options, grain?, onBrush?, onPointSelect?, height?}` and the chart kinds this
plan uses: `funnel`, `retention-matrix`, `retention-curves`, `flow`, `variants`, and
`table`; `supportedKinds(result, query)` returns the kinds a result can render; the
transforms `toFunnelSteps`, `toRetentionMatrix`, `toFlow`, and `toVariantSeries` live under
`packages/charts/src/transform/`.

`packages/testing` (plan 3) provides the **fake kansoku server** (`bun run fake`, port
8090), which answers every route with deterministic synthetic data and emits kansoku's
documented problem codes; Playwright starts it automatically.

**ADR context.** This repository's `docs/adr/` is bootstrapped by plan 1, and plan 2 writes
its first record (the server-side credential boundary); read whatever exists there before
starting. The cross-repository decisions that bind this plan are:
`mori://shinzui/kansoku/okf/adrs/concepts/ADR-9` (bounded complete aggregate responses:
at most 366 days, 10,000 points, 20 funnel steps, 32 retention offsets; complete-or-error,
never partial), `mori://shinzui/kansoku/okf/adrs/concepts/ADR-11` (group keys keep their
dimension namespaces and nullable values; immature retention offsets are omitted, not
reported as zero), `mori://shinzui/kansoku/okf/adrs/concepts/ADR-15` (deterministic
selected funnel chains and exclusive exposure diagnostics), and
`mori://shinzui/kansoku/okf/adrs/concepts/ADR-8` (every failure is an RFC 9457 problem
document with `code` and `retryable`, which the UI renders verbatim).

### The four routes, as kansoku defines them

The following paragraphs condense `../kansoku/docs/guides/query-metrics.md`; when in doubt,
that file and the OpenAPI document are the authority.

**Funnel** (`GET /metrics/funnel`). `steps` is a required comma-separated list of 1..20
event names; repeated names are allowed and mean separate steps. `window` is seconds from
the first step to the last counted step, 1..7,776,000 (90 days), defaulting to the range
length capped at 90 days. `mode` is `sequential` (default: steps in order, intervening
events ignored), `strict` (steps must be adjacent; strict rejects event filters with a 400
because removing rows could hide interruptions, while current-user filters are allowed), or
`any_order` (one window opens at the first event matching any step; reach is the number of
distinct steps matched). `counting` is `uniques` (default: users) or `totals`
(non-overlapping attempts; totals also emits one unbucketed point with
`group.measure=entries` and null step and index, counting all attempts). `attribution`, used
with `groupBy=prop:<name>`, is `first_touch`, `last_touch`, or `step:<n>` (1-based within
`steps`); missing values group under `other`. `measure` is `count` (default) or
`time_to_convert`, which emits rows for reached steps 2 onward with
`group.measure=p50_seconds` and `p90_seconds`. `exclude` is repeatable, up to 20 distinct
event names that may not overlap the steps; an excluded event between matched steps stops
further reach. `groupBy` takes one or two dimensions, `filter` repeats, and `aggregate` is
`users` (default) or `organizations`. Count points have `bucket: null` and `group` carrying
`step` (the event name), `index` (one-based, as a string), `measure` (`count`), and any
grouping dimensions; `value` is cumulative reach.

**Retention** (`GET /metrics/retention`). `days` is a comma-separated list of at most 32
distinct offsets in 1..365, normalized to ascending unique order, defaulting to `1,7,14,30`;
offset 0 is always present and is the cohort size, so never send zero. `mode` is `on`
(default: active on exactly cohort day plus N) or `on_or_after` (any activity from
cohort day plus N through the largest requested offset). `cohort` is `window` (default:
first matching activity inside the range) or `lifetime` (first matching activity over
retained account history; subjects whose first retained activity predates `from` are
excluded). Day grain only; `timeGrain` other than `day` is rejected. The route observes
complete UTC days: `to` must be no later than today's UTC date, otherwise kansoku returns a
permanent 400 `unclosed_observation_window`. An immature offset (one whose day has not yet
closed by `to`) is omitted, not reported as zero. `groupBy`, repeatable `filter`,
`includeBots`, `aggregate`, and `attribution` (`event` or `user_organization`) are accepted.
Points have `bucket: null` and `group` carrying `cohort` (the cohort day as `YYYY-MM-DD`),
`offset` (as a string), and any grouping dimensions; `value` is an exact subject count.

**Paths** (`GET /metrics/paths`). Exactly one of `start` or `end` anchors an event-mode
path (`by=event`, the default); `start` selects each user's first matching occurrence and
walks forward, `end` selects the last occurrence and walks backward, and the two are
mutually exclusive. `by=route` considers only non-bot `page_view` rows and anchors on a
path beginning with `/`; omitting both anchors in route mode gives entry mode (each user's
first page view begins the sequence). `steps` is the number of transitions, 1..10, default
5. `top` keeps the K most common transitions per step, 1..20, default 10, folding the rest
into one `(other)` point. `window` is an inclusive elapsed-time bound in seconds from the
anchor, 1..7,776,000, defaulting to the range capped at 90 days. `events` is an optional
comma-separated allowlist and `exclude` a comma-separated denylist, each of up to 100
names; exclusions win. Repeated `filter` applies before anchoring. `groupBy`, `timeGrain`,
and `includeBots` are not supported here. Points have `bucket: null` and `group`
`{step, from, to}`; `value` is unique users for that transition. A final transition to
`(end)` means no further observed event within the range and window, and `(other)` as both
`from` and `to` is the folded remainder; neither can collide with real event names or
`/`-prefixed routes. Invalid controls return 400 `invalid_path_options`.

**Experiments**. `GET /metrics/experiments` with `measure=exposures` (default) counts
approximate raw identities exposed per experiment and variant (points carry `experiment`
and `variant` in `group`; `timeGrain` may be `day`, `week`, or `month`, never `hour`);
`measure=diagnostics` returns `metric=experiment_diagnostics` with exact resolved users and
`group.measure` values `exposed_users`, `multiple_exposure`, and per-variant
`assigned_users` and `variant_share`. The optional `experiment` filters one experiment, and
`groupBy` and `filter` accept only user traits. `GET /metrics/experiments/conversion`
requires `experiment` and `event` and returns `exposed`, `converted`, and `rate` as separate
points per variant (`group.variant`, `group.measure`); a conversion counts only at or after
the user's first exposure, and kansoku does not compute statistical significance.
`GET /metrics/experiments/funnel` requires `experiment` and `steps` and accepts the funnel
options above (`window`, `mode`, `counting`, `attribution`, `measure`, `exclude`,
`groupBy`, `filter`); it applies the mode and window only to events at or after each
user's first exposure, and its points carry `variant` beside the funnel keys.

A **tab kind** is an entry in the shell's registry describing how one sort of analysis
renders inside a tab. A **builder** is the form in the right sidebar that edits a tab's
query. **Pre-flight** means validation the browser performs before issuing a request.


## Plan of Work

### Milestone 1 — the funnel kind

Create `apps/web/src/features/analyses/funnel/` with `funnel-tab.tsx` (the tab component),
`funnel-builder.tsx` (the right-sidebar panel), `funnel-state.ts` (the kind's state type,
its zod `searchSchema`, and `createDefault`), and `register.ts`, which calls
`registerTabKind("funnel", {label: "Funnel", icon: <the lucide Filter icon>, searchSchema,
component: FunnelTab, createDefault})` and is imported from
`apps/web/src/features/analyses/register.ts`, which `apps/web/src/features/index.ts`
(plan 6 created it for the `metric` kind) imports once.

The state is `{query: Extract<MetricQuery, {route: "funnel"}>, chartKind: "funnel" |
"table", showTiming: boolean}`; `searchSchema` is `metricQuerySearchSchema` narrowed to the
funnel route plus the two view fields, and `createDefault()` returns the last 30 days, two
empty steps, sequential mode, uniques, count, no exclusions, user aggregation.

The builder composes, top to bottom: `DateRangeControl` with the grain selector hidden
(funnels have no grain); a **step list** where each row is an `EventPicker` with a drag
handle, a remove button, and a one-based index, an "Add step" button disabled at 20 steps,
and a hint that the same event may appear twice; an **exclusions** list of `EventPicker`
rows (up to 20, disabled for names already used as steps); a **window** field in seconds
with a companion select of friendly spans (1 hour, 1 day, 7 days, 30 days, 90 days, "range
length") that writes the seconds, clamped to 1..7,776,000; a **mode** toggle group
(sequential, strict, any order) with a one-line description of the selected mode; a
**counting** toggle (uniques, totals); a **measure** toggle (count, time to convert); a
`DimensionPicker` for one or two grouping dimensions, which reveals an **attribution** select
(first touch, last touch, step 1..N where N is the current step count) only when a `prop:`
dimension is chosen; `FilterEditor`; and an **aggregate** toggle (users, organizations).
Every edit updates the tab state through the tab store, which the shell mirrors into the
URL; the request runs when the analyst presses "Run" or when `autoRun` is on, exactly as
plan 6's metric kind does.

Pre-flight: before enabling "Run", call `validateBounds(query)` and additionally refuse
`mode === "strict"` with any filter term whose dimension is an event dimension (anything not
prefixed `user:`) with the message "Strict funnels accept only user-trait filters; kansoku
rejects event filters so that interruptions stay visible", rendered inline under the filter
editor and as a disabled-button tooltip. Also refuse fewer than one non-empty step, more than
20 steps, and an exclusion that duplicates a step.

The tab body renders `MetricChart` with `kind: "funnel"` for a count result: one bar per
step in step order, the bar label showing the step name and the reach, and between
consecutive bars the conversion percentage (reach of step N+1 divided by reach of step N)
and the drop-off; grouped funnels render one bar group per step with a legend from
`toFunnelSteps`. When `counting === "totals"`, the unbucketed `entries` point renders as a
caption "N attempts" above the chart and is excluded from the bars. When `measure ===
"time_to_convert"`, the chart shows the `p50_seconds` and `p90_seconds` rows as a timing
table beneath the bars (steps 2 onward, durations through `formatDuration` from
`apps/web/src/lib/format.ts`), and `showTiming` toggles that table. `kind: "table"` shows
the raw points through plan 5's table kind. Clicking a bar calls
`useRightSheet().open({kind: "point", ref})` with the point reference plan 6 defined.

### Milestone 2 — the retention kind

Create `apps/web/src/features/analyses/retention/` with the same four files. State:
`{query: Extract<MetricQuery, {route: "retention"}>, chartKind: "retention-matrix" |
"retention-curves" | "table", percent: boolean}`. Default: the last 30 closed days (`to` is
today's UTC date, `from` is 30 days earlier), offsets `1,7,14,30`, mode `on`, cohort
`window`, bots excluded, user aggregation.

Builder: `DateRangeControl` locked to day grain and configured with
`closedDay: true`, which makes its presets end at today's UTC date and marks any `to`
later than today invalid; an **offsets** editor showing the chosen offsets as removable
chips with a numeric input to add one (1..365, deduplicated, kept sorted, at most 32 —
the add control disables at 32 and the hint says why) and a "Reset to 1, 7, 14, 30" link;
a **mode** toggle (on the day, on or after) with the explanation that "on or after" counts
any activity from the offset through the largest offset; a **cohort basis** toggle (first
activity in range, first activity in retained history) with the warning that lifetime
cohorts exclude subjects first seen before `from`; `DimensionPicker` (one or two
dimensions); `FilterEditor`; an **include bots** switch; an **aggregate** toggle; and, when
aggregate is organizations, an **attribution** select (event, user organization).

Pre-flight: `validateBounds` already covers the offsets and the closed-day rule (the
message is "Retention observes complete UTC days: end the range no later than today"); the
builder disables "Run" and shows that message when `to` is after today. If kansoku still
answers 400 `unclosed_observation_window` (for example, because the browser's clock is
ahead of the server's), the tab renders the problem verbatim through plan 5's error state:
title, code, and detail, with no retry button because `retryable` is false.

The tab body renders `kind: "retention-matrix"` by default: rows are cohort days (from
`group.cohort`), columns are the offsets in ascending order with offset 0 first, each cell
coloured by `value` divided by that cohort's offset-0 value when `percent` is on (the
default) or by raw value otherwise, with the number printed in the cell; a cell that
kansoku omitted because the offset is immature renders as an empty, hatched cell with the
tooltip "Not yet observable", never as zero. A grouped result renders one matrix per group
value stacked vertically with the group label as a heading. `kind: "retention-curves"`
draws one line per cohort day across offsets, percent or count on the y axis.
Clicking a cell opens the `point` sheet.

### Milestone 3 — the paths kind

Create `apps/web/src/features/analyses/paths/` with the same four files. State: `{query:
Extract<MetricQuery, {route: "paths"}>, chartKind: "flow" | "table"}`. Default: last 30
days, event mode, direction forward with an empty anchor, 5 steps, top 10.

Builder: `DateRangeControl` without a grain; a **mode** toggle (events, pages); a
**direction** toggle (after the anchor, before the anchor) that writes `start` or `end`
respectively and moves the current anchor value between them; the **anchor** control, which
is an `EventPicker` in event mode and a text field validated to begin with `/` and to be at
most 1024 bytes in page mode, with an "Entry pages (no anchor)" switch available only in
page mode that clears both anchors; a **steps** slider 1..10; a **top** slider 1..20 with
the note that the remainder folds into "(other)"; a **window** field (seconds, same
companion select as the funnel builder); an **allowlist** and a **denylist** of
`EventPicker` rows, each capped at 100, shown only in event mode; and `FilterEditor`. The
grain selector, `DimensionPicker`, and the bots switch are absent because the route rejects
`timeGrain`, `groupBy`, and `includeBots`.

Pre-flight: event mode requires an anchor ("Choose a start or end event"); a page-mode
anchor must start with `/`; steps and top must be in range; `validateBounds` supplies the
window and date messages.

The tab body renders `kind: "flow"`: `toFlow` turns the points into nodes keyed by
`<step>:<name>` and links weighted by `value`, laid out left to right with one column per
step (the anchor at step 0; for an `end` anchor the columns are reversed so the anchor sits
on the right and the reader still reads time left to right); `(end)` nodes render in the
muted colour with the label "no further event" in the tooltip, and the folded `(other)`
link renders dashed with the tooltip "other transitions (combined)". Hovering a link shows
`from → to: N users`; clicking a link opens the `point` sheet for that transition. The
table kind lists step, from, to, and users.

### Milestone 4 — the experiment kind and the suite

Create `apps/web/src/features/analyses/experiment/` with the same four files. State:
`{measure: "exposures" | "diagnostics" | "conversion" | "funnel", query: Extract<MetricQuery,
{route: "experiments" | "experiments/conversion" | "experiments/funnel"}>, chartKind:
"variants" | "table"}`; the `measure` field decides which route variant the query holds,
and switching it converts the query, keeping `experiment`, dates, and filters.

Builder: `DateRangeControl`, whose grain selector offers day, week, and month for
exposures and diagnostics and is hidden for conversion and funnel; an **experiment** text
field with suggestions from the current connection's recent exposure answer (run
`/metrics/experiments` without `experiment` over the range once and collect
`group.experiment` values; show them in a combobox from `@kansoku-ui/ui/components/combobox`,
and accept free text matching `[a-z0-9_.:-]{1,128}`); a **measure** toggle group with
the four options and a one-line description each ("approximate exposures per variant",
"exact exposure diagnostics: contamination and first-assignment shares", "exact
post-exposure conversion per variant", "post-exposure funnel per variant"); for
`conversion`, a **conversion event** `EventPicker` (required); for `funnel`, the funnel
builder's step list, exclusions, window, mode, counting, attribution, and measure controls
(export them from `apps/web/src/features/analyses/funnel/funnel-builder.tsx` as a
`FunnelOptions` sub-component for this reuse); a `DimensionPicker` restricted to `user:`
dimensions for exposures, diagnostics, and conversion (the route accepts only user traits)
and unrestricted for the funnel; and `FilterEditor` with the same restriction.

Pre-flight: conversion and funnel require an experiment; conversion requires an event;
exposures and diagnostics refuse hour grain; the funnel rules from Milestone 1 apply.

The tab body renders `kind: "variants"`: for exposures over time, one line per variant
with the bucket on the x axis and the caption "approximate counts (raw identity sketch)";
for diagnostics, grouped columns per bucket showing `assigned_users` per variant with a
secondary table of `exposed_users`, `multiple_exposure`, and each `variant_share`; for
conversion, one column group per variant with `exposed` and `converted` as bars and `rate`
printed above as a percentage, plus the note "no significance test: kansoku does not compute
one"; for the experiment funnel, the funnel chart grouped by variant. The table kind shows
the points.

Finish the Playwright suite under `apps/web/e2e/analyses/` and register an `analyses`
project in `apps/web/playwright.config.ts` (plan 6 created the `explore` project; copy its
shape). The specs are described under Validation and Acceptance.


## Concrete Steps

All commands run from the repository root unless stated otherwise. The fake kansoku server
and the application are started by Playwright for the e2e suite; for manual work start them
yourself in two terminals:

```bash
bun run fake
```

```bash
KANSOKU_BASE_URL=http://127.0.0.1:8090 KANSOKU_SERVICE_TOKEN=ksk_s_fake bun run dev
```

Open `http://localhost:3000/explore`, press the new-tab button, and the kind menu lists
"Metric" (plan 6) and, as each milestone lands, "Funnel", "Retention", "Paths", and
"Experiment".

Add the kind directories and the shared registration:

```bash
mkdir -p apps/web/src/features/analyses/{funnel,retention,paths,experiment}
```

`apps/web/src/features/analyses/register.ts` imports the four `register.ts` files; add
one import of it to `apps/web/src/features/index.ts` beside the explorer's registration.
Each kind's `register.ts` has this shape (the funnel one shown):

```typescript
import { Filter } from "lucide-react"

import { registerTabKind } from "@/shell/tabs/registry"

import { FunnelTab } from "./funnel-tab"
import { createDefault, funnelSearchSchema } from "./funnel-state"

registerTabKind("funnel", {
  label: "Funnel",
  icon: Filter,
  searchSchema: funnelSearchSchema,
  component: FunnelTab,
  createDefault,
})
```

Each kind's state module narrows the shared query schema; the retention one shown:

```typescript
import { metricQuerySearchSchema } from "@kansoku-ui/api/query"
import { z } from "zod"

export const retentionSearchSchema = z.object({
  query: metricQuerySearchSchema.refine((q) => q.route === "retention", {
    message: "retention tab expects a retention query",
  }),
  chartKind: z.enum(["retention-matrix", "retention-curves", "table"]).default("retention-matrix"),
  percent: z.boolean().default(true),
})

export type RetentionTabState = z.infer<typeof retentionSearchSchema>
```

Each tab component follows the pattern plan 6 established for the metric kind: read the
tab state from the store, derive `queryOptions` with `metricQuery(connectionId,
state.query)`, run it with `useQuery` (enabled only after "Run" or under `autoRun`), render
`<RightSidebarContent>` with the builder, and render `MetricChart` or the problem view in
the body. Typecheck, lint, and unit tests after each milestone:

```bash
bun run check
bun run test
```

Expected: `check` prints no diagnostics and exits 0; `test` reports every vitest file
passing, including the new `*-state.test.ts` files that round-trip each kind's default
state through its `searchSchema` and assert the pre-flight refusals.

Run the browser suite for this plan alone, then the whole suite:

```bash
bun run test:e2e --project analyses
bun run test:e2e
```

Expected transcript shape for the first command once Milestone 4 is complete:

```text
Running 12 tests using 4 workers
  12 passed (45.2s)
```


## Validation and Acceptance

Every spec runs against the fake kansoku server, whose answers are deterministic for a given
request, so the assertions below name the shapes rather than exact numbers; where a number is
asserted, derive it once from the fake and write it into the spec with a comment naming the
query. Use `gotoShell` and `openTab` from `apps/web/e2e/shell/fixtures.ts`.

`apps/web/e2e/analyses/funnel.spec.ts`: opening a Funnel tab shows the builder with two
empty steps and a disabled Run button; choosing `user_registered` and `payment_completed`
and pressing Run renders two bars whose labels carry the step names and a conversion
percentage between them; the address bar contains `route=funnel` (or the shell's encoded
equivalent) and `steps`, and reloading the page restores the same steps and bars; switching
mode to strict and adding a filter on `source` disables Run and shows the strict-mode
message, while a `user:plan` filter keeps Run enabled; switching counting to totals shows the
"attempts" caption; switching measure to time to convert shows the timing table with p50 and
p90 rows; clicking a bar opens the right sheet with that step's reach.

`apps/web/e2e/analyses/retention.spec.ts`: opening a Retention tab shows offsets 1, 7, 14,
30 as chips; pressing Run renders a matrix whose header row is `0, 1, 7, 14, 30` and whose
last cohort rows have empty hatched cells for immature offsets; removing offset 14 and adding
60 re-runs with the header `0, 1, 7, 30, 60`; typing a `to` date of tomorrow disables Run
and shows the closed-day message; forcing the request anyway (the fake exposes
`?fake-force-unclosed=1` which the spec appends to the app URL, and the app forwards unknown
`fake-*` search parameters only when `import.meta.env.DEV`) renders a problem block
containing `unclosed_observation_window`; toggling to curves renders one line per cohort;
toggling percent off shows raw counts in the cells.

`apps/web/e2e/analyses/paths.spec.ts`: opening a Paths tab shows a disabled Run button and
the hint to choose an anchor; choosing `user_registered` after the anchor and pressing Run
renders a flow with the anchor in the first column and at most `top` links per step; a
link whose target reads "(end)" has the tooltip "no further event"; switching to pages mode
and typing `pricing` shows the leading-slash validation, and `/pricing` enables Run;
switching direction to before moves the anchor to the right column.

`apps/web/e2e/analyses/experiment.spec.ts`: opening an Experiment tab, choosing experiment
`checkout_copy` from the suggestions and pressing Run renders one line per variant with the
approximate-counts caption; switching to conversion disables Run until `payment_completed`
is chosen as the event, then renders exposed and converted bars with a rate per variant and
the no-significance note; switching to funnel shows the step list and renders the funnel
grouped by variant; switching to diagnostics renders assigned users per variant and the
shares table; choosing hour grain is impossible (the option is absent).

Required acceptance for the plan: the four specs pass with `bun run test:e2e --project
analyses`, `bun run check` and `bun run test` are clean, and a manual session against the
fake reproduces the `../kansoku/docs/guides/query-metrics.md` examples for funnel
(`steps=signup_started,signup_completed`, `window=86400`), retention (`days=1,7,14`,
`mode=on_or_after`, `cohort=lifetime`), paths (`start=signup_completed`, `steps=4`,
`top=5`, `exclude=page_view,page_leave`), and experiments (`experiment=checkout_copy`,
`timeGrain=week`) by reading the request the fake logs and comparing it with the guide's
`curl` lines. Reproducing the same four queries against a real kansoku is part of the
Phase 3 release gate owned by `docs/plans/9-build-the-overview-page-and-event-catalog.md`,
not of this plan's acceptance.


## Idempotence and Recovery

Every step in this plan adds files under `apps/web/src/features/analyses/` and
`apps/web/e2e/analyses/` or adds one import line to `apps/web/src/features/index.ts` and
one project to `apps/web/playwright.config.ts`; re-running a step overwrites the same files
and is safe. Tab state lives in the browser's localStorage under `kansoku-ui.tabs.v1`; if a
half-implemented kind leaves a tab that no longer parses, the shell's registry drops it with
a console warning on load, and clearing site data for `localhost:3000` resets the workspace.
No step touches kansoku data: every route this plan uses is a read. If a Playwright run
leaves the fake server or the dev server running, `bun run test:e2e` reuses or restarts them
through the `webServer` configuration; killing the processes on ports 8090 and 3000 is
always safe.


## Interfaces and Dependencies

Hard prerequisite, declared by the MasterPlan: `docs/plans/6-build-the-metric-explorer-for-time-series-and-grouped-metrics.md`
must be Complete, which transitively requires plans 2 (query model, server functions,
`metricQuery` options), 3 (fake server), 4 (shell, tabs, right sidebar, right sheet), and
5 (chart kinds). Verify before starting that `apps/web/src/features/explore/` exports
`DateRangeControl`, `FilterEditor`, `EventPicker`, and `DimensionPicker`; that
`apps/web/src/shell/tabs/registry.ts` exports `registerTabKind`; that
`@kansoku-ui/charts` exports `MetricChart` with the kinds `funnel`, `retention-matrix`,
`retention-curves`, `flow`, `variants`, and `table`; and that `@kansoku-ui/api/query`
exports `metricQuerySearchSchema`, `validateBounds`, and the route variants named above. If
any of these is missing, stop and raise it against the owning plan rather than adding a
local copy.

Libraries: `@tanstack/react-query` (the pinned 5.105.x) through `metricQuery`; `zod` 4.6.7
for the kind schemas; `lucide-react` for icons; `@kansoku-ui/ui/components/*` only for UI
primitives (`toggle-group`, `slider`, `combobox`, `badge`, `tooltip`, `input-group`,
`field`, `button`, `kbd`; add a missing one with `bunx shadcn@4.23.0 add <name>` inside
`packages/ui`, never import `react-aria-components` directly). This plan adds no new
dependency to any manifest.

Interfaces this plan provides to others: the tab kinds `funnel`, `retention`, `paths`, and
`experiment`, each with a `createDefault()` that other plans may call to open a prefilled
analysis (plan 9's overview uses `createDefault` for its "open as funnel" links), and the
`FunnelOptions` sub-component exported from
`apps/web/src/features/analyses/funnel/funnel-builder.tsx`.
