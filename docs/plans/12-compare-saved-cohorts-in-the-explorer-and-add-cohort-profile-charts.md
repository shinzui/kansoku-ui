---
id: 12
slug: compare-saved-cohorts-in-the-explorer-and-add-cohort-profile-charts
title: "Compare saved cohorts in the explorer and add cohort profile charts"
kind: exec-plan
created_at: 2026-11-05T03:19:50Z
intention: intention_01m6n0hr0rex1bbp51e8jh1wcx
master_plan: "docs/masterplans/2-expand-the-chart-library-with-cohort-analyses-and-richer-chart-forms.md"
provenance:
  created_by:
    model: "claude-fable-5-1"
    harness: "claude-code"
    at: 2026-11-05T03:19:50Z
  revisions:
    - model: "claude-opus-5-5"
      harness: "claude-code"
      at: 2026-11-05T05:44:05Z
      mode: "implement"
      note: "Implemented EP-12"
---

# Compare saved cohorts in the explorer and add cohort profile charts

This ExecPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.
Record friction met while implementing in the friction-log bundle as it occurs (see FRICTION.md).


## Purpose / Big Picture

A **cohort** in kansoku is a saved group of users: "did `payment_completed` at least twice
in the last 30 days", or an uploaded list of user IDs. This UI can create and edit cohorts,
but it barely charts them. In the metric explorer a cohort is a filter the analyst adds by
hand, or a grouping whose two series are called `in` and `out`; comparing two cohorts means
two tabs. A cohort's own page shows one number and a list of IDs.

After this plan an analyst opens a metric tab, opens "Compare" in the right sidebar, chooses
"Cohorts", ticks "Power users" and "Trial users", and sees three lines on one chart — the two
cohorts and everyone — named in the legend, in whichever chart kind they pick, with the table
and the CSV carrying a `cohort` column. Under the chart a line says that membership is
judged as of the range's end. On a cohort's page, below its definition, three charts show
how many of its members were active each day, how its members divide by a dimension the
analyst chooses (country, plan, device), and what share of its members also belong to each
other cohort. Each chart opens in the explorer with one click.

To see it working: `bun run dev`, create two cohorts under Cohorts, then use Explore →
Compare → Cohorts; and open a cohort's page. `bun run test:e2e --project saved` passes the
two new specs.


## Progress

- [x] M1 — The fake tells a coherent cohort story: a cohort filter yields a subset (never
  more than the unfiltered answer), `eq` and `neq` add up to the whole, grouping by a cohort
  splits by the same fraction, and a metric query naming an unknown cohort answers
  `cohort_not_found`. Accepted when the new cases in
  `packages/testing/src/fake/server.test.ts` pass and no existing suite regresses.
- [x] M2 — Cohort comparison in the explorer: the "Cohorts" composition is registered, its
  control selects up to six cohorts and optionally everyone, the chart draws one named
  series per part, the membership caption is shown, and a deleted cohort is reported by
  name. Accepted when `apps/web/e2e/saved/cohort-compare.spec.ts` passes and its screenshot
  has been read.
- [x] M3 — Cohort profile charts: `/cohorts/$id` shows active members over time,
  composition by a chosen dimension, and overlap with other cohorts, all driven by the
  page's range. Accepted when `apps/web/e2e/saved/cohort-profile.spec.ts` passes and its
  screenshot has been read.


## Surprises & Discoveries

- 2026-11-05: the release gate found a long cohort name taking a narrow overlap card's width from its
  bar, which the fake's short names hid. `bar` now shortens axis labels, keeping the whole name in
  the tooltip, and leaves room for data labels. Both recipes this plan rests on held against kansoku
  aaf84df: a one-day rolling window gave one point per group, and a cohort filter with a cohort
  grouping gave `in` and `out`.
- 2026-11-05: the fake's cohort ids were random, and a cohort's answers derive from its id, so a
  screenshot of a comparison changed with every run. `Store` now counts ids up from a reset, which
  also replaces the `newId` option EP-11 added for fixtures; only the clock is pinned there now.
- 2026-11-05: a known cohort drew as "Unknown cohort" until the list of names loaded, and then kept
  that name for the whole query debounce, so a click in that window opened a sheet saying the point
  was not in the answer. A name now applies at once (`useMetricResults` debounces only queries), and
  `useLabels` returns null while loading, so the chart waits rather than draw a wrong name.


## Decision Log

- Decision: A cohort's series is the same query with one more filter (`cohort eq <id>`),
  one request per cohort, not a grouping by `cohort:<id>`.
  Rationale: Kansoku allows two grouping dimensions, and a grouping yields `in` and `out`
  for one cohort; comparing three cohorts by grouping is impossible in one request and
  would spend both dimensions. A filter per cohort leaves the analyst's own grouping free
  and composes with the foundation's fan-out (at most eight requests).
  Date: 2026-11-04

- Decision: Composition and overlap count members "active in the last 30 days" through
  `/metrics/users` with `window=rolling30` over a one-day range, not through
  `/cohorts/{id}/size`.
  Rationale: Kansoku's guide defines rolling30 on day d as the exact distinct subjects
  active in the 30 days ending on d, so a one-day range returns one exact count per group
  value, and it accepts `groupBy` and cohort filters. The size endpoint takes no grouping,
  so it cannot split by a dimension or by another cohort.
  Date: 2026-11-04

- Decision: Every cohort chart says that membership is judged as of the range's end.
  Rationale: Kansoku computes a cohort's members once per request, over `[to − withinDays,
  to)` (`mori://shinzui/kansoku/okf/adrs/concepts/ADR-19`). A time series for a cohort is
  therefore the activity, in each bucket, of the people who are members at the end; reading
  it as "the cohort's size over time" would be wrong, and the chart must not invite that.
  Date: 2026-11-04

- Decision: The overlap chart compares against at most seven other cohorts, the first seven
  by name.
  Rationale: Each comparison is one request and the foundation caps a fan-out at eight.
  Pairwise overlap among all cohorts would be quadratic in requests.
  Date: 2026-11-04


## Outcomes & Retrospective

Complete on 2026-11-05. An analyst compares up to six saved cohorts and everyone on any explorer
metric, in every series kind, with `cohort` in the table and CSV and a caption anchoring membership
at the range's end. A cohort's page shows active members, composition by a chosen dimension, and
overlap with up to seven other cohorts, all driven by one range control. The fake now tells a
coherent story, so a cohort is never larger than everyone and `in` plus `out` is the total.

Every fixture stayed byte-identical through M1 and M2. Reading the screenshots confirmed the cohort
lines sit below Everyone with a legible legend; the real work was in the hook, where a loading name
and the query debounce together drew known cohorts as unknown. Two claims still rest on kansoku's
guide rather than on a real answer, and the MasterPlan's release gate checks both: a one-day
`window=rolling30` query returning one point per group, and a cohort filter with a cohort grouping
returning `in` and `out`.

The anchor rule and both recipes are in [ADR-8](../adr/0008-a-chart-may-combine-several-aggregate-answers.md).


## Context and Orientation

**The repository.** A bun workspace: `apps/web` (a TanStack Start application whose server is
the only caller of the kansoku analytics service), `packages/api` (`@kansoku-ui/api`: wire
types, the `MetricQuery` model), `packages/charts` (`@kansoku-ui/charts`: every chart),
`packages/ui` (components), and `packages/testing` (`@kansoku-ui/testing`: a fake kansoku
server and fixtures). Run commands from the repository root inside the Nix dev shell:
`bun run check`, `bun run test` (vitest; never a bare `bun test`), `bun run test:e2e`
(Playwright; it starts the fake on port 8090 and the app on port 3000), `bun run dev`.
Kansoku itself is the project `mori://shinzui/kansoku`, checked out beside this repository
at `../kansoku`; its guide and scripts are cited below by project-relative path, because
Mori has no artifact-level URI for them yet.

**How kansoku treats a cohort in a metric query.** Every metric route takes repeatable
filters and up to two grouping dimensions. A cohort can be a filter term,
`{dimension: "cohort", op: "eq" | "neq", value: "<uuid>"}`, or a grouping dimension,
`cohort:<uuid>`, in which case each point's `group` has the key `cohort:<uuid>` with the
value `in` or `out`. Membership is evaluated once per request over each condition's
`[to − withinDays, to)` window, where `to` is the query's exclusive end date; the query's
`from` does not shorten that lookback. A static cohort (an uploaded list) has the same
members whatever the range. A query naming a cohort that does not exist fails with the
problem code `cohort_not_found`. These rules are in that project's
`docs/guides/query-metrics.md` (the section on cohorts) and `mori://shinzui/kansoku/okf/adrs/concepts/ADR-19`. The route
`/metrics/users` counts exact distinct active subjects; with `window=rolling30` and day
grain, day d counts the subjects active in the 30 days ending on d; it requires `to` no
later than today in UTC.

**What exists in this repository.** `apps/web/src/lib/queries.ts` has `cohortsQuery(connectionId,
page)` (Relay pages: `first` and `after`, default 20, at most 100), `cohortQuery`,
`cohortSizeQuery`, `cohortMembersQuery`, and `metricQuery(connectionId, query)`.
`apps/web/src/features/cohorts/cohort-detail.tsx` renders `/cohorts/$id` (route file
`apps/web/src/routes/_shell/cohorts/$id.tsx`): a header with "Use in explorer" (which opens a
metric tab filtered by the cohort, the code to copy for building such a filter), the
definition summary, and `MembersPreview` (`members-preview.tsx`), which owns a date-range
state (`defaultCohortRange()` in `range.ts`: the last thirty days) and shows the size and a
page of member IDs. The metric explorer lives in `apps/web/src/features/explore/`:
`metric-tab.tsx` (the tab), `query-panel.tsx` (the right-sidebar builder), `result-panel.tsx`
(the chart area), `search.ts` (tab state), `dimension-picker.tsx`, `routes.ts` (what each
route accepts; every covered route accepts the `cohort` namespace). The overview page's
"open in explorer" helper is `apps/web/src/features/overview/open-in-explorer.ts`.

**What the foundation plan provides.** This plan requires
`docs/plans/11-add-a-chart-kind-registry-composed-chart-inputs-and-a-chart-options-panel.md`
to be complete. From it: a chart fed by several answers receives one `MetricResult` whose
points carry a reserved group key. `composeResults(parts, COHORT_PART_KEY)` from
`@kansoku-ui/charts` takes parts `{id, label, result}` and tags each part's points with
`"@cohort": label`; the table and CSV print that column as `cohort`; "add as filter" ignores
it. In `apps/web/src/features/explore/composition.ts`, a metric tab's state has a slot
`compose?: {by: "cohorts", ids: string[], everyone?: boolean} | {by: "metrics", …}`;
`registerComposition("cohorts", {label, resolve, Control, useLabels})` plugs in this plan's
logic: `resolve({compose, query, labels})` returns the part queries (`{id, label, query,
valueKind, reduction}`), `Control({state, query, onChange})` is rendered in the query
panel's "Compare" section, and `useLabels(compose)` is a hook returning names by id.
`useMetricResults(parts)` in `use-metric-results.ts` validates and runs each part as its own
cached query (at most `MAX_PARTS = 8`) and returns `composed` once all have answered.
`reduceResult(result, reduction)` collapses a bucketed answer to one value per group, and
`reductionOf(query)` from `@kansoku-ui/api` says which reduction is honest for a query.
Until this plan registers `"cohorts"`, a URL carrying that `compose` value draws the plain
answer.

**The fake.** `packages/testing/src/fake/query.ts` parses a request into a `ParsedQuery`
whose `seed` is a hash of the route and all parameters; every value is a pure function of
that seed (`packages/testing/src/fake/seed.ts`: `fnv1a64`, `rng`, `between`). Bucketed
routes are in `metrics/series.ts`, built on `seriesPoints`, `groupsOf`, `sharesOf`, and
`vocabularyOf` in `metrics/shared.ts`; a `cohort:` dimension already has the values `in` and
`out`, with random shares. A cohort filter today only changes the seed, so a filtered
answer is unrelated to the unfiltered one and can be larger. Cohorts live in memory in
`store.ts`; metric routes do not check that a named cohort exists. Playwright specs seed
cohorts through the fake's public API with `createCohort` in `apps/web/e2e/saved/fixtures.ts`.

**Decisions that bind this plan.**
[ADR-1](../adr/0001-the-start-server-is-the-only-kansoku-caller.md): each part is a server
function call. [ADR-2](../adr/0002-the-shell-owns-layout-sheets-and-the-tab-workspace.md):
the comparison is tab state mirrored to the URL.
[ADR-3](../adr/0003-metricchart-is-the-single-chart-boundary.md): screens pass a result, a
kind, and options to `MetricChart` and never author a chart definition.
[ADR-5](../adr/0005-a-fake-kansoku-is-the-default-backend-and-a-real-one-gates-releases.md):
the fake is the test backend and must not drift from the documented contract; visual work
is accepted by looking at it.


## Plan of Work

### Milestone 1 — the fake tells a coherent cohort story

A comparison chart whose "Power users" line sits above "Everyone" passes every assertion and
teaches a reviewer nothing. Make the fake's cohort answers consistent first.

In `packages/testing/src/fake/query.ts`, recognise cohort references: a filter group whose
terms all have `dimension === "cohort"`, and `groupBy` entries that start with `cohort:`.
Compute the seed from the request **without** its cohort filter terms, so the filtered
answer starts from the unfiltered one, and add `cohortScale: number` to `ParsedQuery`: the
product, over cohort filter terms, of `fractionOf(id)` for `eq` and `1 − fractionOf(id)` for
`neq`, where `fractionOf(id)` is a stable number in `[0.15, 0.6)` derived from the id alone
(`0.15 + 0.45 * rng(fnv1a64(id), "cohort-fraction")`). Export `fractionOf`. In
`metrics/series.ts` multiply the base level by `query.cohortScale` (the `level` helper is
the one place), and do the same for the base counts in `metrics/funnel.ts`,
`metrics/retention.ts`, `metrics/paths.ts`, `metrics/experiments.ts`, and
`metrics/custom.ts`; leave ratios, durations, and shares alone. In `metrics/shared.ts`, when
a grouped dimension is `cohort:<id>`, give its `in` and `out` groups the shares
`fractionOf(id)` and its complement instead of random ones (with two grouped dimensions,
multiply by the other dimension's share). Before answering any metric route, check every
referenced cohort id against the store and answer `cohort_not_found` as the `/cohorts/{id}`
route does; confirm the status and wording against the errors table in
the same kansoku guide (`../kansoku/docs/guides/query-metrics.md` in the checkout). Add cases to `server.test.ts`: at every bucket a
filtered `events` answer is at most the unfiltered one; `eq` plus `neq` equals the
unfiltered value within rounding; grouping `users` by a cohort gives `in / (in + out)`
within 0.02 of `fractionOf(id)`; a filtered funnel's first step is at most the unfiltered
one; an unknown id answers `cohort_not_found`. Regenerate fixtures and confirm none changed
(no fixture names a cohort).

### Milestone 2 — cohort comparison in the explorer

Create `apps/web/src/features/cohorts/cohort-queries.ts` with the pure helpers both
milestones use: `cohortFilter(id)` (the filter group `{terms: [{dimension: "cohort", op:
"eq", value: id}]}`), `withCohort(query, id)` (the query with that group appended),
`activeMembersQuery(id, range)`, `compositionQuery(id, dimension, to)`,
`overlapQuery(id, otherId, to)`, and `overlapShare(result, otherId)` (described in M3). Unit
tests go in the existing `cohorts.test.ts`.

Create `apps/web/src/features/cohorts/compare.tsx` and register the composition in a
`register.ts` there, imported from `apps/web/src/features/index.ts`. `useLabels` reads
`cohortsQuery(active.id, {first: 100})` and returns each cohort's name by id. `resolve`
returns, in order, the part `{id: "everyone", label: "Everyone", query}` when
`compose.everyone` is not false, then one part per id with `withCohort(query, id)` and the
label from `labels`, falling back to "Unknown cohort"; each part's `valueKind` and
`reduction` are the base query's. `Control` lists the account's cohorts as a searchable
multi-select limited to six (use the combobox or checkbox list already in
`@kansoku-ui/ui/components/`), a switch "Include everyone" (on by default), and the caption
"Members as of the end of the range." Choosing the first cohort sets `compose`; clearing the
last removes it. When the query groups by two dimensions, the control is disabled with the
explanation "Remove one grouping to compare cohorts", because every cohort multiplies the
series.

In `result-panel.tsx`, when the composed result carries `@cohort`, pass `topN: null` unless
the query is grouped, and render under the chart `<p data-testid="cohort-anchor">Cohort
membership as of {formatted to}; each bucket shows those members' activity.</p>`. A part
that fails (a deleted cohort answers `cohort_not_found`) is reported with its label by the
foundation's panel; make the control mark an id it cannot name as "Unknown cohort" with a
remove button. In the point sheet (`point-sheet.tsx`), when the point has `@cohort`, add
"Filter to this cohort", which appends that cohort's filter and clears `compose`. On the
cohort page, next to "Use in explorer", add "Compare in explorer", which opens a metric tab
with `compose: {by: "cohorts", ids: [id], everyone: true}`.

Write `apps/web/e2e/saved/cohort-compare.spec.ts` against the fake: seed two cohorts; open a
metric tab at a fixed range (`from=2026-07-01&to=2026-07-31`, so values do not move with
the calendar); choose both cohorts; expect three legend entries by name, the anchor caption,
`compose` in the URL, and after a reload the same chart; switch to Table and expect a
`cohort` column; delete one cohort through the fake's API, reload, and expect the problem
with that part's label; take one `toHaveScreenshot` of the result panel and read it.

### Milestone 3 — cohort profile charts

Lift the range state from `MembersPreview` into `CohortDetail` so one range control drives
the members list and the charts, and clamp `to` to today for the charts, since
`/metrics/users` observes closed days only. Create
`apps/web/src/features/cohorts/cohort-profile.tsx` exporting `CohortProfile({id, range})`,
rendered between the definition summary and the members list, with three cards. Each card
has a title, an "open in explorer" button (as `apps/web/src/features/overview/overview-page.tsx`
does), a `MetricChart`, and the caption "Members as of {to}."

*Active members.* `activeMembersQuery(id, range)` is `{route: "users", window: "calendar",
timeGrain: "day", from, to, filters: [cohortFilter(id)]}`; draw it as `line` at height 220,
with the headline "{n} daily average" from `reduceResult(result, "average")`.

*Composition.* A dimension picker (the explorer's `DimensionPicker` with
`allowedNamespaces` limited to builtin, `user`, and `org`; default `country_code`) and
`compositionQuery(id, dimension, to)`: `{route: "users", window: "rolling30", timeGrain:
"day", from: to − 1 day, to, groupBy: [dimension], filters: [cohortFilter(id)]}`. The answer
has one bucket; `reduceResult(result, "last")` makes it one value per group, drawn as `bar`
with data labels. Title: "Members active in the last 30 days, by {dimension}".

*Overlap.* Take the first page of `cohortsQuery`, drop this cohort, sort by name, keep seven.
For each, `overlapQuery(id, otherId, to)` is the composition query grouped by
`cohort:<otherId>` instead of a dimension. Run them with `useMetricResults`.
`overlapShare(result, otherId)` returns `in / (in + out)` from the two points, or `null`
when both are zero. Build one result `{metric: "cohort_overlap", points: [{bucket: null,
group: {"@cohort": otherName}, value: share}]}` and draw it as `bar` with `valueKind:
"ratio"` and data labels, titled "Share of these members also in…". Leave out a cohort whose
query failed and say so in one line; if more than seven other cohorts exist, say "Showing
the first 7 cohorts by name."

Write `apps/web/e2e/saved/cohort-profile.spec.ts`: seed three cohorts; open the first one's
page; expect the three cards, a line chart, bars after choosing a dimension, and two overlap
bars named after the other cohorts with percentages between 10% and 65% (the fake's
fraction range is 15% to 60%, and rounding moves a share slightly); change the range and expect the charts to reload; press "open in explorer"
on the composition card and land in a metric tab filtered by the cohort; take a screenshot
of the profile at a fixed browser clock (`page.clock.install`) and read it.

At completion, if the anchor rule and the two recipes have held, record them in `docs/adr/`
(a new record, or the "several aggregate answers" record written by the foundation plan).


## Concrete Steps

From the repository root, inside the dev shell:

```bash
bun run check
bun run test
bun run test:e2e --project saved
```

All pass before any change. After M1:

```bash
bun run --filter @kansoku-ui/testing test
bun run --filter @kansoku-ui/testing fixtures
git status --short packages/testing/fixtures
```

The last command prints nothing. Then run every Playwright project once, because the new
`cohort_not_found` check can expose a spec that named a cohort it never created:

```bash
bun run test:e2e
```

To look at the work, start the fake and the app and seed cohorts in the UI:

```bash
bun run fake
```

```bash
KANSOKU_BASE_URL=http://127.0.0.1:8090 KANSOKU_SERVICE_TOKEN=ksk_s_dev bun run dev
```

Create two behavioural cohorts at `http://localhost:3000/cohorts`, then open Explore, choose
Compare → Cohorts, and tick both. Expect three lines, the cohorts below "Everyone".

Commit at each milestone with Conventional Commits and both trailers:

```text
feat(cohorts): compare saved cohorts on a metric

MasterPlan: docs/masterplans/2-expand-the-chart-library-with-cohort-analyses-and-richer-chart-forms.md
ExecPlan: docs/plans/12-compare-saved-cohorts-in-the-explorer-and-add-cohort-profile-charts.md
```


## Validation and Acceptance

M1: the new `server.test.ts` cases pass; fixtures are unchanged; `bun run test:e2e` passes
in full.

M2: `apps/web/e2e/saved/cohort-compare.spec.ts` passes. By hand, with two cohorts selected
on Page views by day: the legend names "Everyone" and both cohorts; both cohort lines are
below "Everyone" at every day; the URL contains `compose`; switching to Stacked column,
Heatmap, and Table all work; "Compare with previous period" is disabled; the caption names
the range's end date. With a grouping by `source` added, series are named "Power users ·
web" and so on. The screenshot shows distinguishable lines and a legible legend in both
themes.

M3: `apps/web/e2e/saved/cohort-profile.spec.ts` passes. By hand: the active-members line
responds to the range; the composition bars change with the dimension; overlap bars show
percentages and names; a static cohort's page shows the same three cards.

The fake cannot prove two things, which the MasterPlan's release gate checks against a real
kansoku: that a one-day `window=rolling30` users query returns one point per group, and
that `filter=cohort:eq:<a>` with `groupBy=cohort:<b>` returns `in` and `out`. Both are
documented in kansoku's guide and exercised by `scripts/cohorts_acceptance.py` in
`mori://shinzui/kansoku`,
so this plan proceeds on them.


## Idempotence and Recovery

Every change is additive and can be rerun. The fake keeps cohorts in memory;
`POST /__fake/reset` (the specs' `freshFake`) clears them between tests. If the
`cohort_not_found` check breaks an existing spec, fix the spec to create the cohort it
names; do not weaken the check. If a milestone must be backed out, removing the
`registerComposition("cohorts", …)` line returns the explorer to plain answers while leaving
URLs valid.


## Interfaces and Dependencies

Prerequisite: `docs/plans/11-add-a-chart-kind-registry-composed-chart-inputs-and-a-chart-options-panel.md`
complete (composed inputs, `useMetricResults`, `reduceResult`, the `compose` slot).

This plan defines, in `apps/web/src/features/cohorts/cohort-queries.ts`:

```typescript
export function cohortFilter(id: string): FilterGroup
export function withCohort(query: MetricQuery, id: string): MetricQuery
export function activeMembersQuery(id: string, range: { from: string; to: string }): MetricQuery
export function compositionQuery(id: string, dimension: Dimension, to: string): MetricQuery
export function overlapQuery(id: string, otherId: string, to: string): MetricQuery
export function overlapShare(result: MetricResult, otherId: string): number | null
```

and, in `packages/testing/src/fake/query.ts`, `fractionOf(id: string): number` and
`ParsedQuery.cohortScale`. No other plan depends on these. This plan adds no chart kind and
uses only `line`, `bar`, and whatever kinds the explorer already offers.
