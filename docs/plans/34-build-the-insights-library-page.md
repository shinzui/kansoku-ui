---
id: 34
slug: build-the-insights-library-page
title: "Build the Insights library page"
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
      at: 2026-11-13T05:17:05Z
      mode: "implement"
      note: "Implemented M1 to M3 against the fake"
---

# Build the Insights library page

This ExecPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.
Record friction met while implementing in the friction-log bundle as it occurs (see FRICTION.md).


## Purpose / Big Picture

After this plan, kansoku-ui has an **Insights** page at `/insights`, reached from a new rail entry.
It lists every saved analysis of the active connection's kansoku account as a card. Each card
shows its kind (Trends, Funnel or Retention), when it was last updated, its name and description,
and a small live preview: a headline number with a sparkline for a trend, the overall conversion
with one bar per step for a funnel, and the share of people back after a period with a retention
curve. A search box filters by name and description, and a segmented control filters by kind.
A "New analysis" menu opens a new, empty trend, funnel or retention tab. Clicking a card opens the
analysis in the Explorer. A card's menu renames, duplicates or deletes it. An empty library offers
"Add starter analyses", which saves daily, weekly and monthly active users, page views and a
retention analysis in one click.

To see it: run the fake kansoku and the UI, open `http://localhost:3000/insights`, press "Add
starter analyses", and five cards appear with previews drawn from the fake's data. Type "active"
in the search box to keep the three active-user cards, then pick "Retention" to see only the
retention card.

The page is modelled on the Insights page of an open-source analytics product, which the owner
shared as screenshots on 2026-11-12. That product's "Ask your coding agent" prompt is
deliberately left out ([ADR-14](../adr/0014-saved-analyses-are-a-kansoku-resource-opened-as-tabs.md)).


## Progress

- [x] M1: `/insights` lists saved analyses as cards (kind, updated time, name, description), with
  search, kind filter, the rail entry, the "New analysis" menu, loading, error, empty and
  "unavailable" states; browser tests pass against the fake. Done 2026-11-12:
  `apps/web/e2e/insights/library.spec.ts` 5 passed; `e2e/shell/layout.spec.ts` has `/insights`
  and `/insights/abc` rows; `filter.test.ts` passes.
- [x] M2: Cards show live previews, fetched only when on screen, through a compact preview chart
  owned by `@kansoku-ui/charts`; unit tests for the preview reductions and a visual check in both
  themes pass. Done 2026-11-12: `PreviewChart` in `packages/charts/src/preview-chart.tsx`, gallery
  scenarios `preview-spark`, `preview-steps`, `preview-curve` with snapshots in
  `apps/web/e2e/charts/preview.spec.ts-snapshots/`; `preview.test.ts` 8 passed. Screenshots of
  `/insights` with the five starters read in light and dark at 1440px and at 390px: cards line up,
  previews legible, no overflow.
- [x] M3: Card actions (rename and describe, duplicate, delete) and "Add starter analyses" work,
  including revision conflicts; browser tests pass. Done 2026-11-12:
  `apps/web/e2e/insights/actions.spec.ts` 5 passed; `starters.test.ts` round-trips every starter.


## Surprises & Discoveries

- Viewport breakpoints made the grid four columns at 1440px even though the rail and the options
  panel leave the page about 1,000px, so "Updated just now" wrapped. The grid now uses container
  queries (`@container` on the page, `@xl:`/`@4xl:`/`@6xl:` columns).
- At 390px the shell's options panel opens over the page by default (its cookie default is
  `open: true` at every width). That is the shell's behaviour on every page, not this one's; the
  phone-width screenshot closed it through the `kansoku-ui.right-sidebar` cookie.
- The charts package already had every reduction the previews need (`toFunnelSteps`,
  `toRetentionMatrix`, `pooledCurve`, `toSeries`), and the API package has `reductionOf`, so
  `preview.ts` reuses them rather than reading the tab components.


## Decision Log

- Decision: Search and the kind filter run in the browser over the whole list (at most 1,000
  analyses, kansoku's limit), not as kansoku queries.
  Rationale: kansoku's IR-19 offers a kind filter but no search, and the library is small. One
  cached list keeps typing instant and the two filters consistent.
  Date: 2026-11-12

- Decision: A preview headline is exact or says what it is. Count measures use a whole-range
  query where the route accepts one. Unique-user, rate, ratio and percentile measures show the
  latest bucket's value with its date. Daily values are never summed into a period figure.
  Rationale: summing daily unique users overstates the number of people.
  [ADR-11](../adr/0011-percentiles-are-kansokus-exact-answers-and-are-never-combined.md) forbids
  combining percentiles, and ADR-9 weights rates by sessions; a preview must not undo either.
  Date: 2026-11-12

- Decision: A trend's whole-range headline is captioned with the range ("Page views, last 30
  days"), the latest-bucket one with its date ("Users on 12 Nov"); a grouped total shows the
  largest group. A funnel's caption is "converted over N steps"; retention's is "back after N
  days" at the first offset of at least 7.
  Rationale: a card has no other place that says what period its number covers.
  Date: 2026-11-12

- Decision: The page composes its parts through props (`renderCard`, `empty`) and
  `insights-library.tsx` wires previews, actions and starters into it.
  Rationale: each milestone added a part without editing the page's list logic, and the page can
  be rendered without previews.
  Date: 2026-11-12


## Outcomes & Retrospective

Completed 2026-11-12. `/insights` lists the account's saved analyses as cards with live previews,
filters them by text and kind in the browser, opens a card through `/insights/<id>`, offers
"New analysis", renames, duplicates and deletes with revision checks, and adds starter analyses
to an empty library. Composition kept the page small: `InsightsPage` takes `renderCard` and
`empty`, and `InsightsLibrary` supplies the preview, the actions and the starter button.

What remains for the initiative is outside this plan: a real kansoku with IR-19 (plan 33's M4)
and the release gate. EP-36 may later replace the retention preview's reduction with its summary
reduction (see the MasterPlan's integration points).


## Context and Orientation

kansoku is the analytics backend; kansoku-ui (this repository) is its web UI, a TanStack Start
application in `apps/web` with shared packages in `packages/`. A **connection** is a configured
kansoku server and service token, chosen in the footer; `useConnection()` in
`apps/web/src/lib/connection.tsx` gives the active one. A **saved analysis** is a named trend,
funnel or retention analysis that kansoku stores for the account. Its body is a document that
kansoku-ui encodes and decodes itself.

This plan builds on `docs/plans/33-store-saved-analyses-through-the-server-boundary-and-open-them-as-tabs.md`,
whose Milestones 1 to 3 must be accepted first. That plan provides:

- wire types `SavedAnalysis`, `AnalysisKind` (`"trends" | "funnel" | "retention"`) and
  `ANALYSIS_LIMITS` from `@kansoku-ui/api`, and `isAnalysesUnavailable(error)`, which is true when
  the connection's kansoku has no saved-analysis resource;
- in `apps/web/src/lib/queries.ts`: `allAnalysesQuery(connectionId)` (the whole list, newest update
  first), `useCreateAnalysis`, `useReplaceAnalysis` (takes the revision last read) and
  `useDeleteAnalysis` (likewise). A stale revision fails with a `KansokuError` of status 409;
- in `apps/web/src/features/insights/document.ts`: `decodeAnalysis(saved, today)` → the tab kind
  and full tab state (with dates resolved), or a reason it cannot be read; `encodeAnalysis(...)`;
- the route `/insights/$id` (`apps/web/src/routes/_shell/insights/$id.tsx`), which opens a saved
  analysis as an Explorer tab, and `links.insights()` and `links.insight(id)` in
  `apps/web/src/lib/links.ts`;
- `apps/web/e2e/insights/fixtures.ts` with `createAnalysis(page, input)`, which seeds the fake.

Other code this plan uses:

- The rail is driven by `sections` in `apps/web/src/shell/navigation.ts` (a `SectionId` union, a
  title, an `href` and a lucide icon), and `sectionForPathname` picks the active section by `href`
  prefix. `apps/web/e2e/shell/layout.spec.ts` lists every route with its page title and section.
- Tabs: `openTab(kind, state?, title?)` in `apps/web/src/shell/tabs/store.ts` opens a tab and
  returns its ID; `getTabKind(kind)` in `apps/web/src/shell/tabs/registry.ts` gives a kind's
  `label`, `icon` and `createDefault()`. Trend analyses open as `metric` tabs. The metric kind's
  icon is in `apps/web/src/features/explore/register.ts`, and the funnel and retention icons
  (`FilterIcon`, `RepeatIcon`) are in `apps/web/src/features/analyses/register.ts`. Use the same
  icons on cards and in the menu so a kind looks the same everywhere.
- A list page to copy for structure, loading and error handling:
  `apps/web/src/features/definitions/definitions-page.tsx` and its route
  `apps/web/src/routes/_shell/saved-metrics/index.tsx`. `formatRelativeTime` in
  `apps/web/src/lib/format.ts` renders "1 min ago".
- Components come only from `@kansoku-ui/ui` (`packages/ui/src/components/`, React Aria based):
  `card`, `badge`, `button`, `dropdown-menu`, `dialog`, `alert-dialog`, `input-group`,
  `toggle-group`, `tooltip`, `skeleton`, `empty` and `sonner` (toasts) are already there. A
  missing primitive is added to that package, never written inside a screen, per
  [ADR-6](../adr/0006-one-component-package-on-react-aria-with-paper-mono.md).
- Charts: [ADR-3](../adr/0003-metricchart-is-the-single-chart-boundary.md) says screens never
  author chart definitions; `@kansoku-ui/charts` owns them. `StatTile` in
  `packages/charts/src/stat-tile.tsx` already draws a headline with a guide-less sparkline, and
  `headlineOf` reduces a result. The new preview chart belongs in that package.
- Metric queries run through `metricQuery(connectionId, query)` in `apps/web/src/lib/queries.ts`,
  the same cache the Explorer uses, from a `MetricQuery` (`fromSearch` in
  `packages/api/src/query/search.ts` converts a tab's search form). `acceptsWholeRange(query)` in
  `packages/api/src/query/model.ts` says whether `timeGrain: "none"` (one value for the whole range)
  is accepted.
- Key events: conversion goals are saved ratio metrics named `key:conversion:<event>`
  ([ADR-10](../adr/0010-key-events-are-kansoku-saved-ratio-metrics.md)); `parseKeyEvent` in
  `apps/web/src/features/reports/key-events/convention.ts` reads them from `allDefinitionsQuery`.

[ADR-14](../adr/0014-saved-analyses-are-a-kansoku-resource-opened-as-tabs.md) governs the feature.
kansoku stores the library and opening an analysis makes an ordinary tab. Starter analyses are
created only when someone presses the button. A kansoku without the resource shows that saved
analyses are unavailable. [ADR-7](../adr/0007-what-the-ui-deliberately-does-not-do.md) still
excludes dashboards, so cards are not arranged, resized or pinned.


## Plan of Work


### Milestone 1: the library page

Add `insights` to `SectionId` and `sections` in `apps/web/src/shell/navigation.ts`, titled
"Insights", `href: "/insights"`, with lucide's `Lightbulb` icon, placed after Reports and before
Explore. `/insights/$id` (plan 33) then belongs to it too. Add rows for `/insights` and
`/insights/<id>` to `apps/web/e2e/shell/layout.spec.ts`, following that file's convention.

Create the route `apps/web/src/routes/_shell/insights/index.tsx` with a search schema of
`q` (string, optional) and `kind` (`AnalysisKind`, optional), rendering `InsightsPage` from
`apps/web/src/features/insights/insights-page.tsx`.

The page header has the title "Insights", one line of description ("Saved analyses everyone using
this kansoku account can reopen."), and the "New analysis" button. The button opens a menu of
three items, each with its kind icon, a label and a one-line blurb:

```text
Trends     Counts, unique users or sums of any event over time.
Funnel     How many people complete a sequence of steps.
Retention  How many people come back after their first visit.
```

Choosing one calls `openTab(tabKind)` (`metric`, `funnel` or `retention`) and navigates to
`links.explore(id)`. The new tab is not linked to any saved analysis; saving it is plan 35's job.

Below the header are a search field and a kind toggle (All, Trends, Funnel, Retention), both
mirrored in the URL. The grid holds cards, newest update first, three to five per row depending
on width and one per row on a phone. `filterAnalyses(list, { q, kind })` in
`apps/web/src/features/insights/filter.ts` matches `q` case-insensitively against name and
description, and should have unit tests. A card (`analysis-card.tsx`) is a link to
`links.insight(id)`. It shows the kind badge with its icon, "Updated <relative time>", the name,
and the description clamped to two lines. A divider separates them from the preview area, which M2
fills; in M1 it is a fixed-height placeholder so the layout does not shift.

States: a skeleton grid while loading; `ErrorState` from `@kansoku-ui/charts` on failure. When
`isAnalysesUnavailable(error)`, a notice reads "Saved analyses need a kansoku with the
saved-analysis resource. You can still open new analyses." and "New analysis" stays enabled. An
empty library shows "No saved analyses yet" with the starter button (wired in M3; disabled with a
tooltip until then). When filters match nothing, "No analyses match", with a button that clears
the filters.

Acceptance (`apps/web/e2e/insights/library.spec.ts`, seeding with `createAnalysis`): three
seeded analyses of different kinds appear in updated order with the right badges. Search and the
kind toggle filter them and survive a reload. A card click lands on `/explore/<tabId>`. "New
analysis → Funnel" opens a funnel tab. The rail highlights Insights on `/insights`. The
unavailable notice appears after `POST /__fake/absent` with `{"routes":["/analyses"]}`.


### Milestone 2: live previews

Add a compact chart to `@kansoku-ui/charts`, for example `PreviewChart` in
`packages/charts/src/preview-chart.tsx`, exported from `packages/charts/src/index.ts`. It takes a
`MetricResult` and a `preview` form: `"spark"` (one line with a soft area, the first series only),
`"steps"` (one bar per funnel step, the first bar full width), or `"curve"` (one line from 100%
down over retention offsets). It draws no axes, guides, legend or keyboard focus, uses the theme
palette like every other chart, has a fixed height (about 56px), and has an accessible label
supplied by the caller. Reuse the `defineChart` setup in `StatTile` rather than inventing a second
way to draw. Add it to the chart gallery at `/dev/charts` (`apps/web/src/routes/dev/charts.tsx`) so
it gets a visual snapshot like the other kinds (`apps/web/e2e/charts/gallery.spec.ts`).

In `apps/web/src/features/insights/preview.ts`, write `previewOf(saved, today)`. It decodes the
analysis with `decodeAnalysis` and returns the queries to run and a function from their results to
`{ headline, caption, chart }`, or `{ unavailable: reason }`:

- **Trends** (a metric tab): run the tab's query, or its first answer if it combines several.
  For a count-like measure (`count`, `sum`, page views, sessions count) whose query
  `acceptsWholeRange`, also run the same query with `timeGrain: "none"` and use that single value
  as the headline. Otherwise the headline is the last bucket's value, captioned with its date (for
  example "on 11 Nov"). The caption names the measure and, when grouped, the largest group, as in
  "Signups · free". The chart is `spark` of the bucketed result.
- **Funnel**: the headline is the last step's count over the first step's, as a percentage,
  captioned "converted". The chart is `steps`. Read the step order the way
  `apps/web/src/features/analyses/funnel/funnel-tab.tsx` does, and do not duplicate its reduction
  if it can be exported.
- **Retention**: the headline is the share of the cohort retained at the first offset of at least
  7 (or the first offset, if none is that large), weighted by cohort size over all cohorts in the
  range, captioned "back after N days" (or weeks for a weekly grain). The chart is `curve` of that
  weighted share at each offset. Use the reduction the retention tab already uses for its
  "average" curve if one exists (`apps/web/src/features/analyses/retention/retention-tab.tsx`).

A card fetches its preview only once it is near the viewport (an `IntersectionObserver` with a
margin of one card height) and keeps it cached by query key. A card whose preview fails shows
"Preview unavailable" and stays clickable. A decode failure shows the reason. Format numbers with
`formatValue` from `@kansoku-ui/charts`.

Acceptance: `apps/web/src/features/insights/preview.test.ts` covers each kind's reduction with
fixed results: the whole-range headline for a count, the last-bucket headline for unique users,
funnel conversion with a zero first step, and weighted retention over two cohorts of different
sizes. The gallery snapshot for `PreviewChart` passes. Read screenshots of `/insights` with
starter analyses, in light and dark themes, and confirm that the cards line up, the previews are
legible, and nothing overflows at 390px wide.
[ADR-5](../adr/0005-a-fake-kansoku-is-the-default-backend-and-a-real-one-gates-releases.md) says
browser tests alone do not prove a screen looks right.


### Milestone 3: card actions and starter analyses

Each card has a "More actions" menu button (it must not trigger the card's link):

- **Rename** opens a dialog with name and description fields, bounded by `ANALYSIS_LIMITS`. It
  saves with `useReplaceAnalysis(id, { ...envelope, name, description }, revision)`, keeping the
  document unchanged.
- **Duplicate** creates a copy named "Copy of <name>" (truncated to the limit) with the same
  document.
- **Delete** opens a confirmation `AlertDialog` (never the browser's `confirm`) and
  deletes with the card's revision.

A 409 from rename or delete means someone changed the analysis since the list was read. Show
"This analysis changed since you opened the menu", refresh the list, and leave the dialog open with
the new values. A 404 means it was deleted: say so and refresh. If a tab is linked to an analysis
that is deleted here, unlink it with `unlinkTab(findLinkedTab(connectionId, id))` from plan 33's
store API, so the tab stays open as an ordinary unsaved tab.

"Add starter analyses" (`apps/web/src/features/insights/starters.ts`) builds these with
`encodeAnalysis`, all over `last-30-days`:

```text
Daily active users     trends     users route, day grain
Weekly active users    trends     users route, window rolling7, day grain
Monthly active users   trends     users route, window rolling30, day grain
Page views             trends     page-views route, day grain
New visitor retention  retention  retention route, day grain, days [1, 7, 14, 30]
```

When the account has conversion goals, it also adds one funnel per goal, up to two, named "Visit to
<event>", with steps `page_view` and the goal's event. It creates them one after another,
disables the button while running, shows progress ("Adding 3 of 5"), and on a failure stops and
reports which were added. The button is offered only when the library is empty, so a second press
cannot duplicate them. Each starter state must parse with its tab kind's schema; a unit test
asserts that every starter round-trips through `encodeAnalysis` and `decodeAnalysis`.

Acceptance (`apps/web/e2e/insights/actions.spec.ts`): rename changes the card. Duplicate adds a
card. Delete removes it after confirmation. A rename after the fake's analysis was replaced
directly (through `page.request`) shows the conflict message. The starter button on an empty
library produces five cards; with a seeded `key:conversion:signup` definition it produces six.


## Concrete Steps

From the repository root: `bun run fake` (fake kansoku on port 8090) and `bun run dev` (UI on
port 3000, with `KANSOKU_BASE_URL=http://127.0.0.1:8090` as the root `README.md` describes) for
manual checks. Tests:

```bash
bun run test
bun run check
cd apps/web && bun run test:e2e -- e2e/insights e2e/shell e2e/charts
```

Update gallery snapshots only for the new preview chart, and inspect the new images before
committing them:

```bash
cd apps/web && bun run test:e2e -- e2e/charts/gallery.spec.ts --update-snapshots
```


## Validation and Acceptance

Accepted when each milestone's tests pass, the full suites stay green, `bun run check` passes, and
screenshots of `/insights` in both themes and at phone width have been read and look right. The
behaviour to demonstrate: an empty library, "Add starter analyses", five cards with previews,
search, kind filter, opening a card into the Explorer, and renaming, duplicating and deleting a card.


## Idempotence and Recovery

The page only reads and writes through plan 33's helpers. The fake resets with
`POST /__fake/reset`. Starter creation stops at the first failure and reports what was added,
so a retry after deleting the partial set is safe. Snapshot updates are limited to the new chart.


## Interfaces and Dependencies

Hard prerequisite: Milestones 1 to 3 of
`docs/plans/33-store-saved-analyses-through-the-server-boundary-and-open-them-as-tabs.md`. This
plan does not need its gated Milestone 4.

This plan defines:

- `packages/charts/src/preview-chart.tsx`: `PreviewChart` (`preview: "spark" | "steps" | "curve"`).
- `apps/web/src/features/insights/`: `insights-page.tsx`, `analysis-card.tsx`, `filter.ts`
  (`filterAnalyses`), `preview.ts` (`previewOf`), `starters.ts` (`starterAnalyses`).
- `apps/web/src/routes/_shell/insights/index.tsx`, and the `insights` rail section.

`docs/plans/35-save-and-update-analyses-from-the-analysis-tabs.md` changes nothing here. Its saves
invalidate the analyses query keys, so this page refreshes on its own.
