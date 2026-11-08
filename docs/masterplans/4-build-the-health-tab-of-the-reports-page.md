---
id: 4
slug: build-the-health-tab-of-the-reports-page
title: "Build the Health tab of the Reports page"
kind: master-plan
created_at: 2026-11-08T01:12:17Z
intention: "intention_01m6wbcbmee7f8jj69g45ymgnn"
provenance:
  created_by:
    model: "claude-opus-5-5"
    harness: "claude-code"
    at: 2026-11-08T01:12:17Z
  revisions:
    - model: "claude-opus-5-5"
      harness: "claude-code"
      at: 2026-11-08T06:16:15Z
      mode: "implement"
      note: "EP-23, EP-24 (ungated) and EP-25 complete; release gate open"
---

# Build the Health tab of the Reports page

This MasterPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.


## Vision & Scope

This repository is the web UI for **kansoku**, a self-hosted analytics service in the sibling
repository `mori://shinzui/kansoku` (checked out at `../kansoku`; its guides are cited by
project-relative path because Mori has no artifact-level URI for them yet). Its Reports page
(`/reports`, built by `docs/masterplans/3-build-the-reports-page.md`) has a Web tab, a Marketing
tab and a segment page for one value. That MasterPlan left out the third tab of the product it was
modelled on, Dataflare (`/Users/shinzui/Keikaku/dashboards/glass-analytics`, the Health panels in
`packages/dashboard/src/components/report-panels.ts`): a **Health** tab that says whether the site
is broken or slow. It waited because kansoku had no error or web-vital events, no percentile
aggregation and no browser capture.

All three now exist. Kansoku delivered
`mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-7` (exact percentiles on
`/metrics/custom` and in saved definitions, kansoku plan 55) and
`mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-8` (the `client_error` v1 and
`web_vital` v1 event contracts in catalog version 5, kansoku plan 57), with query recipes in
`../kansoku/docs/guides/send-events.md` ("Client errors and web vitals", "Site-health query
recipes"). The browser SDK `mori://shinzui/kansoku-ts` (`kansoku-js` 0.1.1, published) captures
both when a site opts in with `autocapture.clientErrors` and `autocapture.webVitals`
(`mori://shinzui/kansoku-ts/plans/7-capture-client-errors-and-web-vitals-with-explicit-opt-in`).

When this MasterPlan is complete, an analyst can:

- **Open the Health tab** at `/reports/health`, beside Web and Marketing, with the same period,
  previous-period comparison and report filters.
- **Read the error report**: headline tiles for JavaScript errors (with their change against the
  previous period), the people who saw at least one error over the period, that number as a
  share of all visitors, and errors per affected person; errors over time as a bar chart; a ranked table of the pages where
  errors happen (errors and people per page); and a ranked table of the top errors by their
  sanitized message, switchable to error type. When the period has no `client_error` events at
  all, the tab says how to turn capture on rather than showing a row of zeros.
- **Read the Core Web Vitals**: one tile per vital (LCP, INP, CLS, FCP, TTFB) with its 75th
  percentile over the period, rated good, needs improvement or poor by the published thresholds,
  with its sample count and a daily trend; and a ranked table of the slowest pages by LCP (or by
  INP or CLS) with each page's p75 and sample count.
- **Ask any numeric question as a percentile in the explorer**: `percentile` joins count, unique
  count, sum, average and ratio as an aggregation, with a quantile (p50, p75, p90, p95, p99), and
  saved metric definitions keep it.
- **See a warning on the Web and Marketing tabs and segment pages** beside bounce rate and session
  length when the period contains error or vital events, because kansoku currently counts them as engagement (below).

Two improvement requests, filed in kansoku on 2026-11-08 from this MasterPlan (kansoku `aacaf76`),
complete the picture when they land, and each is a gated milestone in the plan that owns the
affected figures:

- `mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-13` stops counting `client_error`
  and `web_vital` as session engagement. Today kansoku's bounce rule treats every event outside a
  short list as engagement, so a site that turns on vital capture loses nearly all its bounces
  (`../kansoku/docs/guides/query-metrics.md`, the paragraph on `measure=bounce_rate`). When IR-13
  lands, the Web tab's warning goes away.
- `mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-14` lets `/metrics/sessions` select
  the sessions that contain an event. It adds the "Sessions with an error" tile (share and count of
  sessions). Until then the share of visitors affected stands in for it.

Explicitly excluded, with reasons:

- **"Pages that look broken"** (404 pages). Kansoku's `page_view` carries a URL but no title or
  HTTP status; a path heuristic (`route` containing `404`) would find nothing on sites that serve
  their 404 page at the requested URL, which is most of them. MasterPlan 3 excluded it on the same
  grounds on 2026-11-05.
- **Rage clicks, dead clicks, failed requests and console errors.** They come from session replay,
  which kansoku does not have; IR-8 lists them as out of scope.
- **"Watch sessions with errors" and the agent prompt cards.** There is no replay to watch, and the
  UI has no agent integration; every panel's "Open in explorer" shows the exact query instead
  ([ADR-7](../adr/0007-what-the-ui-deliberately-does-not-do.md)).
- **Stack traces, issue grouping and alerting.** IR-8 declares only sanitized labels; error
  tracking is another product.
- **Turning on capture in a site.** That is the site's decision (`autocapture.*` in kansoku-js);
  this UI reads what kansoku has.
- **Any change to kansoku's endpoints**, per ADR-7: gaps become improvement requests, as IR-13 and
  IR-14 are.


## Decomposition Strategy

The tab splits by what it needs from below, into three plans.

**EP-23 (percentile aggregation)** is a capability, not a panel: the typed API model in
`packages/api` gains `aggregation: "percentile"` with a `quantile`, the fake kansoku in
`packages/testing` answers it with the same validation kansoku applies, and the explorer and the
saved-metric form offer it. It is useful on its own (p95 of any numeric property in the
explorer) and it is the only part of the initiative that changes `packages/api` and the
definition form, so it is one plan that the vitals plan depends on. It also supersedes the line
of [ADR-7](../adr/0007-what-the-ui-deliberately-does-not-do.md) that excludes "arbitrary
percentiles", which MasterPlan 3 said the Health work would do, with a new ADR saying percentiles
are shown only as kansoku's exact answers and are never combined in the browser.

**EP-24 (the Health tab and its error report)** builds the tab itself (the route, its entry in
`REPORT_TABS`, the segment page's return to it, the fake's `client_error` vocabulary) and the error
figures, which use only a route kansoku-ui already speaks: `/metrics/custom` with
`events=["client_error"]` and `count` or `unique_count`. Kansoku's recipes use `/metrics/events`
and `/metrics/users`, but `/metrics/events` rejects the `session:` dimensions through which
report source filters reach event routes (ADR-9), so the custom route answers every error
figure. It needs nothing from EP-23, so it can start at once and is the
representative consumer that proves the tab works. It also owns the Web tab's engagement warning,
because the warning is about the events this tab introduces, and the two gated milestones (IR-13
removes the warning; IR-14 adds the sessions tile).

**EP-25 (Core Web Vitals and the slowest pages)** adds the vitals tiles and the slowest-pages
table to the tab EP-24 made, through the percentile queries EP-23 made. It owns the value
formatting a vital needs (milliseconds shown as `850ms` or `2.80s`, CLS unitless to two
decimals) and the thresholds that rate each vital.

Alternatives considered and rejected. *One plan for the whole tab* (it would mix an API-package
change, a definition-form change and two unrelated report sections, and the error half would wait
on the percentile half for no reason). *Folding percentiles into the vitals plan* (the explorer
and saved-metric changes are separate, reusable work with their own acceptance, and keeping them
apart lets EP-24 and EP-23 run in parallel). *Adding the plans to MasterPlan 3's registry*
(MasterPlan 3 is complete apart from its release gate, and this work has its own requests, its
own gate and its own intention; MasterPlan 3 records the hand-over in its Decision Log).
*Separate plans for the IR-13 and IR-14 milestones* (each changes one or two figures EP-24 owns;
the gated-milestone pattern MasterPlan 3 used keeps the change beside the code it affects).

**ADR context.** Local records, by path:

- [ADR-1](../adr/0001-the-start-server-is-the-only-kansoku-caller.md): the Start server is the
  only kansoku caller; every figure is a server-function call through `metricQuery` in
  `apps/web/src/lib/queries.ts`.
- [ADR-3](../adr/0003-metricchart-is-the-single-chart-boundary.md): screens draw results through
  `@kansoku-ui/charts`; value kinds and their formatting live in `packages/charts/src/format.ts`.
- [ADR-5](../adr/0005-a-fake-kansoku-is-the-default-backend-and-a-real-one-gates-releases.md):
  automated tests run against the fake; a real-kansoku session gates the release.
- [ADR-7](../adr/0007-what-the-ui-deliberately-does-not-do.md): no endpoint changes, no SQL, no
  agent features; "arbitrary percentiles stay excluded because no answer holds their data". EP-23
  supersedes that clause, since kansoku now answers percentiles exactly.
- [ADR-8](../adr/0008-a-chart-may-combine-several-aggregate-answers.md): a presentation may join
  up to eight answers in the browser. The share-of-visitors tile and the vitals' paired sample
  counts rely on it; percentiles themselves are never combined (EP-23's ADR).
- [ADR-9](../adr/0009-report-filters-apply-only-where-kansoku-honours-them.md): each figure
  declares the population its queries count and applies only the report filters that population
  honours. Error and vital figures count events, so they are the `event` population and honour
  page, visit and source filters (sources through `session:` dimensions).

Cross-repository: `mori://shinzui/kansoku/okf/adrs/concepts/ADR-7` (versioned event schemas; it
records the two v1 contracts and their current engagement consequence),
`mori://shinzui/kansoku/okf/adrs/concepts/ADR-20` (custom metric definitions, including exact
percentiles), `mori://shinzui/kansoku/okf/adrs/concepts/ADR-13` (whole retained web sessions, which
define bounce and engagement) and `mori://shinzui/kansoku/okf/adrs/concepts/ADR-9` (bounded,
complete-or-error answers of at most 10,000 points).

New ADRs this initiative creates: EP-23 writes ADR-11, **percentiles are kansoku's exact answers
and are never combined**: a report takes every period percentile from a whole-range query; the
browser never sums, weights or draws percentiles as parts of a whole; and where the explorer
reduces a bucketed percentile to one number it keeps its labelled bucket average with a notice
pointing to the whole-range grain. ADR-11 supersedes ADR-7's "arbitrary percentiles" clause.
EP-24 adds the Health tab's exclusions to ADR-7. No change to ADR-9 is expected.


## Exec-Plan Registry

| # | Title | Path | Hard Deps | Soft Deps | Status |
|---|-------|------|-----------|-----------|--------|
| 23 | Add percentile aggregation to the API package, the fake kansoku and the explorer | docs/plans/23-add-percentile-aggregation-to-the-api-package-the-fake-kansoku-and-the-explorer.md | None | None | Complete |
| 24 | Build the Health tab and its JavaScript error report | docs/plans/24-build-the-health-tab-and-its-javascript-error-report.md | None | None | Complete |
| 25 | Show Core Web Vitals and the slowest pages on the Health tab | docs/plans/25-show-core-web-vitals-and-the-slowest-pages-on-the-health-tab.md | EP-23, EP-24 M1 | None | Complete |

Status values: Not Started, In Progress, Complete, Cancelled.
Hard Deps and Soft Deps reference other rows by their # prefix (e.g., EP-1, EP-3).
A whole-child hard dependency requires that child to be Complete. If only a milestone's
accepted output is needed, name it explicitly (e.g., EP-1 M1) and explain it below.

EP-24 also has two request-gated milestones that are not part of its initial acceptance (see
Dependency Graph). EP-24 is Complete when its ungated milestones are accepted; its gated
milestones are tracked in Progress until the request lands, and its row returns to In Progress
while one is being implemented.


## Dependency Graph

EP-23 and EP-24 have no dependency on each other and start in parallel.

EP-25 hard-depends on all of EP-23: its vitals tiles and slowest-pages table are percentile
queries, so it needs `aggregation: "percentile"` and `quantile` in `packages/api`'s `MetricQuery`
and wire encoding, and a fake that answers them, before it can draw or test anything. It also
hard-depends on EP-24's milestone M1, which delivers the `/reports/health` route, the Health
entry in `REPORT_TABS`, the `HealthTab` component in `apps/web/src/features/reports/health-tab.tsx`
that EP-25 adds its sections to, and the `health` value of the segment page's `tab` parameter.
EP-25 does not need EP-24's error figures.

Request-gated milestones. Check a request's status in `../kansoku/docs/improvement-requests/`
(the `status` field of the file each plan names) and kansoku's ExecPlans for it before starting.
Kansoku has twice delivered a request while its file still read `accepted` (MasterPlan 3,
Surprises & Discoveries), so a completed kansoku plan with passing acceptance on a commit
kansoku-ui can test against also opens a gate. The milestone's first step is to read the
parameter or rule kansoku actually chose.

- IR-13 → EP-24's gated milestone removes the Web tab's engagement warning (or, if kansoku
  reclassifies only sessions retained after a cut-over date, narrows it to periods before that
  date).
- IR-14 → EP-24's gated milestone adds the session selection to `packages/api` and the fake, and
  the "Sessions with an error" tile to the Health tab.


## Integration Points

**Percentile queries** (`packages/api/src/wire/definition.ts`'s `aggregation` enum,
`packages/api/src/query/model.ts`'s `custom` variant of `MetricQuery`, its wire encoding in
`packages/api/src/query/wire.ts`, the explorer's search schema in `packages/api/src/query/search.ts`,
and the fake's `packages/testing/src/fake/metrics/custom.ts`). Defined by EP-23: a `custom` query
may carry `aggregation: "percentile"`, a numeric `property` and a `quantile` strictly between 0
and 1 (`quantile?: number`, sent as the `quantile` URL parameter), and a saved simple
definition may carry `quantile?: number | null`; a whole-range percentile is `timeGrain: "none"`.
EP-23 exports `QUANTILE_PRESETS`, `percentileLabel` (0.75 → `p75`) and `isPercentileQuery` from
`@kansoku-ui/api`, and adds `quantile` to the explorer's `metricVariantSchema` in
`apps/web/src/features/explore/composition.ts`. The fake rejects a percentile without
a property or quantile, a quantile on any other aggregation, and a percentile on either side of a
ratio, with kansoku's `invalid_metric` problem. EP-25 consumes these unchanged; if EP-25 finds it
needs something more (realistic vital values per `prop:metric`), it extends EP-23's percentile
path in the fake's `custom.ts` and the vocabulary, not the query model. The representative check
is EP-23's own: an explorer tab asking for p75 of a numeric property draws a line from the fake.

**The Health tab and its composition** (`apps/web/src/routes/_shell/reports/health.tsx`,
`apps/web/src/features/reports/health-tab.tsx`, `prefetchHealth(queryClient, connectionId, report)`
and the array `HEALTH_FIGURES` in `apps/web/src/features/reports/health/prefetch.ts`, `REPORT_TABS`
in `apps/web/src/features/reports/reports-layout.tsx`, `REPORT_TAB_IDS` and `TAB_PATHS` in
`apps/web/src/features/reports/segment.ts`, and `links.reportsHealth`). Defined by EP-24 M1; the
route loader calls `prefetchHealth`. EP-25 renders one `VitalsSection`
(`apps/web/src/features/reports/health/vitals-section.tsx`) in `HealthTab` after EP-24's
`ErrorReport`, and appends `VITAL_FIGURES` to `HEALTH_FIGURES`; it does not edit the route file.

**Report figures and breakdowns** (`ReportFigure` in `apps/web/src/features/reports/figures.ts`,
`BreakdownColumn`/`BreakdownView`/`Breakdown` in `apps/web/src/features/reports/breakdowns.ts`,
`HeadlineStrip`, `BreakdownPanel`). Defined by MasterPlan 3's EP-18 and used unchanged where they
fit. Health figures live in new files, `apps/web/src/features/reports/health/errors.ts` (EP-24)
and `apps/web/src/features/reports/health/vitals.ts` (EP-25), so the two plans do not edit the
same list. A breakdown whose dimension is not a report dimension (`prop:message`, `prop:type`)
has no row link; `BreakdownPanel` already leaves such rows unlinked. Both plans' figures count
through `/metrics/custom` and add `NOT_BOT` (the `is_bot:eq:false` filter group, exported from
`health/errors.ts` by EP-24), so errors and vitals exclude bots the same way. Slowest-pages
columns ask for `timeGrain: "none"` directly rather than `breakdowns.ts`'s monthly `grouped`
helper, because a percentile cannot be rebuilt from monthly buckets.

**Value kinds** (`ValueKind` and `formatValue` in `packages/charts/src/format.ts`). EP-25 adds
`milliseconds` (and, if a plain decimal is needed for CLS, `decimal`); EP-24 needs only `count`
and `ratio`. The rating (good, needs improvement, poor) is shown as words in the tile caption, so
`RankedTable` and the stat tile gain no colour tone. No other plan changes these types.

**The fake's diagnostic vocabulary** (`VOCABULARY` in `packages/testing/src/fake/metrics/shared.ts`).
EP-24 adds `prop:message`, `prop:type` and `prop:handled` values for `client_error`, and
`DIAGNOSTICS_SINCE` with `diagnosticEventsOf(query)`: error and vital answers are zero before
2026-01-01, which gives both plans an honest empty period to test their empty states. EP-25 adds
`prop:metric` (the five vital names), per-vital percentile values that cross each vital's
thresholds, and two routes with fewer than five samples so the slowest-pages cut-off shows. The fake's event catalog `packages/testing/contracts/events.json` is already kansoku's
catalog version 5 with both contracts; neither plan edits it by hand.

**The engagement warning** (on the Web and Marketing tabs and segment pages, near bounce rate and
session length). Owned by EP-24, including its removal under IR-13. It is detected with two cached,
unfiltered whole-range `/metrics/custom` counts of `client_error` and `web_vital`, for the period and
the period before. EP-25 does not touch it.

Cross-plan decisions likely to deserve ADR records: how percentiles are shown and never combined
(EP-23); the Health tab's exclusions (404 pages, replay signals), which belong in ADR-7's list of
what the UI does not do (EP-24, or the distillation pass).


## Progress

2026-11-08: EP-23, EP-24 and EP-25 are Complete (kansoku-ui `ef63d13`..`251de1b`). The
Health tab shows the error report and Core Web Vitals; the explorer and saved definitions ask
for percentiles. EP-24's request-gated milestones are done too: kansoku delivered IR-13
(`4875fcc`), so the engagement notice was removed, and IR-14 (`cb4ea4a`, `20a7223`), so the tab
shows "Sessions with an error". The release gate below passed on 2026-11-08; the initiative is
complete.

Release gate, after EP-23 to EP-25 are Complete:

- [x] A session against a real kansoku (see `apps/web/e2e/real/session.spec.ts` and
  `docs/plans/10-package-the-application-for-deployment.md`) seeded with `client_error` and
  `web_vital` events through `POST /v1/batch` opens the Health tab and an explorer tab with a p75
  query; the screenshots are read in both themes, and the error count, affected people, one
  vital's p75 and the top slowest page agree with the recipes in
  `../kansoku/docs/guides/send-events.md` run with `curl` for the same period. Passed 2026-11-08
  on a disposable kansoku at `20a7223` with migration 0026 applied, seeded through `POST /v1/batch`
  with 60 days of sessions, errors and vitals plus sessions marked as bots, reading kansoku-ui at
  `97a9fe0`. For Oct 9 to Nov 7 the tab, the `curl` recipes and the seed's own totals all agree:
  221 errors; 79 people; 123 of 964 sessions with an error; LCP p75 2,895 ms from 1,384 samples;
  slowest page `/checkout` at 4,769.25 ms from 275 samples. The explorer's p75 reads 2,895.
  The 30 bot sessions are excluded (`includeBots=true` gives 153) and their error label never
  appears. Bounce rate is 0.5332, the seed's share of one-page sessions, so diagnostics do not
  count as engagement (IR-13). A channel filter, a page filter and the tile's explorer link are
  accepted by the real service. Screenshots of the tab and the explorer were read in both themes.
  Only the Health and p75 steps of `apps/web/e2e/real/session.spec.ts` were run.


## Surprises & Discoveries

- 2026-11-08 (planning): kansoku's bounce rule counts `client_error` and `web_vital` as engagement
  (`../kansoku/docs/guides/query-metrics.md`, `measure=bounce_rate`; kansoku ADR-7). A site that
  enables kansoku-js's vital capture would see its bounce rate collapse on the Web tab built by
  MasterPlan 3. Filed as IR-13; EP-24 warns until it lands.
- 2026-11-08 (EP-24 M4): kansoku delivered IR-13 the same day (`4875fcc`, its plan 65), with a
  fenced rebuild of every retained session, so the warning was deleted rather than narrowed to a
  cut-over date. The registry note that plans 65 and 66 had not started was stale for 65 when
  written; check a request's `status` and its plan's Progress, not only the plan list.
- 2026-11-08 (EP-24): kansoku's `is_bot` is Boolean and rejects a string operand, so the shared
  `NOT_BOT` filter is `value: false`; EP-25's vital queries inherit it.
- 2026-11-08 (EP-24, EP-25): the fake's custom route grew two diagnostic paths beside EP-23's
  percentile one: `rarePoints` (every `client_error` count from one daily series, people a share of
  errors) and per-vital ranges inside `percentilePoints`, with `DIAGNOSTICS_SINCE` emptying both
  before 2026-01-01 and `seriesPoints`' new `absentWhenEmpty` giving percentiles no point without
  data. The three plans met there without conflict because EP-23 owned the percentile hook.
- 2026-11-08: `e2e/reports/segment.spec.ts`'s "a page row opens a page segment" depends on the
  date: `/pricing` falls out of the Web tab's top eight pages for the default period on
  2026-11-08. It fails with or without this initiative's changes; it is MasterPlan 3's test.
- 2026-11-08 (planning): MasterPlan 3's ADR context names kansoku ADR-13 as "server enrichment and
  first-touch acquisition" and ADR-12 as "whole retained web sessions"; in kansoku it is the other
  way round (`../kansoku/docs/adr/0012-server-enrichment-and-first-touch-web-acquisition.md`,
  `0013-whole-retained-replay-safe-web-sessions.md`). This MasterPlan cites them correctly.


## Decision Log

- Decision: Create a new MasterPlan for the Health tab instead of adding a child to MasterPlan 3.
  Rationale: MasterPlan 3 is complete apart from its release gate; this work has two new kansoku
  requests, its own gate and its own intention (`intention_01m6wbcbmee7f8jj69g45ymgnn`). MasterPlan 3
  records the hand-over.
  Date: 2026-11-08
- Decision: File IR-13 (diagnostic events are not engagement) and IR-14 (sessions that contain an
  event) and adopt each as a gated milestone in EP-24.
  Rationale: chosen by the owner on 2026-11-08. Without IR-13 the Health tab's data makes the Web
  tab's bounce rate wrong; without IR-14 "Sessions with an error" has no honest answer, and the
  share of visitors affected stands in for it.
  Date: 2026-11-08
- Decision: Keep the exclusions MasterPlan 3 made for this tab (404 pages, replay-derived signals,
  agent prompts), now that the error and vital parts are possible.
  Rationale: kansoku still has no page title, HTTP status or replay, and ADR-7 still excludes agent
  features; the owner's 2026-11-05 decision stands.
  Date: 2026-11-08

- Decision: Count every error and vital figure through `/metrics/custom`, and exclude bots in all
  of them with one shared filter group (`NOT_BOT`).
  Rationale: found while drafting EP-24. Only the custom route (with page-views and users) accepts
  the `session:` dimensions report source filters need, and kansoku's site-health recipes advise
  `is_bot:eq:false` for a consistent bot policy across counts and people.
  Date: 2026-11-08

## Outcomes & Retrospective

Complete, 2026-11-08. The release gate passed, and both request-gated milestones landed the same
day, after kansoku `4875fcc`, `cb4ea4a` and `20a7223`. All three child
plans were implemented in one session in dependency order (EP-23, then EP-24 M1 to M3, then
EP-25). The decomposition held: EP-25 used EP-23's `percentileLabel` and fake hook and EP-24's
`HealthTab`, `HEALTH_FIGURES`, `NOT_BOT` and `DIAGNOSTICS_SINCE` without changing them. Durable
context went to ADR-11 (percentiles are kansoku's exact answers and are never combined) and ADR-7
(percentiles no longer excluded; the Health tab's exclusions), and ADR-9 (one bot rule per route
kind, and error counts on the route that honours a source). No friction entries were recorded
under any child, so none recur.
