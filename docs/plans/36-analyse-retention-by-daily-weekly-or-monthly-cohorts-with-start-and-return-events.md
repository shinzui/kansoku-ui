---
id: 36
slug: analyse-retention-by-daily-weekly-or-monthly-cohorts-with-start-and-return-events
title: "Analyse retention by daily, weekly or monthly cohorts with start and return events"
kind: exec-plan
created_at: 2026-11-13T05:05:41Z
intention: "intention_01m79221wyec78jyq4bzzbj5s5"
master_plan: "docs/masterplans/7-build-the-insights-library-of-saved-analyses.md"
provenance:
  created_by:
    model: "claude-opus-5-5"
    harness: "claude-code"
    at: 2026-11-13T05:05:41Z
  revisions:
    - model: "claude-opus-5-5"
      harness: "claude-code"
      at: 2026-11-13T05:48:18Z
      mode: "implement"
      note: "Implemented M1 to M3 against the fake; M4 gated on IR-20"
    - model: "claude-opus-5-5"
      harness: "claude-code"
      at: 2026-11-13T14:39:04Z
      mode: "implement"
      note: "Reconciled with delivered IR-20 (M4); plan complete"
---

# Analyse retention by daily, weekly or monthly cohorts with start and return events

This ExecPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.
Record friction met while implementing in the friction-log bundle as it occurs (see FRICTION.md).


## Purpose / Big Picture

A **cohort analysis** groups people by when they first did something, then shows what share of
each group came back later. The question is "of the people who signed up each week, how many came
back to write a document one, two, three weeks later?". Today the Retention tab answers a narrower
question. Cohorts are always single days, offsets are always days, and one set of filters selects
both the activity that puts someone in a cohort and the activity that counts as coming back. The
result is a matrix, curves or a trend. None of them leads with the numbers an analyst reads first.

After this plan the Retention tab is a cohort analysis, modelled on a screenshot the owner shared
on 2026-11-12 from an open-source analytics product. Its options panel reads top to bottom:

- **First did**: an event (for example `signup_completed`) with its own filters.
- **Came back and did**: an event (for example `document_created`) with its own filters. Either
  event may be left as "Any activity", which is today's behaviour.
- **Measured in**: Days, Weeks or Months, with a "N periods" choice (for example 7 periods gives
  offsets 1 to 7).
- **Filters on both events**: today's filters, including saved-cohort membership ("Cohort").
- An **Advanced** section that keeps today's controls: custom day offsets, mode, cohort basis,
  group by, bots, and users or organizations.

The result opens with a sentence ("620 people in 9 weekly cohorts. Average retention: week 1
21.6%, week 4 19.3%.") and three headline numbers: "Retained at W1", "Retained at W7" (the
latest period any cohort has reached), and "People in cohorts". Below them the default view is the
average retention curve over W0 to W7, followed by the triangular cohort table. That table has one
row per cohort labelled by its start ("7 Sep"), a People column, an Average row, period columns
W0 to W7 shaded by retention, and a hatched pattern where a period has not happened yet. The
matrix, curves and trend views stay available from the kind picker.

Weekly and monthly cohorts, and separate start and return events, cannot be computed from
kansoku's present daily answer (see Context and Orientation). This plan therefore asks kansoku for
them in `mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-20`. It builds everything
against the fake kansoku first, and reconciles with the delivered resource in a gated milestone.

To see it working after Milestone 3: start the fake and the UI (`bun run dev`), open Explore, add
a Retention tab, choose `signup_completed` under First did and `document_created` under Came back
and did, pick Weeks and 7 periods, and press Run. The sentence, the three numbers, the curve and
the table appear. Saving the tab to Insights (once EP-35 lands) and reopening it gives the same
analysis with current data.


## Progress

- [x] M1: The query model, wire encoding, bounds and the fake accept `period`, `startEvent`,
  `returnEvent`, `startFilters` and `returnFilters` on retention. Weekly and monthly answers from
  the fake carry period-start cohort labels and obey the period maturity rule. ADR-16 records
  that these answers come from kansoku. Accepted when the new cases in
  `packages/api/src/query/query.test.ts` and `packages/testing/src/fake/server.test.ts` pass and
  `bun run check` and `bun run test` pass. Done 2026-11-13: `bun run test` 865 passed,
  `bun run check` clean; `retention.json` and `retention.grouped.json` regenerate unchanged and
  `retention.weekly.json` and `retention.monthly.json` are new;
  [ADR-16](../adr/0016-period-cohorts-and-separate-retention-events-are-kansokus-answers.md).
- [x] M2: The Retention tab's options panel has First did, Came back and did, Measured in with N
  periods, Filters on both events, and an Advanced section. A week or month range starts on the
  period boundary. Tabs and saved documents written before this plan open unchanged. Accepted when
  `apps/web/e2e/analyses/retention.spec.ts` (new and existing cases) and
  `apps/web/src/features/insights/document.test.ts` pass. Done 2026-11-13: the panel lives in
  `apps/web/src/features/analyses/retention/retention-options.tsx`; the analyses and insights
  browser projects pass (57), and the codec round-trips a weekly analysis with both events.
- [x] M3: The result leads with the summary sentence and three headline numbers. The default view
  is the average curve followed by the cohort table, with period labels (D, W or M), a People
  column, an Average row and hatched immature cells. Accepted when the reduction tests in
  `packages/charts/src/transform/transform.test.ts` pass, the new and updated screenshots in
  `apps/web/e2e/charts/retention.spec.ts` have been read in both themes, and the analyses spec
  passes. Done 2026-11-13: `bun run test` 871 passed; the retention spec passes (14); every new and
  changed retention snapshot was read in light and dark, and a weekly analysis in the tab was read
  in both themes at 1440px.
- [x] M4 (gated on kansoku delivering IR-20): the wire encoding and the fake match the delivered
  parameters. A real-kansoku session draws a weekly cohort analysis with distinct start and return
  events. A kansoku without IR-20 shows the "not supported by this kansoku" notice instead of a
  raw error. Accepted when `bun run test:e2e:real` passes, including the new retention case, and
  its screenshots have been read. Done 2026-11-13: kansoku delivered the route and contract in
  `ad1b6a0` (its plan 70, Milestones 1 and 2; IR-20's `status` still read `proposed`). The wire
  needed no change; the bounds, query keys and fake now follow the delivered defaults, codes and
  filter budget. Against a disposable kansoku at `e07d4eb`, the production build passed the new
  case "weekly cohorts with a start and a return event read a real answer (IR-20)" and "retention's
  three views read a real answer" ("52 people in 4 weekly cohorts. Average retention: week 1
  64.3%, week 2 53.3%.", checked by hand against kansoku's raw answer), and its screenshots were
  read in both themes. As for EP-33 M4, the full real spec stays with MasterPlan 7's release gate:
  on a fresh account it stops at the Health step for want of the fuller seed (FRIC-11). The notice
  is covered against the fake through `POST /__fake/unsupported`. `bun run test` 877 passed, and
  the explore, analyses, insights and charts browser projects 204 passed.


## Surprises & Discoveries

- Regenerating fixtures also rewrote `acquisition.json` and `schema-catalog.json` and created
  `sessions.contains-event.json`: drift from earlier plans unrelated to retention. Those three were
  discarded so this plan's commit carries only the two new retention fixtures.
- The fake seeds each answer from its query, so adding `startEvent` alone would have reseeded the
  whole answer and made "a start event lowers sizes" untestable. The fake seeds without IR-20's
  side parameters (`seedWithout`) and applies the side factors on top, so the comparison is exact.
- The fake's event catalog has no `signup_completed` or `document_created`, so the browser cases
  use `user_registered` as the start event and `feature_used` as the return event.
- An Insights preview built its query with `queryOfState` alone, so a saved weekly retention with
  a relative range would have started midweek and failed. `previewOf` now applies
  `alignRetentionQuery` too (`apps/web/src/features/insights/preview.ts`).
- A side's filter offers properties only once that side has an event, because `FilterEditor`
  scopes `prop:` dimensions to the selected events.
- `@tanstack/charts`' `cell` takes a `fill` string, so immature cells are painted with an SVG
  pattern (`url(#ks-retention-hatch)`) defined once in a hidden SVG (`RetentionHatch`), whose
  stroke follows the muted text colour. No fallback was needed.
- A chart cannot tell a weekly answer from a daily one, so the period travels as the chart option
  `retentionPeriod`; the dev gallery passes it for `retention.weekly` and `retention.monthly`.
- Playwright's `--update-snapshots` keeps a baseline whose difference is under the 1% tolerance,
  so new baselines made before a label fix had to be deleted and regenerated.
- `en-GB` abbreviates September as "Sept", so `cohortLabel` composes the day and an `en-US` month
  ("7 Sep"); the Insights trend preview now uses it too.
- kansoku delivered IR-20 (`ad1b6a0`) while the request's `status` still read `proposed`; plan 70's
  Progress showed the route and contract done, so M4 went ahead as this plan foresaw.
- The delivered default offsets depend on the period (`1,2,4,8` weeks, `1,3,6,12` months).
  `normalize.ts` dropped `days=1,7,14,30` whatever the period, so a weekly query with those offsets
  shared a cache key with one that sent no `days` and kansoku would answer `1,2,4,8`. Keys now
  drop `days` only when it equals its own period's default (`DEFAULT_RETENTION_OFFSETS`).
- The first real run read "90 people in 18 weekly cohorts … week 7 0.0%": `useMetricResult`
  keeps the last answer on screen while the next loads, and the tab labelled that daily answer
  with the new period. It passed every DOM assertion until the sentence was read. Results are now
  labelled by the query they answer (`answered`), and a fake-backed case holds the server function
  to prove it; it fails without the fix.
- The real screenshots showed "First did … Any activity" with `user_registered` chosen but
  scrolled out of the picker's list. Each side's label now names its chosen event.
- The real gate's catalog requires a `url` property on `page_view` and a `userId` property on
  `user_registered`; the seed was rejected until it carried both.


## Decision Log

- Decision: Weekly and monthly cohorts, and separate start and return events, are kansoku's
  answers (IR-20). kansoku-ui never derives them from the daily answer.
  Rationale: a weekly cohort's "came back in week 2" counts each person once however many days
  they were active. Summing or averaging seven daily answers counts a person once per active day
  and misaligns cohorts that started on different weekdays. kansoku-ui already refuses to combine
  unique counts across days ([ADR-11](../adr/0011-percentiles-are-kansokus-exact-answers-and-are-never-combined.md)
  states the same rule for percentiles). The owner chose to file the request on 2026-11-12.
  Date: 2026-11-12

- Decision: Evolve the existing Retention tab and its saved kind `retention`. Do not add a fourth
  "cohorts" tab kind or analysis kind.
  Rationale: the owner chose this on 2026-11-12. It leaves IR-19, EP-33's codec, EP-34's kind
  filter and EP-35's save control unchanged. Every new state field is optional and defaults to
  today's behaviour, so tabs and documents written before this plan (document version 1) still
  decode and ask the same question. No document-version bump is needed.
  Date: 2026-11-12

- Decision: The tab state keeps the field `days` for the offset list, now read in the units of
  `period` (days, weeks or months). It is not renamed to `offsets`.
  Rationale: renaming would break every saved document and URL that carries `days`. A doc comment
  on the field, and the IR's proposal that kansoku reads `days` in the period's units, keep the
  meaning clear. M4 maps to whatever name kansoku delivers, inside `packages/api/src/query/wire.ts`
  only.
  Date: 2026-11-12

- Decision: Saved-cohort membership and user or organization traits belong under "Filters on both
  events", not under each event. Each event's own filter offers only event-level dimensions.
  Rationale: membership and traits select people, not events. Applied to one side only, they would
  select the same people anyway, but the panel would suggest otherwise. The IR lets kansoku reject
  them in a side filter.
  Date: 2026-11-12

- Decision: In every period, including days, the matrix's size column is headed "People" and its
  summary row "Average". The offset columns are labelled `D1`, `W1` or `M1`, with the size column
  being period 0 (`W0`), as in the reference screenshot.
  Rationale: one vocabulary for every period. EP-13 named them "Size", "All cohorts" and "+N".
  Their screenshot baselines change on purpose, and the weighting rule EP-13 decided stays as it is.
  Date: 2026-11-12

- Decision: `isRetentionFeatureUnsupported` reads the parameter name from the problem's
  `parameter` field when present, else from the end of the detail ("…: period" or "… accept
  period"), and matches it exactly against IR-20's five names.
  Rationale: substring matching would also match "periodic" or a dimension named `period`.
  Date: 2026-11-13

- Decision: The options panel is its own module (`retention-options.tsx`), and "Custom offsets…"
  lives in the Periods select of "Measured in", for days only. The default tab (offsets 1, 7, 14,
  30) therefore opens on Custom offsets with the editor visible, and the Advanced disclosure holds
  mode, cohort basis, group by, bots, aggregate and attribution. Mode's labels follow the period
  ("In that week").
  Rationale: the offsets editor is how a daily analyst asks today's question; hiding it under
  Advanced would have moved the most common control out of sight.
  Date: 2026-11-13


- Decision: `retention-cohorts` is an HTML kind (`component`) in
  `packages/charts/src/retention-cohorts.tsx` that draws two charts, the average curve and the
  matrix, registered with the lowest retention order. The summary component is
  `RetentionSummaryCard`, because the reduction's result type is already named `RetentionSummary`
  and both are exported from the package.
  Rationale: the registry already supports component kinds, and both charts stay in the chart
  package (ADR-3).
  Date: 2026-11-13

- Decision: The matrix shows People (a count, neutral fill) and then period 0 as 100%, so the
  columns read `People, W0, W1, …` as in the reference; the curve starts at W0 = 100%.
  Rationale: the owner's reference shows both, and period 0 anchors the curve.
  Date: 2026-11-13

- Decision: The "not supported by this kansoku" notice landed with M3 through a new `errorNotice`
  prop on `AnalysisResult`, which replaces the raw problem when a tab can explain it.
  Rationale: it needs no kansoku; M4 only has to verify it against a real kansoku without IR-20.
  Date: 2026-11-13

- Decision: The notice is verified against the fake through a new control endpoint,
  `POST /__fake/unsupported {"parameters": [...]}`, which makes every metric route refuse those
  parameters in kansoku's own words ("unsupported query parameter: period"), cleared by a reset.
  Rationale: server functions call kansoku from the server, so Playwright cannot intercept that
  request, and a forged server-function response would test the forgery. The switch exercises the
  real error path and stays reusable for the next gated parameter.
  Date: 2026-11-13

- Decision: M4 is accepted on the new real case and its neighbouring retention case passing
  against the production build, with `-g`, not on a full `bun run test:e2e:real`.
  Rationale: EP-33 M4 set this precedent; the full real session needs the release gate's fuller
  seed, which is not committed (FRIC-11), and MasterPlan 7's release gate runs it.
  Date: 2026-11-13


## Outcomes & Retrospective

2026-11-13: complete. The Retention tab is a cohort analysis: First did and Came back and did, each
with its own filters, Days, Weeks or Months with N periods, filters on both events, and an Advanced
section. The result leads with a sentence, three headline numbers, the average curve and the
cohort table. Days stay the default, and tabs and saved documents written before this plan open
unchanged. kansoku delivered IR-20 with the proposed names and rules, so M4 changed no wire code.
Its additions (per-period default offsets, `invalid_retention_filter`, `invalid_retention_event`,
one filter budget across three lists) went into the bounds, the query keys and the fake.

The real session paid for itself again. It found a defect no fake test had (a loading answer
labelled with the next query's period) and an unreadable panel state (the chosen event scrolled out
of sight), both caught only by reading the sentence and the screenshots. ADR-16 now records the
delivered contract and the rule that a result is labelled by the query it answers.

Left for MasterPlan 7's release gate: the full real session, saving and reopening a weekly cohort
analysis from `/insights` against a real kansoku.

Friction: FRIC-11 (the real session's fuller seed is not committed, so a fresh account cannot run
the whole spec) stays `logged`: whether to commit a seed or keep it with the release gate is the
owner's call.


## Context and Orientation

**The repository.** A bun workspace: `apps/web` (a TanStack Start application), `packages/api`
(`@kansoku-ui/api`: the typed query model, wire encoding and kansoku client), `packages/charts`
(`@kansoku-ui/charts`: every chart), `packages/ui` (components) and `packages/testing` (a fake
kansoku server and JSON fixtures recorded from it). Run commands from the repository root inside
the Nix dev shell. `bun run check` typechecks and lints. `bun run test` runs vitest (never a bare
`bun test`). `bun run test:e2e` runs Playwright, which starts the fake and the app. `bun run dev`
runs both for manual use.

**Terms.** A *cohort* here is the set of people whose first qualifying activity falls in one
period: one UTC day, one ISO week (Monday to Sunday, UTC), or one calendar month (UTC). This is
not the same thing as a *saved cohort*, which is a stored definition of a group of people (for
example "power users") managed under `apps/web/src/features/cohorts/`. Saved cohorts are used here
only as filters. A cohort's *size* is how many people are in it, written as offset 0. An *offset*
N is the Nth period after the cohort's own period. An offset is *immature* for a cohort when that
period has not wholly ended by the query's `to` date; kansoku leaves such points out rather than
reporting zero. The *start event* puts a person in a cohort, and the *return event* counts them as
having come back. A *segment* is one value of a group-by dimension.

**Kansoku's retention today.** `GET /metrics/retention` (kansoku guide
`docs/guides/query-metrics.md`, section "Retention", in `mori://shinzui/kansoku`) accepts `from`,
`to`, `groupBy`, `timeGrain` (day only), repeatable `filter`, `days` (at most 32 distinct offsets
in 1..365), `mode` (`on` or `on_or_after`), `cohort` (`window` or `lifetime`), `includeBots`,
`aggregate` and `attribution`. Any other parameter is a 400 problem with code
`unsupported_query_parameter` (kansoku `kansoku-core/src/Kansoku/Metrics/RequestValidation.hs`,
`allowedParameters`). The filters define one population for both the cohort-entering activity and
the return activity. So `event_name:eq:signup_completed` means "first signed up, and signed up
again", not "signed up, then came back". The answer is a `MetricResult` whose points are
`{bucket: null, group: {cohort: "2026-07-01", offset: "7", ...dimensions}, value: <count>}`.
Offset `"0"` is the cohort size, every value is an exact count of people, and immature offsets are
absent. The upstream rules are in `mori://shinzui/kansoku/okf/adrs/concepts/ADR-14` (closed-day
exact activity and retained-history cohorts).

**What IR-20 asks kansoku for.** The request is filed as
`mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-20` (file
`docs/improvement-requests/measure-retention-by-week-or-month-with-start-and-return-events.md`
in the kansoku checkout). Kansoku chooses the final names. The proposal, which this plan builds
against, is:

- `period=day|week|month` (default `day`). Cohort labels are the period's first day
  (`YYYY-MM-DD`; Monday for weeks, the 1st for months), and `days` holds offsets in the period's
  units. Bounds are at most 32 distinct offsets, in 1..365 for days, 1..52 for weeks and 1..12 for
  months. For week and month, `from` must be a period's first day, or the request is a 400
  `invalid_retention_period`. `to` is any closed day, as today. The last cohort may be partial: its
  size counts first activity up to `to`. Offset N is emitted only when the period cohort+N has
  wholly closed by `to`. `mode=on` counts activity at any time in period cohort+N. `on_or_after`
  counts activity from the start of cohort+N through the end of cohort+largest offset.
- `startEvent` and `returnEvent`, one event name each, both optional. A missing one means "any
  matching activity", today's rule.
- `startFilter` and `returnFilter`, repeatable, with the same grammar as `filter`. Each applies
  only to its own side's events, and `filter` still applies to both. Kansoku may reject
  person-level terms (saved cohort, user and organization traits) in a side filter.

**The query model in `packages/api/src/query/`.** `model.ts` defines `MetricQuery`, a union keyed
by `route`. Its retention member has `days`, `mode`, `cohort`, `includeBots`, `aggregate` and
`attribution`, and `ROUTE_CAPABILITIES.retention` is `dayOnly`. `search.ts` defines
`metricQuerySearchSchema`, the zod schema of the same query in URL form, with dates as
`YYYY-MM-DD` strings and filters as `{terms: MetricFilterTerm[]}[]` groups. `wire.ts` turns a query
into kansoku's URL parameters (the `case "retention"` branch calls `setList(params, "days", ...)`).
`bounds.ts` reports problems before a request is sent (the `case "retention"` branch checks the
offsets with `MAX_RETENTION_OFFSETS` and `MAX_RETENTION_DAY` from `packages/api/src/limits.ts`).
`normalize.ts` drops parameters equal to kansoku's defaults, so equal questions share a query key.
Its retention defaults are `{days: [1,7,14,30], mode: "on", cohort: "window", aggregate: "users"}`.
`presets.ts` holds range presets and `todayUtc()`. `packages/api/src/errors.ts` holds predicates
over `KansokuError`, for example `isAnalysesUnavailable`.

**The fake kansoku.** `packages/testing/src/fake/query.ts` lists the parameters each route accepts
(`ACCEPTED.retention`) and which are repeatable (`repeatable`). It rejects others with
`unsupported_query_parameter`, exactly as kansoku does. `packages/testing/src/fake/metrics/retention.ts`
answers retention deterministically from a seed: day cohorts from `daysOf(from, to)`, sizes of 40
to 400, a power-law decay `retained(offset)`, and the maturity rule. `packages/testing/src/scripts/requests.ts`
lists the canonical requests that `bun run --filter @kansoku-ui/testing fixtures` records into
`packages/testing/fixtures/*.json` (for example `retention.json` and `retention.grouped.json`).
The chart gallery at `/dev/charts?fixture=<name>&kind=<kind>` (`apps/web/src/routes/dev/charts.tsx`)
draws those fixtures for screenshot tests.

**The Retention tab.** `apps/web/src/features/analyses/retention/retention-state.ts` defines
`RetentionState`: the retention query plus chart options `kind`, `percent`, `curves` and
`trendOffset`. It also defines `retentionSearchSchema`, `createDefaultRetention()` (last 30 days,
offsets 1, 7, 14, 30) and `addOffset`. `retention-tab.tsx` renders the options panel into the right
sidebar (`RightSidebarContent`) with `DateRangeControl`, an `OffsetsEditor`, `ChoiceToggle`s for
mode and cohort basis, `GroupByFields`, `FilterEditor`, a bots switch and the aggregate choice. It
renders the result through `AnalysisResult` (`apps/web/src/features/analyses/analysis-result.tsx`),
which draws a header, a `KindPicker`, the optional `caption` and the `MetricChart`. The tab kind is
registered in `apps/web/src/features/analyses/register.ts`. `EventPicker` and `FilterEditor` are
exported from `apps/web/src/features/explore/index.ts`. The filter editor already offers
saved-cohort terms (the `cohort` namespace, rendered as "Choose a cohort").

**The retention charts.** `packages/charts/src/transform/retention.ts` turns an answer into
`RetentionMatrix` values (one per segment) with `cohorts`, `offsets`, `sizes`, `cells` and a
weighted `summary` row labelled `ALL_COHORTS_LABEL` ("All cohorts"). Weighted means retained people
summed over the cohorts that have the offset, divided by those cohorts' sizes (`weightedCurve`,
`pooledCurve`). `packages/charts/src/definitions/analysis.ts` draws the kinds `retention-matrix`
(offset labels from `offsetLabelOf`: "Size" and "+N"), `retention-curves` and `retention-trend`.
Chart options live in `packages/charts/src/options.ts` (`retentionValues`, `retentionCurves`,
`retentionTrendOffset`). `packages/charts/src/stat-tile.tsx` draws a headline number with a caption.
The plan that built these views is `docs/plans/13-deepen-the-retention-views-with-cohort-sizes-segment-curves-and-a-day-n-trend.md`.

**Saved analyses.** MasterPlan `docs/masterplans/7-build-the-insights-library-of-saved-analyses.md`
stores analyses in kansoku (IR-19). `apps/web/src/features/insights/document.ts` encodes a
retention tab by parsing its state with `retentionSearchSchema`, which drops unknown fields, so the
new fields must be added to that schema to be saved. EP-34
(`docs/plans/34-build-the-insights-library-page.md`) draws a retention card preview and a starter
"new-visitor retention" analysis. Once this plan lands, both should use the period labels and the
summary reduction from M3.

**Relevant ADRs.**
[ADR-1](../adr/0001-the-start-server-is-the-only-kansoku-caller.md): only server functions call
kansoku, and nothing here changes that.
[ADR-3](../adr/0003-metricchart-is-the-single-chart-boundary.md): every chart, including the
summary numbers and the cohort table, lives in `@kansoku-ui/charts`.
[ADR-5](../adr/0005-a-fake-kansoku-is-the-default-backend-and-a-real-one-gates-releases.md): the
fake comes first, and a real kansoku gates the release.
[ADR-11](../adr/0011-percentiles-are-kansokus-exact-answers-and-are-never-combined.md): kansoku-ui
never combines answers that kansoku did not combine. The weighted average across cohorts is
allowed, because the cohorts are disjoint sets of people.
[ADR-14](../adr/0014-saved-analyses-are-a-kansoku-resource-opened-as-tabs.md): a retention analysis
is saved as the retention tab's state.
Upstream, `mori://shinzui/kansoku/okf/adrs/concepts/ADR-14` defines maturity and cohort basis.


## Plan of Work

### Milestone 1: the query, the wire and the fake

At the end of this milestone the API package and the fake understand period cohorts and separate
start and return events. Nothing in the UI changes yet.

In `packages/api/src/query/model.ts`, extend the retention member of `MetricQuery` with these
fields:

- `period?: RetentionPeriod`, where `RetentionPeriod = "day" | "week" | "month"`.
- `startEvent?: string` and `returnEvent?: string`.
- `startFilters?: FilterGroup[]` and `returnFilters?: FilterGroup[]`, in the same type as
  `filters`.

Document `days` as "offsets in units of `period`". Leave `ROUTE_CAPABILITIES.retention` as
`dayOnly`. The time grain stays `day`, because a period is not a time grain: kansoku still takes
`timeGrain=day`. Mirror the fields in `search.ts`, with
`startFilters`/`returnFilters` using the same zod shape as `filters`. Add `period: "day"` to the
retention defaults in `normalize.ts`.

Add `packages/api/src/query/retention-period.ts` exporting:

- `periodStart(date: CalendarDate, period: RetentionPeriod): CalendarDate`. For a day it returns
  the date itself, for a week the Monday on or before it, and for a month the 1st.
- `alignRetentionQuery(query: MetricQuery): MetricQuery`. For a week or month retention query it
  moves `from` back to `periodStart(from)`. Any other query is returned unchanged.
- `MAX_RETENTION_PERIOD_OFFSET: Record<RetentionPeriod, number>` = `{day: 365, week: 52, month: 12}`.
  Move it to `packages/api/src/limits.ts` if that keeps the limits together.

Re-export them from `packages/api/src/query/index.ts`. In `bounds.ts`, use the per-period bound
for offsets, with the message "Retention offsets are between 1 and 52 weeks." or its day and month
equivalents. Report a problem on `from` when a week or month query is not aligned ("Weekly cohorts
start on a Monday."). Also report a problem on `startFilters`/`returnFilters` when a term uses the
`cohort`, `user` or `org` namespace ("Choose cohorts and traits under Filters on both events.").

In `wire.ts`, have the retention branch also call `setText(params, "period", query.period)` when
the period is not `day`, `setText` for `startEvent` and `returnEvent`, and append each side's
filter groups as repeated `startFilter`/`returnFilter` parameters, encoded exactly as `filter` is.
Look at how `filter` is appended in the same file and reuse that helper. Do not send `period=day`:
a kansoku without IR-20 then keeps answering every day-period query it answers today.

In `packages/api/src/errors.ts`, add `isRetentionFeatureUnsupported(error)`. It is true for a
`KansokuError` with status 400 and code `unsupported_query_parameter` whose detail names `period`,
`startEvent`, `returnEvent`, `startFilter` or `returnFilter`. Read the fixture
`packages/testing/fixtures/problems/unsupported_query_parameter.json` for the detail's form.
Kansoku's text is "unsupported query parameter: <name>", and the fake's is
"<route> does not accept <name>". Match on the parameter name, and test against both forms.

In the fake, add `period`, `startEvent`, `returnEvent`, `startFilter` and `returnFilter` to
`ACCEPTED.retention` in `packages/testing/src/fake/query.ts`. Make `startFilter` and `returnFilter`
repeatable for retention in `repeatable()`, and parse them as `filter` is parsed. Rewrite
`packages/testing/src/fake/metrics/retention.ts` around a period:

- Cohorts are the period starts from `from` (which must be aligned for week and month, else
  `badRequest("invalid_retention_period", ...)`) up to the last period starting before `to`.
- Offsets are validated against the per-period bound, with the existing problem codes.
- The maturity test becomes "the period cohort+N ends on or before `to`". For months, compute the
  end with calendar months, not 30 days.
- Sizes scale with the period's length in days. Weekly cohort sizes should be roughly
  `between(40, 400) × 7 × 0.6`, because some people are active on several days.
- Weekly and monthly retention rates are higher per offset than daily ones, because anyone active
  at any time in the period counts. Use `retained(offset × periodDays)` scaled up and capped at 0.95.
- A `startEvent` multiplies sizes by 0.5. A `returnEvent` multiplies retained counts by 0.6. Each
  side filter multiplies its side by 0.8. These factors are arbitrary but deterministic, so a
  browser test can see that choosing an event changes the answer.
- A side filter term in the `cohort`, `user` or `org` namespace is `badRequest("invalid_filter",
  ...)`.

Keep the day-period answer byte-identical to today when none of the new parameters is sent, so
`retention.json` and `retention.grouped.json` do not change. Add the fixture requests
`retention.weekly` (`/metrics/retention?from=2026-06-01&to=2026-07-31&period=week&days=1,2,3,4,5,6,7`,
because 2026-06-01 is a Monday) and `retention.monthly`
(`from=2026-01-01&to=2026-07-31&period=month&days=1,2,3,4,5`) to
`packages/testing/src/scripts/requests.ts`, then regenerate the fixtures. These fixture ranges are
longer than `RANGE`, so write their paths in full, as `events.quarter` does.

Create the ADR recording that period cohorts and separate start and return events are kansoku's
answers and are never derived from daily answers. Follow `agents/skills/exec-plan/ADR.md`: allocate
the next handle with `okf id next docs/adr ADR --profile docs/adr/profile.dhall` (ADR-16 at
planning time, unless another session took it), write it in the form of the existing records, add
it to `docs/adr/index.md` and `docs/adr/log.md`, and validate the bundle.

Acceptance: the unit tests listed under Validation and Acceptance pass, and `bun run check` and
`bun run test` pass at the repository root.

### Milestone 2: the options panel

At the end of this milestone an analyst can build every question the new query can ask, from the
Retention tab.

In `retention-state.ts`, add the new query fields to `retentionSearchSchema` and `RetentionState`
(they come from the search schema). Add a UI-only field `offsetsMode?: "periods" | "custom"`. When
it is absent or `periods`, the panel shows "N periods" and the tab sets `days` to `1..N`. `custom`
is the existing offsets editor, offered only for days. `createDefaultRetention()` is unchanged, so
a new tab asks exactly today's question and works against any kansoku. The new panel shows
"Measured in: Days" with "Custom offsets" selected for that default. Export
`periodsOf(days: readonly number[]): number | null`, which returns N when `days` is exactly `1..N`
and null otherwise. The panel uses it to choose between showing "N periods" and the custom editor
for older tabs.

Rebuild the panel in `retention-tab.tsx` in this order:

1. The date range (`DateRangeControl`). When the period is a week or month, show the aligned
   start under it ("Cohorts start Monday 1 Jun"). Build the tab's query as
   `alignRetentionQuery(queryOfState(state))`, so the request, the result header and the cache key
   all agree.
2. "First did": an `EventPicker` with an "Any activity" choice that clears `startEvent`, and below
   it a `FilterEditor` for `startFilters`. Restrict the editor to event-level dimensions. If
   `FilterEditor` has no way to restrict namespaces, add an optional `namespaces` prop to it in
   `apps/web/src/features/explore/filter-editor.tsx`. Its `EVERY_NAMESPACE` constant is the
   default.
3. "Came back and did": the same for `returnEvent` and `returnFilters`.
4. "Measured in": a `ChoiceToggle` of Days, Weeks and Months, then a `SimpleSelect` of "1 period"
   to the period's maximum. The maximum is the smaller of `MAX_RETENTION_OFFSETS` and the period's
   bound: 32 days, 32 weeks or 12 months. For days, the select also offers "Custom offsets…",
   which switches to the existing `OffsetsEditor`. Changing the period keeps N when it fits,
   otherwise clamps it, and leaves `offsetsMode` as `periods`. Default N for a newly chosen week is
   7, and for a month 6.
5. "Filters on both events": the existing `FilterEditor` for `filters` (all namespaces, including
   saved cohorts).
6. An "Advanced" disclosure, collapsed by default, holding mode, cohort basis, group by, include
   bots, aggregate and attribution exactly as they are today. Use the disclosure component from
   `@kansoku-ui/ui` if one exists. Otherwise use a `Button` that toggles a section, with
   `aria-expanded`.
7. The existing `RunBar`.

Keep the existing `data-testid="retention-builder"` on the panel root, and give each new section a
`data-testid` (`retention-start`, `retention-return`, `retention-period`, `retention-advanced`).
Existing specs that use the offsets editor must first open Advanced, or choose "Custom offsets…".
Adjust them rather than removing coverage.

Saved documents need no codec change, because the codec parses with `retentionSearchSchema`. Add a
case to `apps/web/src/features/insights/document.test.ts`: a weekly retention state with start and
return events round-trips through `encodeAnalysis` and `decodeAnalysis`, and the version-1 retention
fixture already in that test still decodes.

### Milestone 3: the cohort result

At the end of this milestone the result reads like the reference screenshot, and the old views
remain one click away.

In `packages/charts/src/options.ts` add `retentionPeriod?: "day" | "week" | "month"` (default
`day`). The Retention tab passes it from the query. Add period-aware labels to
`packages/charts/src/transform/retention.ts`:

- `offsetLabel(offset, period)`: `D0`, `W3`, `M1`.
- `cohortLabel(cohort, period)`: "7 Sep" for days and weeks, and "Sep 2026" for months. Use the
  repository's date formatting helpers in `packages/charts/src/format.ts` if one fits.

Rename `ALL_COHORTS_LABEL`'s text to "Average" (keep the constant's name or rename it everywhere).
Add one reduction:

```typescript
export interface RetentionSummary {
  period: "day" | "week" | "month"
  /** Sum of every cohort's size: cohorts are disjoint, so this counts each person once. */
  people: number
  cohorts: number
  /** Weighted average at the first non-zero offset with an average; null when none is mature. */
  first: WeightedPoint | null
  /** Weighted average at the largest offset any cohort has reached. */
  latest: WeightedPoint | null
  /** The offset at the middle of the averaged offsets, for the sentence; null with fewer than 3. */
  middle: WeightedPoint | null
}
export function toRetentionSummary(result: MetricResult, period: RetentionPeriod): RetentionSummary
```

It pools segments with `pooledCurve(toRetentionMatrix(result))` and sums sizes over every matrix.
Add a sentence function `retentionSentence(summary): string` that produces exactly "620 people in 9
weekly cohorts. Average retention: week 1 21.6%, week 4 19.3%." It uses "daily", "weekly" or
"monthly", names `first` and then `middle`, omits `middle` when it is null, and omits the second
sentence when `first` is null ("No cohort has reached week 1 yet."). Percentages use one decimal
place, through `formatValue(ratio, "ratio")` if that gives one decimal, else a local formatter.

Add `packages/charts/src/retention-summary.tsx` exporting `RetentionSummary({ result, period })`.
It renders the sentence in a muted box, then three headline blocks, styled like `StatTile` but
without a sparkline:

- "Retained at W1": `first`, captioned "of people come back the next week".
- "Retained at W7": `latest`, captioned "latest week any cohort has reached".
- "People in cohorts": `people`, captioned "9 weekly cohorts".

Export it from `packages/charts/src/index.ts`, with `data-testid="retention-summary"` on its root.

Change the matrix definition (`retentionMatrixDefinition` in `packages/charts/src/definitions/analysis.ts`):

- Column labels come from `offsetLabel`. The size column's header is "People" and its cells show
  counts with a neutral fill, as today.
- Row labels come from `cohortLabel`. The summary row is labelled "Average".
- An immature cell, where the cohort exists but the offset is absent, is drawn as a cell with a
  diagonal-hatch pattern instead of nothing. Keep it out of the colour scale and the tooltip; the
  tooltip may say "Not yet observable".

If `@tanstack/charts` cannot fill a cell mark with an SVG pattern, draw immature cells in a muted
token colour at reduced opacity and record that in Surprises & Discoveries. Use the same labels in
the curves view's x axis ("Weeks since first activity", ticks `W0`..) and in the trend's offset
names ("Week 1").

Add a chart kind `retention-cohorts`, registered in `packages/charts/src/kinds.ts` and
`definitions/analysis.ts` with the lowest `order` for retention, so it is the default. It is the
weighted average curve (an area under a line from W0 = 100% to the latest offset) stacked above the
matrix, at the matrix's height plus a fixed curve height. If the chart registry cannot stack two
definitions in one kind, render the kind as two `MetricChart`-internal charts in a column. If that
is awkward too, make the tab render the `retention-curves` average and the `retention-matrix` one
under the other when the kind is `retention-cohorts`, keeping both inside `@kansoku-ui/charts` (a
`RetentionCohorts` component exported beside `RetentionSummary`). Choose the simplest option that
keeps ADR-3, and record the choice in the Decision Log.

In `retention-tab.tsx`, put `<RetentionSummary>` in `AnalysisResult`'s `caption` slot above the
existing toggles when a result is present, pass `retentionPeriod` in the options, and replace
"Blank cells are not yet observable." with "Hatched cells are not yet observable."

Screenshots: add `["retention.weekly", "retention-cohorts"]`, `["retention.weekly", "retention-matrix"]`
and `["retention.monthly", "retention-matrix"]` to `SHOTS` in `apps/web/e2e/charts/retention.spec.ts`.
Regenerate the baselines that change on purpose (every retention matrix, because of the labels).
Read each new or changed image in both themes before accepting it, as EP-13 did.

### Milestone 4: reconcile with the delivered kansoku (gated on IR-20)

Before calling this blocked, read IR-20's `status` and its `targetPlan`'s Progress in the kansoku
checkout at HEAD (`mori registry show shinzui/kansoku --full` gives the path), because kansoku has
delivered work before updating a request's status. When it is delivered, read the delivered query
guide section and OpenAPI document. Change only `packages/api/src/query/wire.ts`,
`packages/api/src/errors.ts`, the fake's parameter list and its answer, so they match:
parameter names, bounds, alignment rules, problem codes and cohort labels. Keep the exported
TypeScript types and the tab state unchanged. If the delivered semantics differ materially, for
example if weeks start on Sunday or `from` is aligned by kansoku instead of rejected, update the
ADR from M1 and this plan's Decision Log.

Add a case to `apps/web/e2e/real/session.spec.ts` beside "retention's three views read a real
answer". It opens a Retention tab with a weekly period, a start event and a return event that the
real-session seed emits, runs it, expects `retention-summary` to be visible with a non-empty
sentence, and writes screenshots in both themes to `$SHOTS` as the neighbouring case does. Read
them. Follow the project memory "Real kansoku session" for how to run it: a short-path clone on
ports 18080/18081, with identified users seeded.

Against a kansoku without IR-20 (any kansoku whose retention route rejects `period`), the tab must
show the notice "This kansoku does not support weekly or monthly cohorts or separate events yet."
instead of the raw problem. Verify it with a fake-backed spec that intercepts the server function's
response with the `unsupported_query_parameter` fixture, or with the real session before upgrading,
whichever is cheaper.


## Concrete Steps

All commands run from the repository root
(`/Users/shinzui/Keikaku/bokuno/kansoku-project/kansoku-ui`) inside the Nix dev shell.

After Milestone 1:

```bash
bun run --filter @kansoku-ui/testing fixtures
git status --short packages/testing/fixtures
```

Expected: two new files, `retention.weekly.json` and `retention.monthly.json`, and no change to
`retention.json` or `retention.grouped.json`.

```bash
bun run test -- packages/api packages/testing
bun run check
```

Expected: all suites pass, including the new retention-period and fake cases.

After Milestone 2:

```bash
bun run test -- apps/web/src/features/insights
bun run test:e2e -- --project=analyses retention
```

After Milestone 3:

```bash
bun run test -- packages/charts
bun run test:e2e -- --project=charts retention --update-snapshots
git status --short apps/web/e2e/charts/retention.spec.ts-snapshots
```

Then open every changed PNG in both themes and read it before committing. Run the charts project
again without `--update-snapshots` to confirm it passes.

Commit at each milestone boundary with the trailers:

```text
feat(retention): measure cohorts by week or month with start and return events

ExecPlan: docs/plans/36-analyse-retention-by-daily-weekly-or-monthly-cohorts-with-start-and-return-events.md
Intention: intention_01m79221wyec78jyq4bzzbj5s5
```


## Validation and Acceptance

Unit tests (vitest) that must exist and pass:

- `packages/api/src/query/query.test.ts`. `periodStart` maps 2026-06-03 (a Wednesday) to
  2026-06-01 for weeks and 2026-06-01 for months, and leaves days unchanged.
  `alignRetentionQuery` moves only week and month retention queries. The wire for
  `{period: "week", days: [1,2], startEvent: "signup_completed", returnEvent: "document_created",
  returnFilters: [...]}` contains `period=week`, `days=1,2`, the two event names and one
  `returnFilter`. A day-period query's wire is unchanged and has no `period`. Bounds report 53
  weeks, an unaligned weekly `from`, and a cohort term in `startFilters`.
- `packages/api/src/errors.ts` tests (in the existing test file for errors, or a new
  `errors.test.ts`): `isRetentionFeatureUnsupported` is true for kansoku's and the fake's
  `unsupported_query_parameter` detail naming `period`, and false for one naming `nope`.
- `packages/testing/src/fake/server.test.ts`. A weekly answer from 2026-06-01 to 2026-07-31 has
  cohorts `2026-06-01`, `2026-06-08`, … `2026-07-27`, and no offset whose week ends after `to`. A
  monthly answer's offset 1 for `2026-06-01` is absent when `to` is 2026-07-31, because July has
  not closed by the exclusive bound, and present when `to` is 2026-08-01. `from=2026-06-03` with
  `period=week` is 400 `invalid_retention_period`. A `returnEvent` lowers every non-zero offset
  and leaves sizes alone, while a `startEvent` lowers sizes. A cohort term in `startFilter` is 400
  `invalid_filter`. With no new parameters, the answer equals the recorded `retention.json`.
- `packages/charts/src/transform/transform.test.ts`. `toRetentionSummary` on `retention.weekly`
  gives `people` equal to the sum of offset-0 values and `cohorts` equal to the number of distinct
  cohorts. `first.offset` is 1, `latest.offset` is the largest offset present, and each ratio
  equals retained over size summed over the cohorts that have that offset. `retentionSentence`
  produces the exact sentence for a hand-built answer. Labels: `offsetLabel(0, "week")` is `W0`,
  and `cohortLabel("2026-09-07", "week")` is `7 Sep`.

Browser tests (Playwright, `apps/web/e2e/analyses/retention.spec.ts`), against the fake:

- A new tab shows Measured in "Days" and runs today's question. The existing matrix cases still
  pass after their adjustment for the Advanced section.
- Choosing First did `signup_completed`, Came back and did `document_created`, Weeks and 7
  periods, then Run, puts `period=week` and `days=[1..7]` in the URL. It shows
  `retention-summary` whose text starts with a number followed by "people in" and contains
  "weekly cohorts". It also shows "Retained at W1", "Retained at W7" and "People in cohorts".
- The matrix header cells read `People`, `W0` … `W7`, and the first row is `Average`.
- Choosing a date range starting on a Wednesday with Weeks shows "Cohorts start Monday …".
- A saved-cohort term cannot be added under First did, and can be added under Filters on both
  events.
- Reloading the page restores the same panel and result.

Screenshots: every new and changed image under `apps/web/e2e/charts/retention.spec.ts-snapshots`
has been read in light and dark. The table is legible, hatching is visible but quiet in both
themes, and the Average row stands apart.

Manual check (the representative end-to-end interaction): with `bun run dev`, build the weekly
analysis described in Purpose. If EP-35 has landed, save it to Insights, then open it from
`/insights` (EP-34) or `/insights/<id>` (EP-33) and see the same panel and result.


## Idempotence and Recovery

Every step is a source edit, a fixture regeneration or a test run, and all are safe to repeat.
`bun run --filter @kansoku-ui/testing fixtures` rewrites fixtures from the fake deterministically.
If it changes `retention.json` or `retention.grouped.json`, the fake's day-period path is no
longer byte-identical. Fix the fake rather than accepting the new files. Screenshot updates can be
discarded with `git checkout -- apps/web/e2e/charts/retention.spec.ts-snapshots` and regenerated.
M4 touches only the wire, error and fake modules, so reverting it restores the proposal-based
behaviour.


## Interfaces and Dependencies

This plan is a child of `docs/masterplans/7-build-the-insights-library-of-saved-analyses.md`. It
has no hard dependency on EP-33, EP-34 or EP-35 for Milestones 1 to 3. The tab and its state
already exist, and the document codec picks up the new fields through `retentionSearchSchema`.
Its only overlap with EP-35 is `retention-tab.tsx`: EP-35 adds a Save control to the tab's
header. Coordinate by keeping this plan's changes to the options panel and the result's caption,
and rebase whichever lands second. Milestone 4 has a hard external dependency on
`mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-20`.

Interfaces this plan introduces, which others may use:

- In `@kansoku-ui/api` (`packages/api/src/query/model.ts`, `retention-period.ts`):

  ```typescript
  export type RetentionPeriod = "day" | "week" | "month"
  // retention member of MetricQuery gains:
  //   period?: RetentionPeriod
  //   startEvent?: string
  //   returnEvent?: string
  //   startFilters?: FilterGroup[]
  //   returnFilters?: FilterGroup[]
  export function periodStart(date: CalendarDate, period: RetentionPeriod): CalendarDate
  export function alignRetentionQuery(query: MetricQuery): MetricQuery
  export const MAX_RETENTION_PERIOD_OFFSET: Record<RetentionPeriod, number>
  ```

- In `packages/api/src/errors.ts`: `export function isRetentionFeatureUnsupported(error: unknown): boolean`.
- In `@kansoku-ui/charts`: `toRetentionSummary`, `retentionSentence`, `offsetLabel`, `cohortLabel`,
  the `RetentionSummary` component, the `retention-cohorts` kind, and the chart option
  `retentionPeriod`. EP-34's retention card preview should use `toRetentionSummary(...).first` and
  `offsetLabel` for its headline ("W1 21.6%") once this plan's M3 lands. Before then, it keeps its
  own day-1 reduction.

Libraries: `@internationalized/date` (`CalendarDate`, already used for ranges), zod, and
`@tanstack/charts` (cell, line and area marks, already used by the retention kinds). No new
dependency is needed.
