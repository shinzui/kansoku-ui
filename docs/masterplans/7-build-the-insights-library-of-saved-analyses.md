---
id: 7
slug: build-the-insights-library-of-saved-analyses
title: "Build the Insights library of saved analyses"
kind: master-plan
created_at: 2026-11-12T23:41:10Z
intention: "intention_01m79221wyec78jyq4bzzbj5s5"
provenance:
  created_by:
    model: "claude-opus-5-5"
    harness: "claude-code"
    at: 2026-11-12T23:41:10Z
  revisions:
    - model: "claude-opus-5-5"
      harness: "claude-code"
      at: 2026-11-13T04:57:10Z
      mode: "implement"
      note: "Registry and progress kept current while implementing EP-33, EP-34 and EP-35"
---

# Build the Insights library of saved analyses

This MasterPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.


## Vision & Scope

When this initiative is complete, kansoku-ui has an **Insights** page (`/insights`, a new rail
entry): a library of saved analyses that everyone using the same kansoku account can reopen. Each
analysis is a **trend** (a metric over time, the Explorer's `metric` tab), a **funnel** or a
**retention** analysis, shown as a card with its kind, last update, name, description and a small
live preview. The library can be searched by name and description and filtered by kind. A "New
analysis" menu opens an empty trend, funnel or retention tab. Clicking a card opens the analysis as
an ordinary Explorer tab, and `/insights/<id>` is a shareable link to it. From a trend, funnel or
retention tab an analyst saves a new analysis or saves changes to the one the tab was opened from,
with conflicts between editors surfaced rather than overwritten. A saved analysis keeps a relative
date range ("Last 30 days") unless its author fixes the dates. An empty library offers "Add starter
analyses": daily, weekly and monthly active users, page views, new-visitor retention, and a funnel
per conversion goal.

The owner asked for this on 2026-11-12, sharing screenshots of the Insights page of an open-source
analytics product. That day they chose three things. Saved analyses are stored as a new kansoku
resource, requested as `mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-19`, not in
kansoku-ui. That product's "Ask your coding agent" prompt is left out for now. Starter analyses
come from a button on the empty library, not from automatic seeding.

Excluded: dashboards (several charts laid out on one page), saving paths or experiment tabs, the
agent prompt, automatic seeding, server-side search, and any kansoku-ui-side storage of analyses.
Until IR-19 is delivered, the feature runs against the fake kansoku. A real kansoku without the
resource shows that saved analyses are unavailable, while "New analysis" still works.


## Decomposition Strategy

There are three work streams, split by functional concern:

1. **The saved-analysis contract** (EP-33): the resource through the API package, the fake kansoku
   and the server functions; the document codec that turns a tab into a saved document with a
   relative range and back; tabs linked to a saved analysis; and `/insights/$id`, which opens one.
   All three surfaces need this, so it comes first, and it carries the one milestone gated on
   kansoku.
2. **The library page** (EP-34): `/insights`, cards and previews, search and filter, the "New
   analysis" menu, card actions and starter analyses.
3. **Saving from tabs** (EP-35): the Save control in metric, funnel and retention tabs, change
   detection, save changes, save as new, revert, and conflict and deletion handling.

EP-34 and EP-35 touch disjoint files and meet only through EP-33's interfaces and the shared
query keys, so they can proceed in parallel. Alternatives considered: one plan for the whole
feature (too large to resume, and it would hide the kansoku gate inside a UI plan); a separate
plan for previews (previews are meaningless without the page, and the chart work is small);
putting the tab link and `/insights/$id` in the library plan (then EP-35 would depend on EP-34,
serializing the work).

Relevant ADRs:

- [ADR-14](../adr/0014-saved-analyses-are-a-kansoku-resource-opened-as-tabs.md), written for this
  initiative: kansoku stores saved analyses; the document is kansoku-ui's versioned format with a
  relative range; opening one makes a linked ordinary tab; previews are ordinary queries through
  the chart package; starters are created on request; nothing local when the resource is missing.
- [ADR-7](../adr/0007-what-the-ui-deliberately-does-not-do.md), updated in the same change: saved
  analyses are no longer excluded, while dashboards still are.
- [ADR-1](../adr/0001-the-start-server-is-the-only-kansoku-caller.md): kansoku calls go through
  server functions only.
- [ADR-2](../adr/0002-the-shell-owns-layout-sheets-and-the-tab-workspace.md): the shell owns tabs;
  the link field is a shell concern, used by features.
- [ADR-3](../adr/0003-metricchart-is-the-single-chart-boundary.md): the preview chart belongs to
  `@kansoku-ui/charts`.
- [ADR-5](../adr/0005-a-fake-kansoku-is-the-default-backend-and-a-real-one-gates-releases.md): the
  fake comes first, and a real kansoku gates the release.
- [ADR-10](../adr/0010-key-events-are-kansoku-saved-ratio-metrics.md): conversion goals seed the
  starter funnels.
- [ADR-11](../adr/0011-percentiles-are-kansokus-exact-answers-and-are-never-combined.md): preview
  headlines never combine percentiles or daily unique counts.

Upstream, kansoku's account boundary (`mori://shinzui/kansoku/okf/adrs/concepts/ADR-3`: the
service token selects the account) is why saved analyses are per connection.


## Exec-Plan Registry

| # | Title | Path | Hard Deps | Soft Deps | Status |
|---|-------|------|-----------|-----------|--------|
| 33 | Store saved analyses through the server boundary and open them as tabs | [docs/plans/33-store-saved-analyses-through-the-server-boundary-and-open-them-as-tabs.md](../plans/33-store-saved-analyses-through-the-server-boundary-and-open-them-as-tabs.md) | None (M4: external IR-19) | None | In Progress |
| 34 | Build the Insights library page | [docs/plans/34-build-the-insights-library-page.md](../plans/34-build-the-insights-library-page.md) | EP-33 M1–M3 | None | Complete |
| 35 | Save and update analyses from the analysis tabs | [docs/plans/35-save-and-update-analyses-from-the-analysis-tabs.md](../plans/35-save-and-update-analyses-from-the-analysis-tabs.md) | EP-33 M1–M3 | EP-34 | Complete |

Status values: Not Started, In Progress, Complete, Cancelled.


## Dependency Graph

EP-33 Milestones 1 to 3 come first. They produce the fake resource, the codec, linked tabs and
`/insights/$id`, all accepted against the fake. EP-34 and EP-35 each need exactly those three
milestones, a milestone-level hard dependency, and can then run in parallel. EP-35's soft
dependency on EP-34 is only that its "Saved to Insights" toast links to `/insights`. Before EP-34
lands, that link reaches a route that does not exist yet, so EP-35's tests should not follow it.

EP-33 Milestone 4 is gated on kansoku delivering IR-19. It reconciles the wire schemas with the
delivered resource and adds the real-kansoku roundtrip. Neither EP-34 nor EP-35 waits for it, and
EP-33 stays In Progress until it is done. Before calling the gate blocked, read the request's
`status` and its target plan's Progress in the kansoku checkout at HEAD: kansoku has delivered
work before updating a request's status.

The initiative's release gate (see Progress) follows all three children and EP-33 M4.


## Integration Points

- **Saved-analysis wire types and client** (`packages/api/src/wire/analysis.ts`, the `analyses`
  methods of `packages/api/src/client.ts`, `isAnalysesUnavailable` in
  `packages/api/src/errors.ts`, `ANALYSIS_LIMITS`). Owner: EP-33. Consumers: EP-34 and EP-35 import
  types and limits only. IR-19's delivered shape may differ from the proposal. EP-33 M4 absorbs
  that inside these files, keeping the exported types and helper signatures stable.
- **Server functions and query keys** (`apps/web/src/server/kansoku.ts`: `listAnalyses` and the
  others; `apps/web/src/lib/queries.ts`: `analysesKey`, `allAnalysesQuery`, `analysisQuery` and
  the three mutation hooks). Owner: EP-33. Every mutation invalidates the connection's analyses
  keys, which is how EP-35's saves refresh EP-34's page. Neither consumer defines its own keys.
- **The document codec** (`apps/web/src/features/insights/document.ts`). Owner: EP-33. It is the
  only module that knows the document format (`documentVersion` 1: `tab`, `range`, `state`). EP-34
  decodes for previews and encodes starters; EP-35 encodes for saves and change detection. A
  format change bumps `DOCUMENT_VERSION` and keeps decoders for every older version (ADR-14).
- **Tab links** (`Tab.link` in `apps/web/src/shell/tabs/registry.ts`; `linkTab`, `unlinkTab` and
  `findLinkedTab` in `apps/web/src/shell/tabs/store.ts`; `openSavedAnalysis` in
  `apps/web/src/features/insights/open.ts`). Owner: EP-33. EP-35 writes links through these
  functions after saves. EP-34 unlinks a tab whose analysis it deletes. Copies of a tab never carry
  a link.
- **Routes and links** (`/insights/$id` from EP-33; `/insights` and the rail section from EP-34;
  `links.insights()` and `links.insight(id)` defined by EP-33 in `apps/web/src/lib/links.ts`).
- **Seeding helper for browser tests** (`apps/web/e2e/insights/fixtures.ts`, `createAnalysis`).
  Owner: EP-33. Both later plans' specs import it.
- **Tab kind schemas** (`metricTabSearchSchema`, `funnelSearchSchema`, `retentionSearchSchema`).
  These existing modules are imported by the codec. A future change to a tab's state shape must
  keep old saved documents decodable or bump the document version. Record this in ADR-14 if it
  ever happens.

The representative producer/consumer check is EP-33 M3's end-to-end test. It exercises the fake
resource, server functions, codec, tab store and route together. Run it before EP-34 or EP-35
expand on the interfaces.

Cross-plan decisions recorded as ADRs: ADR-14 (storage, document ownership, tabs, exclusions) and
the ADR-7 update. A delivered IR-19 shape that differs materially from the proposal updates ADR-14.


## Progress

2026-11-12: EP-33 M1–M3, EP-34 and EP-35 are done against the fake kansoku: `/insights`,
`/insights/<id>`, linked tabs and saving from metric, funnel and retention tabs all pass their
browser tests, and the full suites are green. EP-33 stays In Progress for M4 alone, which waits
for kansoku's IR-19: at kansoku's HEAD (`02cf5e6`) the request
(`docs/improvement-requests/save-named-analyses-for-an-account.md`) still reads
`status: proposed` and names no target plan.

- [ ] Release gate: against a disposable real kansoku that has IR-19, run `apps/web`'s real
  session (`bun run test:e2e:real`), including EP-33 M4's roundtrip. Add starter analyses, save a
  funnel from a tab, reopen it from `/insights`, and read screenshots of `/insights` and a linked
  tab in both themes.


## Surprises & Discoveries

- EP-33 M3's end-to-end test was the integration check it was meant to be: EP-34 and EP-35 used
  its fixtures, query keys, codec and tab links without changing them. Two interface details
  emerged that both consumers rely on, now in ADR-14: unavailability is read from the collection
  (a 404 for one analysis is ambiguous), and saving changes reads the analysis first because the
  tab link holds no description.
- EP-35 placed the Save control through an `actions` prop on `AnalysisResult`
  (`apps/web/src/features/analyses/analysis-result.tsx`) and `ResultPanel`, and the funnel,
  retention and metric tabs pass `<SaveAnalysisControl>` into it. EP-36, which also edits
  `retention-tab.tsx`, rebases on that one line.
- Friction recorded under EP-33 (FRIC-8 serializable server-function types, FRIC-9 route tree
  regeneration, FRIC-10 the pre-commit hook linting untracked files) did not recur under EP-34
  or EP-35.

- A concurrent planning session (MasterPlan 6, users directory) had already claimed kansoku-ui
  plans 29 to 32 and kansoku IR-17 and IR-18, all uncommitted, while this plan was drafted.
  This initiative therefore uses plans 33 to 35 and IR-19.
  Evidence: `git status` in both repositories on 2026-11-12.


## Decision Log

- Decision: Store saved analyses as a new kansoku resource (IR-19), with an opaque document
  versioned by kansoku-ui, rather than kansoku-ui storage or saved metric definitions.
  Rationale: the owner chose it on 2026-11-12; it keeps ADR-1 and the spirit of ADR-7, and the
  library follows the account. Recorded in ADR-14.
  Date: 2026-11-12

- Decision: Exclude the "Ask your coding agent" prompt, and create starter analyses only from a
  button on the empty library.
  Rationale: the owner's choices on 2026-11-12. Agents have no supported way to save analyses
  yet, and kansoku need not know about defaults.
  Date: 2026-11-12

- Decision: Three child plans; the shared contract, tab links and `/insights/$id` live in EP-33,
  so the library page and saving from tabs depend only on EP-33 M1–M3 and run in parallel.
  Rationale: this gives each surface one owner and keeps the kansoku gate in one milestone.
  Date: 2026-11-12


## Outcomes & Retrospective

(To be filled during and after implementation.)
