---
id: 13
slug: deepen-the-retention-views-with-cohort-sizes-segment-curves-and-a-day-n-trend
title: "Deepen the retention views with cohort sizes, segment curves, and a day-N trend"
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
      at: 2026-11-05T05:38:13Z
      mode: "implement"
      note: "Implemented EP-13"
---

# Deepen the retention views with cohort sizes, segment curves, and a day-N trend

This ExecPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.
Record friction met while implementing in the friction-log bundle as it occurs (see FRICTION.md).


## Purpose / Big Picture

Retention answers "of the people who first showed up on a given day, how many came back N
days later?". The Retention tab already draws kansoku's answer two ways: a matrix of cohort
day by day offset, and a set of curves. Both leave out what an analyst reads first. The
matrix shows every cohort's first column as "100%" and never says how many people that was,
and it has no line for all cohorts together. The curves draw one grey line per cohort day
and an unweighted mean, so a segmented query (retention by plan, or members of a saved
cohort against everyone else) cannot be compared. And nothing shows whether retention is
getting better: day-7 retention of last week's newcomers against the week before.

After this plan the matrix's first column is "Size" with each cohort's count, and its first
row is "All cohorts", the weighted retention across every cohort mature enough to count.
The curves view of a grouped query draws one coloured, weighted curve per segment with a
legend that toggles them. A third view, "Trend", puts the cohort day on the x-axis and
draws day-N retention as a line per offset, so a rising or falling line is the answer to
"is it improving?".

To see it: `bun run dev`, open Explore, add a Retention tab, run it, and switch between
Matrix, Curves, and Trend; add a grouping and look at Curves again.
`bun run test:e2e --project analyses` and `--project charts` pass.


## Progress

- [x] M1 — Matrix with sizes and an all-cohorts row: the first column shows counts under the
  header "Size", the first row is the weighted "All cohorts" row, and immature cells stay
  blank. Accepted when the new transform tests pass and the two retention-matrix screenshots
  have been read and updated.
- [x] M2 — Curves by segment: a grouped answer draws one weighted curve per segment with a
  toggling legend, an ungrouped answer keeps its per-cohort lines with a weighted mean, and
  the tab offers the choice. Accepted when `retention.spec.ts` covers the toggle and the new
  grouped screenshots have been read.
- [x] M3 — Trend: the kind `retention-trend` is registered, draws a line per offset over
  cohort days (or a line per segment for one chosen offset), and breaks where an offset is
  not yet observable. Accepted when its unit tests, its screenshots, and the Retention
  tab's spec pass.


## Surprises & Discoveries

- 2026-11-05: a grouped matrix was painted by hue, not intensity: a facet's child chart does not
  inherit the parent's `color`, so the ten levels fell through to the categorical palette. No
  assertion caught it; reading the new `retention.grouped` screenshot did. The child spec now names
  `intensityColor`.
- 2026-11-05: the fake gave every segment the same retention, so the segment curves drew as one
  line and could not be reviewed. It now scales a grouped answer per segment; an ungrouped answer's
  values are unchanged, so `retention.json` stayed byte-identical.
- 2026-11-05: the MasterPlan's release gate found the trend bridging a cohort day nobody first
  appeared on, because a real answer has no such cohort and the fake answers every day.
  `toRetentionTrend` now spans every calendar day, so the line breaks there.
- 2026-11-05: `retention as retention-curves` did not fail its baseline as the plan predicted. The
  weighted mean differs from the plain one by under the 1% pixel threshold on this fixture, so that
  baseline stays. `weightedCurve`'s unit tests carry the proof.


## Decision Log

- Decision: The summary across cohorts is weighted: for an offset, retained users summed
  over the cohorts that have that offset, divided by the sizes of those same cohorts.
  Rationale: An unweighted mean of ratios lets a cohort of three people count as much as a
  cohort of three thousand. Restricting both sums to cohorts where the offset is present
  keeps immature cohorts out of the denominator; kansoku omits immature offsets rather than
  reporting zero (`mori://shinzui/kansoku/okf/adrs/concepts/ADR-11`), and counting an
  omitted cell as zero would understate retention.
  Date: 2026-11-04

- Decision: The existing unweighted mean line in the curves view becomes the weighted one.
  Rationale: Two different "averages" for the same answer on two views would be a defect
  the day someone compares them. The screenshot baselines for the curves change on purpose.
  Date: 2026-11-04

- Decision: For a grouped answer the trend draws one line per segment for a single offset;
  for an ungrouped answer, one line per offset.
  Rationale: Segments times offsets is too many lines to read, and the question a grouped
  trend answers is "which segment retains better at day N over time".
  Date: 2026-11-04


## Outcomes & Retrospective

Complete on 2026-11-05. The matrix's first column is "Size" and its first row a weighted "All
cohorts"; for `retention.json` it reads 312 for 2026-07-01 and 46.2% at +1, and immature cells stay
blank. Grouped curves draw one toggling weighted line per segment, with "Lines" returning to the
grey cohort days. "Trend" draws day-N over cohort days, with Day 14 ending at 2026-07-16 and Day 1
at 2026-07-29, or one line per segment at the offset chosen in the tab.

The summary row's gap is one empty band rather than extra padding, because a band scale's padding
is uniform; it reads clearly at a cost of one row's height. Every new or changed screenshot was read
in both themes, and the reading found the grouped matrix's paint defect.


## Context and Orientation

**The repository.** A bun workspace: `apps/web` (a TanStack Start application),
`packages/api` (`@kansoku-ui/api`), `packages/charts` (`@kansoku-ui/charts`, every chart),
`packages/ui`, and `packages/testing` (a fake kansoku server and JSON fixtures). Run
commands from the repository root inside the Nix dev shell: `bun run check`, `bun run test`
(vitest; never a bare `bun test`), `bun run test:e2e` (Playwright; it starts the fake and
the app), `bun run dev`.

**Kansoku's retention answer.** `GET /metrics/retention` returns a `MetricResult`:
`{metric: "retention", points: [{bucket: null, group: {cohort: "2026-07-01", offset: "0"},
value: 312}, …]}`. In this answer `cohort` is a **cohort day**: the UTC day on which a group
of users was first active. It is unrelated to a *saved cohort*, which is a stored
definition. `offset` is a number of days after the cohort day, as text. `value` is a count
of users, never a rate: offset `"0"` is the cohort's size, and offset `"7"` is how many of
them were active seven days later (or, in mode `on_or_after`, at any time from then to the
largest requested offset). An offset that has not happened yet for a cohort day is
**immature**: kansoku leaves the point out. When the query groups by a dimension, each
point's `group` also has that dimension's key, and each distinct value is a **segment**.
Grouping by a saved cohort (`cohort:<uuid>`) yields the segments `in` and `out`. The query
(`MetricQuery` with `route: "retention"` in `packages/api/src/query/model.ts`) takes `days`
(up to 32 offsets from 1 to 365, default 1, 7, 14, 30), `mode`, `cohort` (`window` or
`lifetime`: how first activity is determined), `includeBots`, `aggregate`, and `groupBy`.

**The code today.** `packages/charts/src/transform/retention.ts` exports
`toRetentionMatrix(result)`, which returns one `RetentionMatrix` per segment (`group` is the
segment's label, `""` when ungrouped) with `cohorts`, `offsets`, `sizes` (by cohort day),
and `cells` (`{cohort, offset, value, ratio, point}`, where `ratio` is `value / size` and
both are `null` for an immature cell). `packages/charts/src/definitions/analysis.ts` has
`retentionMatrixDefinition(result, width, height, counts)` (a grid of `cell` marks painted
in ten intensity levels by ratio, with text labels when cells are large enough, and one
small grid per segment when grouped), `retentionMatrixHeight`, and
`retentionCurvesDefinition(result)` (a grey line per cohort day and a thick line through the
plain mean of the ratios at each offset). `ChartOptions` in `packages/charts/src/options.ts`
has `retentionValues?: "percent" | "count"`. The Retention tab is
`apps/web/src/features/analyses/retention/retention-tab.tsx`; its state type and URL schema
are in `retention-state.ts` (`RetentionState`: the query's flat fields plus `kind` and
`percent`), and it renders through `AnalysisResult` in
`apps/web/src/features/analyses/analysis-result.tsx`, whose `caption` slot holds the "Show
percentages" switch. Its Playwright spec is `apps/web/e2e/analyses/retention.spec.ts`. The
fixture `packages/testing/fixtures/retention.json` is ungrouped; fixtures are listed in
`packages/testing/src/scripts/requests.ts` and generated by the fake with `bun run --filter
@kansoku-ui/testing fixtures`. The development-only gallery at `/dev/charts` draws every
supported kind over every fixture (`?fixture=<name>&kind=<kind>` shows one), and
`apps/web/e2e/charts/gallery.spec.ts` holds screenshot baselines including
`retention-retention-matrix-{light,dark}` and `retention-retention-curves-{light,dark}`.

**What the foundation plan provides.** This plan requires the first milestone of
`docs/plans/11-add-a-chart-kind-registry-composed-chart-inputs-and-a-chart-options-panel.md`.
After it, a chart kind is a `ChartKindDefinition` object: `{id, label, family, order, when?,
draw, height?, …}`. `order` maps a **result shape** to the kind's position among that
shape's kinds, the lowest being the default; retention answers have the shape `"retention"`,
where `retention-matrix` is 10, `retention-curves` is 20, and `table` is 1000. The retention
kinds are registered in the array `analysisKinds` exported from
`packages/charts/src/definitions/analysis.ts`, and `packages/charts/src/registry.ts` spreads
that array into `KIND_DEFINITIONS`. A kind's id must also be in `CHART_KINDS` in
`packages/charts/src/kinds.ts`; a test fails if the two disagree. Labels shown in the kind
picker come from the definition (`Matrix`, `Curves`), and `supportedKinds(result, query?)`
reads the registry.

**Decisions that bind this plan.**
[ADR-3](../adr/0003-metricchart-is-the-single-chart-boundary.md): screens pass a result, a
kind, and options to `MetricChart`; absent data stays absent, so an immature cell is drawn
as nothing; paint follows the theme through CSS tokens (`intensityLevel` and
`intensityColor` in `definitions/categorical.ts`, `seriesColorScale` in `interactions.ts`);
colour is never the only carrier of meaning.
[ADR-5](../adr/0005-a-fake-kansoku-is-the-default-backend-and-a-real-one-gates-releases.md):
visual work is accepted by reading the screenshot, not by its DOM assertions. From kansoku:
`mori://shinzui/kansoku/okf/adrs/concepts/ADR-11` (immature offsets are omitted, not zero)
and `mori://shinzui/kansoku/okf/adrs/concepts/ADR-14` (retention modes and the reserved
`cohort` and `offset` keys).


## Plan of Work

### Milestone 1 — sizes and an all-cohorts row in the matrix

In `packages/charts/src/transform/retention.ts`, add `weightedCurve(matrix)`: for each
offset, take the cohorts whose cell at that offset is present, and return `{offset, value:
sum of their retained counts, size: sum of their sizes, ratio: value / size}`; offset 0 is
the total size at ratio 1; an offset no cohort has is left out. Add `summary:
RetentionCell[]` to `RetentionMatrix`, built from it with the cohort label `"All cohorts"`.
Test it in `packages/charts/src/transform/transform.test.ts` with a hand-made answer in
which one large and one small cohort have different ratios and one cohort lacks the last
offset: the summary must be the weighted value, and the last offset's denominator must
exclude the cohort that lacks it.

In `retentionMatrixDefinition`, draw the summary as the first row, labelled "All cohorts",
with a little more band padding below it than between cohort rows (set the y scale's domain
explicitly so the row order is the summary and then the cohort days in ascending order).
Label the first column "Size" instead of "+0", print counts in it in both percentage and
count modes (`formatValue(value, "count")`), and paint it with the lowest intensity level
rather than the highest, since "100%" carries no information. Other cells keep their paint
and their text. When grouped, each segment's small grid gets its own summary row. Add one
row's height in `retentionMatrixHeight`. Extend the cell tooltip to read "{cohort day}
+{offset}: {retained} of {size} · {percent}".

### Milestone 2 — curves by segment

Add `retentionCurves?: "cohorts" | "segments"` to `ChartOptions`. In
`retentionCurvesDefinition`, read it with the default `"segments"` when the answer has
segments and `"cohorts"` otherwise. In `"cohorts"` mode keep the grey per-cohort lines and
replace the mean with `weightedCurve`, named "All cohorts (weighted)" in the tooltip. In
`"segments"` mode draw one line and its dots per segment through that segment's
`weightedCurve`, coloured with `seriesColorScale(labels, context.hidden, context.setHidden)`
so the legend toggles segments, and a tooltip that lists every segment at the hovered
offset. Use `color` alone to split the series, never a separate `z` (a separate `z` makes
the legend's toggles paint-only). The curves builder currently takes only the result; give
it the draw context so it can reach the options and the hidden set.

Add a grouped fixture: append `q("retention.grouped", "/metrics/retention",
"&days=1,7,14&groupBy=source")` to `SUCCESS_REQUESTS` in
`packages/testing/src/scripts/requests.ts`, generate fixtures (only the new file may
appear), and add its row to the matrix in `packages/charts/src/kinds.test.ts`.

In the Retention tab, add `curves` (`"cohorts" | "segments"`) to `RetentionState` and
`retentionSearchSchema`, pass it as `options.retentionCurves`, and when the current kind is
`retention-curves` and the query is grouped, show in the caption a two-way toggle "Lines:
Cohort days / Segments" beside the existing switch.

### Milestone 3 — the trend view

Add `retention-trend` to `CHART_KINDS`. In `transform/retention.ts`, add
`toRetentionTrend(result, {offset})`, returning rows `{rowKey, series, cohort, date, offset,
ratio, value, size, point}` with `date` the cohort day as a UTC `Date`: for an ungrouped
answer, one series per non-zero offset, labelled "Day N"; for a grouped answer, one series
per segment at the single offset given (default: the smallest non-zero offset present).
Immature cells produce no row. In `definitions/analysis.ts` add
`retentionTrendDefinition(context)`: `lineY` and small dots over `date` (a UTC time scale
from `d3-scale`, as `temporal.ts` uses) and `ratio` (linear, percentages on the axis),
coloured by series with the interactive legend, and a grouped tooltip per cohort day. A
series stops where its offset becomes immature; do not extend it. Register the kind in
`analysisKinds`: label `Trend`, family `behaviour`, `order: {retention: 30}`, `when` at
least two cohort days. Add `retentionTrendOffset?: number` to `ChartOptions`; in the tab add
`trendOffset` to the state and schema, and when the kind is `retention-trend` and the query
is grouped, show a select "Offset" listing the query's `days`.

Create `apps/web/e2e/charts/retention.spec.ts` with light and dark screenshots of
`retention:retention-trend`, `retention.grouped:retention-curves`, and
`retention.grouped:retention-trend`, following the per-fixture screenshot loop in
`gallery.spec.ts` (viewport 1000×600, wait for `html[data-hydrated]` and `document.fonts`,
`maxDiffPixelRatio: 0.01`). Extend `apps/web/e2e/analyses/retention.spec.ts`: the matrix
shows a "Size" header and an "All cohorts" row; grouping by `source` and choosing Curves
shows one legend button per source; choosing Trend draws lines and survives a reload with
`kind=retention-trend` in the URL.


## Concrete Steps

From the repository root, inside the dev shell:

```bash
bun run check
bun run test
bun run test:e2e --project charts
bun run test:e2e --project analyses
```

All pass before any change. After M1 the charts project fails on two baselines:

```text
  ✘ retention as retention-matrix in light
  ✘ retention as retention-matrix in dark
```

Open the "actual" images Playwright writes under `apps/web/test-results/`, confirm the Size
column, the All cohorts row, and blank immature cells, then update only those baselines:

```bash
cd apps/web && bunx playwright test e2e/charts/gallery.spec.ts -g "retention as retention-matrix" --update-snapshots
```

After M2 the same happens for `retention as retention-curves` (the mean line moves, because
it is now weighted). After adding the fixture:

```bash
bun run --filter @kansoku-ui/testing fixtures
git status --short packages/testing/fixtures
```

```text
?? packages/testing/fixtures/retention.grouped.json
```

To look at the work: `bun run dev`, then
`http://localhost:3000/dev/charts?fixture=retention.grouped` shows the grouped matrix,
curves, and trend side by side.

Commit at each milestone with Conventional Commits and both trailers:

```text
feat(charts): show cohort sizes and an all-cohorts row in the retention matrix

MasterPlan: docs/masterplans/2-expand-the-chart-library-with-cohort-analyses-and-richer-chart-forms.md
ExecPlan: docs/plans/13-deepen-the-retention-views-with-cohort-sizes-segment-curves-and-a-day-n-trend.md
```


## Validation and Acceptance

M1: with the fixture `retention.json` (cohort day 2026-07-01 has size 312 and 144 retained
at offset 1), the matrix's first row reads "All cohorts", its first column is headed "Size"
and shows `312` for 2026-07-01, the cell at +1 for that day reads 46.2%, and cells for
offsets that had not happened by the end of July are blank. The transform test proves the
weighting with numbers chosen by hand.

M2: for `retention.grouped.json` the default curves view shows four lines named after the
sources, and pressing a legend button hides one without recolouring the others. In the tab,
"Lines: Cohort days" returns to the grey lines with one weighted mean.

M3: `retention:retention-trend` shows one line per offset (Day 1, Day 7, Day 14) across
July's cohort days; the Day 14 line ends at 2026-07-16 and the Day 1 line at 2026-07-29,
because later cohort days had not matured by the end of the range. In the tab,
grouped by `source`, the Offset select switches which day-N the segment lines show, and the
URL carries `trendOffset`.

All of `bun run check`, `bun run test`, `bun run test:e2e --project charts`, and
`bun run test:e2e --project analyses` pass, and every new or changed screenshot has been
opened and read in both themes.


## Idempotence and Recovery

All changes are additive except the two deliberate changes to existing pictures (the
matrix's first column and row, and the weighted mean). Fixture generation is deterministic
and safe to repeat. Update screenshot baselines one named test at a time after reading
them; never update a whole project. If the trend kind must be withdrawn, remove its id from
`CHART_KINDS` and its definition together: a tab whose URL names the missing kind falls
back to the shape's default, because the result panel only honours a kind the result
supports.


## Interfaces and Dependencies

Prerequisite: milestone 1 of
`docs/plans/11-add-a-chart-kind-registry-composed-chart-inputs-and-a-chart-options-panel.md`
(the kind registry). Nothing else in that plan is needed.

This plan adds, in `@kansoku-ui/charts`: the kind `retention-trend`; `weightedCurve(matrix)`
and `toRetentionTrend(result, {offset})` in `packages/charts/src/transform/retention.ts`;
`RetentionMatrix.summary`; and the options `retentionCurves` and `retentionTrendOffset`. In
the Retention tab's state: `curves` and `trendOffset`. These names are reserved for this
plan in
`docs/masterplans/2-expand-the-chart-library-with-cohort-analyses-and-richer-chart-forms.md`.
No other plan consumes them.
