---
id: 26
slug: show-today-s-partial-data-in-the-health-report
title: "Show today's partial data in the Health report"
kind: exec-plan
created_at: 2026-11-08T18:10:09Z
intention: "intention_01m6y5meeeesbsejzmywgm96x6"
provenance:
  created_by:
    model: "gpt-6.1-sol"
    harness: "codex-cli"
    at: 2026-11-08T18:10:09Z
  revisions:
    - model: "gpt-6.1-sol"
      harness: "codex-cli"
      at: 2026-11-08T18:20:34Z
      mode: "implement"
      note: "Implement partial Health ranges, comparison gating, and acceptance coverage"
---

# Show today's partial data in the Health report

This ExecPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.
Record friction met while implementing in the friction-log bundle as it occurs (see FRICTION.md).


## Purpose / Big Picture

An operator enabling browser diagnostics should be able to inspect errors and web vitals
already received today without waiting for midnight. On `/reports/health`, add **Today** and
an editable custom range that can include the current UTC day. Label such a range **In
progress**, explain when the UTC day ends, and withhold comparisons against complete periods.
Existing complete-day presets and their comparisons keep their meaning.

This implements [IR-1](../improvement-requests/show-todays-partial-data-in-the-health-report.md),
including its AC-1 through AC-5. It reads already-ingested data; live streaming, new polling,
SDK changes, backend changes, and production test-event injection are outside scope. This is
a standalone follow-up to the completed Health implementation, not another child of
`docs/masterplans/4-build-the-health-tab-of-the-reports-page.md`.


## Progress

- [x] M1 — 2026-11-08: Explicit Health policy resolves today-inclusive ranges for prefetch and
  rendering. Date/state tests and unchanged API bounds pass (64 tests), proving UTC boundaries,
  future-date limits, complete-day isolation, and omission of comparison prefetches.
- [x] M2 — 2026-11-08: Today and inclusive custom editing render current diagnostics with
  in-progress boundaries and no comparison queries or deltas. Controlled rendering covers
  cached priors, bot-only emptiness, filters, exact people/p75, errors, and sample thresholds.
  The three new fake-backed browser tests pass, including server HTML and navigation.
- [x] M3 — 2026-11-08: All 275 focused unit/integration tests and all 67 Reports browser tests
  pass, including controlled today-only human/bot data, filter/sample semantics, URL round trips,
  actual-router midnight reload, and complete-day navigation. `bun run check`, production build,
  `git diff --check`, and strict ADR/friction validation pass. ADR-12 records the policy.
  Partial, empty, and complete screenshots were inspected in light/dark at 1440px and 390px,
  with additional calendar and scrolled vital views. The separate real-service release gate
  remains outstanding because no real connection is configured.


## Surprises & Discoveries

2026-11-08: A retained Reports parent reloads its loader in the background by default.
The actual-router midnight test initially read November 8 after navigating on November 9.
Using `shouldReload: true` and a blocking loader for the cheap parent date makes the
new date available when navigation commits; the test now passes without a background wait.
This keeps the parent header/control date aligned with child loader context.

2026-11-08: The existing segment browser test assumed `/pricing` was in the default ranked
page list. It timed out identically against baseline commit `846776f` with independently
installed frozen dependencies. The test now selects an existing row and verifies that exact
page, retaining its other assertions (FRIC-6 in `docs/friction-log/`).


## Decision Log

2026-11-08: Make period policy explicit and allow the current day only on the Health route.
Web, Marketing, and the shared segment page retain complete-day resolution. The segment page
shows Web and Marketing figures even when its return link says Health, so `tab=health` must
not make that page accept partial days. This preserves closed-day visitors and activity
metrics without mixing periods under one heading.

2026-11-08: Keep the default last 30 complete days and all existing presets unchanged. Today
writes concrete `from` and exclusive `to` dates to the existing URL fields. Custom Health
ranges use the same fields. Preserve those requested dates across tab and segment links;
complete-day destinations visibly explain any clamp or fallback and display their effective
range. Returning to Health restores the requested range. No second hidden Health date range
or relative-date URL token is needed.

2026-11-08: Disable comparisons for the entire partial range, including its completed earlier
days. Do not estimate an elapsed-time comparison from a date-only API. Previous-period
requests used only for comparison are omitted, and partial error empty states depend on the
current selection alone. Complete-day behavior remains available.

2026-11-08: Reload the authoritative parent date with every actual Reports route load and
publish it in blocking mode. Router-level midnight evidence showed that the default background
reload can leave yesterday's header date briefly beside a child loader using today's context.
This is a cheap date-only loader and adds no telemetry polling.


## Outcomes & Retrospective

Implemented Today and inclusive custom Health ranges, current-only partial-period rendering,
UTC notices, and explicit complete-day adjustments without rewriting requested URL dates.
The event-aware integration oracle proves current-day human diagnostics independently of the
normal fake's historical data. An actual router navigation test proves the parent date updates
at midnight; blocking the cheap date loader avoids a temporary stale header. ADR-12 records
this durable period and navigation policy. No dependency changes or relaxed API bounds were needed.

Acceptance evidence: the required focused command passes 15 files and 275 tests, and the full
Reports browser project passes 67 tests on the final unchanged application candidate. Static
checks pass with pre-existing lint warnings; the production build and whitespace check pass.
Strict OKF profile/log validation passes for 12 ADRs and seven friction entries. Visual evidence
is regenerated by `health-partial.spec.ts` under
`apps/web/test-results/health-partial-partial-emp-92912-visual-inspection-artifacts-reports/`:
partial, empty, and complete header/body captures in both themes at desktop/phone sizes,
plus scrolled vital/empty guidance and open-calendar captures. Phone inspection uses the
shell's existing collapsed options panel.

The real-service release gate is still outstanding: no Kansoku connection, base URL, token,
or connection file is configured in this session. Fake-backed evidence is not real-service
evidence; no production events were injected and no historical release gate was reopened.

[FRIC-6](../friction-log/6-date-dependent-segment-browser-test-assumes-a-ranked-page-is-visible.md)
was resolved by removing the reproduced date-dependent fixed-row assumption from the segment
test. [FRIC-7](../friction-log/7-baseline-browser-verification-needs-independent-dependency-directories.md)
was accepted: temporary baseline checkouts need an independent frozen dependency install
because Nitro's generated worker paths depend on the application root. No entries remain logged.


## Context and Orientation

The working directory for every command below is the repository root. This is a Bun
workspace with the web application in `apps/web`, typed analytics requests in `packages/api`,
and a deterministic fake analytics service in `packages/testing`. Browser requests go through
the application's server functions, not directly to the analytics service. Server prefetch
means loading query answers before generating HTML; hydration means the browser attaches
interactive behavior and reuses those cached answers.

A period is a half-open UTC date range `[from, to)`: `from` is included, `to` is the first
excluded date. On 2026-11-08, Today is `[2026-11-08, 2026-11-09)`. A complete day has already
ended at UTC midnight; a partial period includes today's unfinished day. A calendar range
picker normally shows an inclusive last day, so convert its selected end to the following
exclusive date exactly once. `apps/web/src/lib/format.ts` already displays exclusive ranges
as inclusive human-readable dates.

`apps/web/src/features/reports/search.ts` defines `Period`, URL validation, `resolvePeriod`,
and the default last 30 complete days. The resolver currently clamps every end to today,
computes an immediately preceding period of equal calendar length, and caps ranges at 366
days. `apps/web/src/features/reports/report-context.tsx` turns this into `ReportState` through
`resolveReport`; `prefetchFigures` fetches both periods for every headline figure.
`apps/web/src/routes/_shell/reports.tsx` obtains one UTC date for a route load and passes it
to child loaders and `ReportsLayout`. Keep that shared date authoritative so server and
browser queries have the same cache keys. The Health loader in
`apps/web/src/routes/_shell/reports/health.tsx` currently uses the same closed-day resolver
as other reports.

`apps/web/src/features/reports/reports-layout.tsx` owns the shared provider, header, period
notices, tab links, and sidebar explanation. It currently promises complete days and shows
`current vs previous` everywhere. `apps/web/src/features/reports/period-control.tsx` offers
five complete-day presets; an incoming custom range has a disabled display option, not an
editor. `apps/web/src/features/explore/date-range-control.tsx` demonstrates the local
`Input`, `Label`, `Popover`, and `RangeCalendar` components, but also controls explorer grain
and reads its own clock. Follow its UI conventions without embedding explorer-specific
behavior or a second clock in Reports.

The Health modules are under `apps/web/src/features/reports/health/`.
`errors.ts` defines four headline figures: Errors, People affected, Sessions with an error,
and Errors per person. It also defines error pages and top-error tables. `vitals.ts` defines
five web-vital tiles and the Slowest pages table. A vital is a browser performance
measurement; its p75 is the value at the 75th percentile of its samples. Whole-period p75
and unique people are separate whole-range requests, never sums or averages of daily values.
Slowest pages requires at least `MIN_PAGE_SAMPLES = 5` samples per page.

All current Health requests use `custom` or `sessions`, which have `closedDay: false` in
`packages/api/src/query/model.ts`. Errors and vital queries add Boolean `is_bot:eq:false`;
sessions already exclude sessions containing bot events. `scope.ts` applies report filters
and rewrites acquisition filters such as channel to `session:channel` on custom requests.
Page filters block session figures. Preserve these rules. Closed-day validation in
`packages/api/src/query/bounds.ts` and `packages/testing/src/fake/query.ts` remains required
for users, stickiness, lifecycle, and retention.

`apps/web/src/features/reports/headline-strip.tsx` fetches both periods and passes a previous
headline and comparison series to `StatTile`. `health/errors-chart.tsx` separately fetches a
previous total for its subtitle. `health/error-report.tsx` classifies empty states from both
periods; simply skipping previous requests would leave its existing state classifier loading
forever. `health/vitals-section.tsx` separately checks current-period sample counts.
`apps/web/src/features/reports/breakdown-panel.tsx` already queries the current range only
and builds segment links from the original search.

The shared segment route is `apps/web/src/routes/_shell/reports/segment.tsx`, with rendering
in `apps/web/src/features/reports/segment-page.tsx`. Its `tab` field controls the return link,
while its data remains Web/Marketing figures. `segment.ts` defines that search schema.
Partial Health row links therefore cross a genuine complete-day boundary, just like clicking
Web or Marketing. Header, loader, and body must all agree on the destination's effective range.

Relevant local ADRs were discovered by filenames and headings. [ADR-1](../adr/0001-the-start-server-is-the-only-kansoku-caller.md)
keeps tokens on the server and cache keys scoped by connection.
[ADR-5](../adr/0005-a-fake-kansoku-is-the-default-backend-and-a-real-one-gates-releases.md)
requires deterministic fake-backed automation, visual inspection, and a separate real-service
release gate. [ADR-8](../adr/0008-a-chart-may-combine-several-aggregate-answers.md) permits
joining bounded aggregate answers without inventing missing values.
[ADR-9](../adr/0009-report-filters-apply-only-where-kansoku-honours-them.md) defines filter
populations, bot exclusion, blocked figures, and exact ratios.
[ADR-11](../adr/0011-percentiles-are-kansokus-exact-answers-and-are-never-combined.md)
requires exact whole-range percentile answers and matching sample counts. [ADR-12](../adr/0012-only-health-reports-may-include-todays-unfinished-utc-day.md) now
records the partial-day policy, comparison gating, authoritative route date, and requested-date
navigation contract. Its stable handle was allocated with OKF and strict profile/log validation passes.

Upstream closed-day semantics are documented by
`mori://shinzui/kansoku/okf/adrs/concepts/ADR-14`, resolved with `mori path` during planning:
activity metrics reject unclosed observation windows. Mori discovery also located upstream
source at `mori://shinzui/kansoku/packages/kansoku-core`; its project-relative
`kansoku-core/src/Kansoku/Metrics/Query.hs` uses `runObserved` for users, retention,
stickiness, and lifecycle, while custom and sessions use their ordinary date-range path.
File-level source URIs are pending. This plan needs no dependency version change or upstream
workaround. Earlier UI plans 18, 24, and 25 are historical context, not prerequisites to
reimplement: their report, error, and vital modules are already present in the working tree.


## Plan of Work

### M1 — Resolve one effective period with an explicit policy


Extend `resolvePeriod` and `resolveReport` with an optional policy whose default is
`closed-days`, and opt only the Health route into `include-today`. Add `isPartial` and
`canCompare` to resolved state; retain the calculated `previous` range for compatibility,
but consumers must honor `canCompare`. Under the Health policy, the maximum exclusive end
is tomorrow. Clamp ends beyond that, with a visible notice; never query a future calendar
day. After clamping, reject an empty or future-only range into the existing default with an
accurate notice. Preserve strict date parsing and the 1-to-366-day range limit. A Health
range is partial exactly when its effective end is after today; a range ending at today is
complete. Defaults remain complete under either policy.

Use one pure route-to-policy helper, colocated with report state or search, for both
`ReportsLayout` and loaders. Match `/reports/health` exactly, including the existing trailing
slash normalization. Every segment route resolves closed days regardless of `tab=health`.
Update Health's loader to opt in explicitly; other loaders retain the safe default. Keep
the supplied UTC date from the parent route for all resolution. Recompute that date on the
next actual route load, refresh, or navigation after midnight; do not add a metric polling
loop. A bookmark stores dates, not a moving Today alias: after midnight yesterday's Today
becomes a complete custom range, and choosing Today on the refreshed page selects the new
day. Verify route reload behavior rather than assuming cached parent loader data changes.

Add resolver cases in `apps/web/src/features/reports/search.test.ts` and a focused
`apps/web/src/features/reports/report-context.test.tsx` for policy parity and prefetch.
At a fixed UTC date, resolve `[today, tomorrow)` as partial only for Health, preserve a
multi-day range ending tomorrow, and prove that the same inputs on closed-day routes clamp
or fall back with an explicit complete-day notice. Keep past-range outputs and grain
selection unchanged. M1 passes when those tests and the API's existing bound checks pass.

### M2 — Expose current-day Health data with accurate presentation


In `period-control.tsx`, add Today only for the Health policy and a Custom range popover
using existing UI components. Custom editing must let a reader pick a start and an inclusive
last day through today, validate the draft, and Apply once both dates form a valid range of
at most 366 days. Cancel leaves the URL unchanged. Convert the inclusive last day to the
exclusive `to`; label inputs and UTC semantics clearly, and disallow later dates. Reuse
the existing preset options and their complete-day ranges exactly. Keep filters and measure
when writing `from` and `to`. A custom URL and the editor must select the same dates.

Make `ReportsLayout` display the effective selected dates and an In progress label whenever
Health includes today. Explain that today's UTC day runs from 00:00 UTC to the next 00:00
UTC, data is incomplete, and period comparisons are unavailable until the period closes.
For a concrete Today selection on November 8, the boundary is November 9 at 00:00 UTC.
Suppress `vs previous` in the header and replace the sidebar's unconditional comparison
promise with state-aware copy. A clamped Health link must name the allowed end and 366-day
limit accurately. On Web, Marketing, or segment destinations, explain that complete days
are required: a spanning range ends at today's 00:00 UTC; Today alone has no complete day,
so it falls back to the last 30 complete days. Always show the actual resulting dates.

Keep raw requested dates in navigation links and in `ReportState.search`. This makes
Health → Web → Health, browser Back/Forward, reload, copied links, and Health row → segment
→ Back to Health predictable without hidden state. The closed-day destination shows its
own notice and resolved dates while retaining the request for the return trip. Audit
`reports-layout.tsx`, `breakdown-panel.tsx`, `segment.ts`, `segment-page.tsx`, and
`apps/web/src/lib/links.ts` for any helper that drops or rewrites these fields.

Teach `prefetchFigures` and `FigureTile` in `headline-strip.tsx` to omit previous queries
when `canCompare` is false. Omit the comparison series and pass no usable previous headline
to `StatTile`; cached previous answers must not leak back into partial tiles. Continue to
render current headlines, ratings, sample captions, and sparklines. Gate previous requests
and subtitle text in `health/errors-chart.tsx` too. Preserve complete-period behavior for
every existing consumer of the shared strip.

Give `errorReportState` and `ErrorReport` an explicit partial-period branch. With no current
errors, say “No errors reported so far in this period,” qualify active filters, and retain
capture guidance without claiming capture is disabled or that a full day was error-free.
Do not wait for or infer anything from a previous answer. Current errors must render even
when all prior days are empty. Update vital empty copy similarly, keeping no samples
distinct from a few samples. Slowest pages still omits pages below five samples; if there
are samples but no page qualifies, explain the threshold instead of implying capture is
off. Preserve request errors as errors rather than translating failed requests into an
empty instrumentation state.

All currently supported Health figures stay available in a partial range under their
existing filters; no current figure requires a substitute period. Include an assertion
that every query generated by `HEALTH_FIGURES` for the partial range targets a route that
accepts it. If implementation reveals a supported-server limitation, show that affected
figure as unavailable for the selected partial period with its reason, and record the
evidence; do not fetch an earlier range or weaken global bounds. M2 passes when component
tests render Today and multi-day partial ranges without deltas, complete ranges still show
comparisons, and a real fake-backed browser visit shows the new controls and copy.

### M3 — Prove date, data, and navigation behavior


Add `apps/web/src/features/reports/health/partial-period.test.tsx` for controlled-clock
integration tests and `apps/web/e2e/reports/health-partial.spec.ts` for browser behavior.
Use fixed UTC dates in the resolver and component tests; provide explicit `today` values
and fake the process clock only where code actually reads it. Restore clocks and caches
between cases. Browser-only clock overrides do not control server rendering. Run the
server-prefetch and component proof in the same controlled test process, with the server
function boundary `runMetric` returning wire-schema-validated fixture answers. Record the
actual query arguments, and use the real query builders, `metricQuery` cache keys,
`prefetchHealth`, providers, and rendering consumers. Do not stub the period resolver or
entire Health sections. Keep fixture helpers under the new test module or
`apps/web/src/features/reports/health/partial-period.fixtures.ts`.

Start with one representative Today path before expanding cases: fixture human errors and
vitals exist only on the controlled current day, all prior days are empty, Health prefetch
uses `[today, tomorrow)`, and rendering reuses that selected-period cache without asking
for an earlier range or a comparison. Assert visible current headlines, in-progress copy,
and absent comparisons. Then cover bot-only and mixed fixtures, active device/source/page
filters, repeated people across days, sample counts, exact whole-range p75, and four-versus-
five-sample page thresholds. A fixture oracle must honor event dates and bot/filter
selection so a missing `NOT_BOT` changes the result; returning a fixed nonzero number for
every query would not prove the behavior.

Use the existing fake service for browser navigation and server-rendered HTML coverage.
Its normal diagnostics begin at `DIAGNOSTICS_SINCE` in
`packages/testing/src/fake/metrics/shared.ts`; the normal fake does not model today-only
telemetry, so do not claim it proves that case. In the controlled tests, also exercise the
API client against `createFakeHandler` for a partial custom count, whole-range unique
count, whole-range vital percentile, and sessions-with-error query, and verify a closed-day
users request is rejected. This checks the real request serialization and validation path
independently of the rendering fixture. Keep `ROUTE_CAPABILITIES` and both bounds validators
unchanged.

Browser coverage selects Today through the UI, applies a multi-day custom range through
today, reloads it, follows Web and Marketing tabs and a Health row's segment link, returns,
and uses Back/Forward. Check URL dates, effective header dates, notices, filters, current
data, comparison absence or restoration, and no hydration errors. For browser tests using
the real server clock, derive dates from the server's current report load and retry the
setup if UTC midnight passes; fixed-clock component tests supply exact before/after-midnight
proof. Compare rendering at `2026-11-08T23:59:59Z` and `2026-11-09T00:00:01Z`: the old concrete
Today range becomes complete, a newly selected Today uses November 9–10, and a closed-day
destination never asks an activity metric for an unclosed day.

Run the required checks below and inspect screenshots of partial, empty, and complete
Health states in light and dark themes at desktop and phone widths. Record concise evidence
in Progress. Add a local ADR for the period policy and navigation contract, following
`agents/skills/exec-plan/ADR.md`; `docs/adr` is a profiled bundle declared in `mori.dhall`.
Discover the manifest with `mori show --full`, type-check its descriptor, allocate the
stable ADR handle with OKF, and maintain its update log. Do not reopen historical plans or
mark their release gates complete. At completion, triage any friction recorded under this
plan and fill Outcomes & Retrospective.


## Concrete Steps

Run commands from the repository root. `nix develop` provides the repository toolchain if
Bun, Node, or OKF are unavailable. Install the frozen dependencies and Chromium only if
the checkout has not already been prepared:

```bash
bun install --frozen-lockfile
bunx playwright install chromium
```

After M1, run the date/state tests together with the API query suite. The new state test
file is part of M1, so these commands must discover and pass its tests, not silently skip it:

```bash
bun run test apps/web/src/features/reports/search.test.ts apps/web/src/features/reports/report-context.test.tsx packages/api/src/query/query.test.ts
```

After the M2/M3 behavior is integrated, run the focused test directories, the complete
Reports browser project, static checks, and production build:

```bash
bun run test apps/web/src/features/reports packages/api/src/query packages/testing/src/fake/server.test.ts
bun run test:e2e --project=reports
bun run check
bun run build
git diff --check
```

Expected results are passing Vitest cases, passing Reports Playwright cases including
`health-partial.spec.ts`, no type/lint/format/whitespace errors, and a successful production
build. Preserve old complete-day assertions; changing them to allow absent comparisons
would weaken this feature's regression proof. If an existing browser test fails, establish
whether the unchanged baseline fails the same way and record the evidence separately from
the new acceptance. Historical plans mention date-dependent segment row ordering; the new
test must choose a row that actually exists instead of relying on a fixed rank.

Playwright starts its own fake and web servers using `apps/web/playwright.config.ts`. For
manual inspection, start these commands in two terminals from the root:

```bash
bun run fake
```

```bash
KANSOKU_BASE_URL=http://127.0.0.1:8090 KANSOKU_SERVICE_TOKEN=ksk_s_fake bun run dev
```

Open `http://localhost:3000/reports/health`, choose Today, then Custom and a range ending
today. Verify the outcomes below. Stop the servers you started after checking. Avoid
reusing a server pointed at another account when running fake-backed browser acceptance.

When creating the ADR during implementation, use the repository's existing profile:

```bash
mori show --full
dhall type --file docs/adr/profile.dhall
okf id list docs/adr --profile docs/adr/profile.dhall
okf id next docs/adr --profile docs/adr/profile.dhall ADR
okf log add --help
```

Use the handle returned by `okf id next`, follow an existing ADR's required metadata, and
add the new entry with the syntax reported by `okf log add --help`. After authoring it:

```bash
okf validate docs/adr --strict --profile docs/adr/profile.dhall --profile-enforce --log-enforce
```

The validator must exit successfully. Record the exact new ADR path and its decision
summary in this plan when the ADR exists.


## Validation and Acceptance

For AC-1, with `today = 2026-11-08`, Today requests exactly `from=2026-11-08` and
`to=2026-11-09`. A custom November 6–8 selection requests November 6–9. An incoming end
after November 9 is explicitly clamped to November 9; a future-only or malformed range
falls back with an accurate notice. The displayed range must describe the effective
request. The last 7/14/30/90 days and Last month retain their existing complete-day dates.

For AC-2, Today and every including-today range show In progress, UTC day boundaries, and
comparison-unavailable copy in the header and explanation. Empty partial data says “so
far,” retains opt-in guidance, and never establishes that instrumentation is off from an
empty period alone. Some samples below the Slowest pages threshold remain distinguishable
from no samples. Complete states continue to promise complete UTC days.

For AC-3, partial Health shows no ordinary delta, previous-period sparkline, `vs previous
period` label, or earlier-total chart subtitle, even if prior answers were cached before
navigation. The shared header contains no `vs` range. Current data does not wait for prior
data. A complete-day selection still displays its existing comparison when the previous
answer is available. Inspect request logs in tests as well as rendered text.

For AC-4, every current Health request has the same effective `from` and `to`, including
sample checks and breakdowns. Bot-only fixtures yield no eligible errors or samples; mixed
fixtures count only humans. Source filters retain their session-scoped custom form, page
filters still block Sessions with an error, people are distinct over the whole range,
session shares are ratios of counts, and p75 remains a direct whole-range answer. Pages
with four samples stay out of Slowest pages; pages with five qualify. Closed-day users,
retention, stickiness, and lifecycle remain rejected for partial observation windows.

For AC-5, fixed-clock tests prove both sides of UTC midnight and server-prefetch/render
parity. Reload and Back/Forward round-trip concrete dates and filters. Web, Marketing, and
segment navigation display an explicit closed-day adjustment with matching effective
queries; returning to Health restores the requested partial range. A segment's
`tab=health` does not relax its observation window. Server HTML already contains Today's
eligible Health headlines, and hydration neither changes the range nor emits errors.

ADR-5's real-service release gate remains separate from these automated checks. Before
shipping, inspect existing eligible current-day human diagnostics on a configured real
service, using read-only queries and screenshots, and verify dates, bot exclusion, and
partial copy. No production event injection is authorized or required. If no suitable real
service/data is available, record that release-validation limitation rather than treating
the fake as real-service evidence.


## Idempotence and Recovery

There is no data migration. Resolver, presentation, fixture, and documentation changes can
be repeated and tested locally. Canceling a custom edit leaves selection unchanged, and
choosing a complete preset returns to the existing behavior. Tests restore fake clocks,
query caches, and fixture state; existing `resetFake` handles shared fake resources.

Implement M1 before M2 so server and browser do not acquire different date rules. If they
disagree, compare the supplied UTC date, route policy, effective range, and normalized
query keys before investigating data availability. Never compensate by querying an earlier
period. On a genuine backend failure, retain the figure's error state. Revert only this
plan's changes if rollback is necessary; do not reset unrelated work or real telemetry.

Commits made during implementation use Conventional Commits and carry both trailers:

```text
ExecPlan: docs/plans/26-show-today-s-partial-data-in-the-health-report.md
Intention: intention_01m6y5meeeesbsejzmywgm96x6
```

Record later plan authorship with `agents/skills/exec-plan/record-provenance.ts` using the
implementer's verified runtime identity. Record implementation friction as it happens
with `agents/skills/exec-plan/record-friction.ts` and triage it before completion.


## Interfaces and Dependencies

Keep `ReportSearch`'s date serialization backward compatible: `from` and exclusive `to`
are ISO calendar dates, with existing filter and measure fields. Add a
`ReportPeriodPolicy = "closed-days" | "include-today"` type in
`apps/web/src/features/reports/search.ts`. The intended resolver boundary is:

```typescript
resolvePeriod(search, today, policy = "closed-days"): ResolvedPeriod
resolveReport(search, today, policy = "closed-days"): ReportState
```

`ResolvedPeriod` retains `current`, `previous`, and adjustment notices and adds Boolean
`isPartial` and `canCompare`. The default closed-day policy always produces complete,
comparable ranges. The include-today policy permits tomorrow only as the exclusive end;
`canCompare` is false for a partial effective range. Carry policy in `ReportState` so the
control and explanation can use the same rule. Use a shared pure pathname-to-policy helper
instead of duplicating Health detection in consumers. Notice metadata may be extended to
distinguish future clamps, maximum span, and a closed-day destination's adjustment.

The API's `MetricQuery`, route capabilities, date-bound validation, response wire schemas,
and service credentials do not change. `prefetchFigures`, shared headline rendering, and
Health-specific state consumers acquire comparison gating. Existing UI primitives provide
the custom editor. Use existing pinned dependencies; if an unfamiliar dependency API must
be researched, start with Mori source/document discovery rather than guessing. Verify
registry releases and upstream tags before any newly proposed version change.

No parent-plan dependency or coordination update is required. The request's origin is
`mori://tan/tan-ng-labs/plans/19-enable-browser-health-telemetry-across-labs-sdk-consumers`;
its rollout is background, not an implementation prerequisite or a target for modification.
