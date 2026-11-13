---
id: 35
slug: save-and-update-analyses-from-the-analysis-tabs
title: "Save and update analyses from the analysis tabs"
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
      at: 2026-11-13T05:19:28Z
      mode: "implement"
      note: "Implemented M1 and M2 against the fake"
---

# Save and update analyses from the analysis tabs

This ExecPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.
Record friction met while implementing in the friction-log bundle as it occurs (see FRICTION.md).


## Purpose / Big Picture

After this plan, an analyst working in a trend (metric), funnel or retention tab of the Explorer
can save it to the Insights library and later save changes back to it. An unsaved tab shows a
**Save** button that asks for a name, an optional description, and whether the date range stays
relative ("Last 30 days", so it shows current data when reopened) or is fixed to the tab's dates.
A tab opened from the library, or just saved, is *linked* to its saved analysis. It shows
**Saved** while it matches the saved version and **Save changes** once something differs, with
"Save as new" and "Revert to saved" beside it. If someone else changed or deleted the analysis in
the meantime, the save does not silently overwrite their work. The analyst chooses to overwrite,
save a new copy, or cancel.

To see it: open a new funnel tab from the Explorer, pick `page_view` then `signup` as its steps,
press Save, name it "Visit to signup", and keep "Last 30 days". The button changes to Saved and
`/insights` shows the new card. Add a third step: the button reads "Save changes". Press it, and
reopening the card from `/insights` shows three steps.


## Progress

- [x] M1: Unsaved metric, funnel and retention tabs save to a new analysis through a dialog and
  become linked; browser tests pass against the fake. Done 2026-11-12: the "saving a new
  analysis" cases of `apps/web/e2e/insights/save.spec.ts` pass (funnel with a relative range and
  a reload, a trend, a retention analysis with fixed dates).
- [x] M2: Linked tabs show Saved or Save changes, save changes with the revision they read, offer
  Save as new and Revert to saved, and handle conflicts, deletions, another connection and an
  unavailable kansoku; unit and browser tests pass. Done 2026-11-12: `save-state.test.ts` 5
  passed (including another connection and the next day); the "a linked tab" cases of
  `save.spec.ts` pass (save changes and revert, a range moved to another preset, conflict and
  Overwrite, deletion and Save as new, an unavailable kansoku). Header screenshots read in light
  and dark at 1024px and 768px: the control sits before Download and wraps cleanly.


## Surprises & Discoveries

- The link holds no description, so a replace must not be built from the link alone or it would
  erase the description. Save changes reads the analysis first (`analysisQuery` with
  `staleTime: 0`) for its current name and description, and still sends the revision the link
  holds, so another editor's change is a 409 rather than silently merged.
- A disabled React Aria button receives no hover, so the "cannot save" tooltip sits on a
  focusable wrapper, and the reason is also screen-reader text inside it.


## Decision Log

- Decision: Whether a linked tab has changed is decided by comparing documents, not tab states.
  The document for the tab's current state, encoded with the link's range rule, is compared with
  the baseline document stored on the link.
  Rationale: the saved document holds a relative range, while the tab holds today's absolute
  dates. Comparing documents ignores the date shift between days, and still notices a range the
  analyst changed by hand.
  Date: 2026-11-12

- Decision: The existing "Save as metric definition" action in the metric tab stays as it is.
  Rationale: it saves a reusable metric for kansoku's custom route, which is a different thing from
  saving the analysis. The two menu items are labelled so they are not confused ("Save to
  Insights" in contrast with "Save as metric definition").
  Date: 2026-11-12

- Decision: The control learns whether saving is possible from a one-row list query
  (`analysesQuery(connectionId, { first: 1 })`, cached a minute), and also from a failed save.
  Rationale: the acceptance asks for a disabled Save on a kansoku without the resource before
  anyone tries; reading the cached full list would not exist on the Explorer.
  Date: 2026-11-12

- Decision: The save dialog only creates. Saving changes, including after the range choice, goes
  through one function in the control that reads the current analysis and replaces it.
  Rationale: one path keeps the name and description and handles 404 and 409 the same way for
  the button, the range dialog and Overwrite.
  Date: 2026-11-12


## Outcomes & Retrospective

Completed 2026-11-12. Metric, funnel and retention tabs carry a Save control in their result
headers (`SaveAnalysisControl`, passed as an `actions` prop to `ResultPanel` and
`AnalysisResult`, so the shell imports nothing from insights). An unsaved tab saves through a
dialog with a relative or fixed range and becomes linked; a linked tab shows Saved or Save changes
by comparing documents, saves changes with its revision, asks which range to keep when its preset
no longer matches, reverts to the baseline, and turns a conflict or a deletion into the analyst's
choice. Learning that a kansoku lacks the resource costs one `first=1` list request per
connection, cached for a minute.


## Context and Orientation

kansoku is the analytics backend; kansoku-ui (this repository) is its web UI, a TanStack Start
application in `apps/web`. The **Explorer** at `/explore/$tabId` is a workspace of tabs, each one
analysis of a registered *kind*. The tab kinds this plan touches:

- `metric` (a trend over time): component `MetricTab` in `apps/web/src/features/explore/metric-tab.tsx`,
  whose result header and actions are in `apps/web/src/features/explore/result-panel.tsx`. That
  file's "More actions" menu already has "Open in new tab", "Duplicate" and "Save as metric
  definition";
- `funnel`: `apps/web/src/features/analyses/funnel/funnel-tab.tsx`;
- `retention`: `apps/web/src/features/analyses/retention/retention-tab.tsx`.

Funnel and retention tabs render their header through `AnalysisResult` and their run button
through `RunBar`, both in `apps/web/src/features/analyses/analysis-result.tsx`. The `paths` and
`experiment` kinds are not saved
([ADR-14](../adr/0014-saved-analyses-are-a-kansoku-resource-opened-as-tabs.md)).

A tab (`Tab` in `apps/web/src/shell/tabs/registry.ts`) has an `id`, `kind`, `title` and `state`,
and is stored in the browser by `apps/web/src/shell/tabs/store.ts` (`renameTab`, `updateState`,
`readTabs`, `useTabs`). A component receives its tab and an `update(state)` callback
(`TabKindProps`).

This plan builds on `docs/plans/33-store-saved-analyses-through-the-server-boundary-and-open-them-as-tabs.md`.
Its Milestones 1 to 3 must be accepted first. From it:

- `Tab.link` (optional): `{ type: "saved-analysis", connectionId, analysisId, revision, name,
  baseline }`, where `baseline` is the canonical JSON of the saved document as last opened or
  saved; and `linkTab(id, link)`, `unlinkTab(id)`, `findLinkedTab(connectionId, analysisId)` in the
  tab store;
- `apps/web/src/features/insights/document.ts`: `analysisKindOfTab(tabKind)` (`null` for kinds
  that cannot be saved), `encodeAnalysis({ tabKind, state, range })` →
  `{ kind, documentVersion, document }` or a failure reason, `decodeAnalysis(saved, today)`,
  `suggestRange(state, today)` (the preset the tab's dates match today, else fixed dates), and
  `canonicalDocument(document)`;
- `apps/web/src/lib/queries.ts`: `analysisQuery`, `useCreateAnalysis`, `useReplaceAnalysis` (takes
  the revision last read; a stale one fails with a `KansokuError` of status 409; an absent analysis
  with 404) and the analyses query keys, which every mutation invalidates;
- `isAnalysesUnavailable(error)` in `@kansoku-ui/api`, and `ANALYSIS_LIMITS` (name 120 and
  description 500 characters);
- `links.insights()` and `links.insight(id)` in `apps/web/src/lib/links.ts`;
- `apps/web/e2e/insights/fixtures.ts` with `createAnalysis(page, input)` for seeding the fake.

A **connection** is a configured kansoku server and token (`useConnection()` in
`apps/web/src/lib/connection.tsx`). A link names the connection it was saved on. Saved analyses
belong to a kansoku account, so a link only counts on that connection.

UI primitives come from `@kansoku-ui/ui` (`packages/ui/src/components/`: `button`, `dialog`,
`alert-dialog`, `dropdown-menu`, `field`, `input`, `textarea`, `toggle-group`, `tooltip`, `sonner`
for toasts), per [ADR-6](../adr/0006-one-component-package-on-react-aria-with-paper-mono.md).
[ADR-2](../adr/0002-the-shell-owns-layout-sheets-and-the-tab-workspace.md) says the shell owns the
tab workspace, so the save control is feature code placed in each kind's header, and the shell
does not import the insights feature.


## Plan of Work


### Milestone 1: save a new analysis

Write `apps/web/src/features/insights/save-state.ts` with a pure function
`saveStateOf(tab, activeConnectionId, today)`. It returns `"unsaveable"` for a kind
`analysisKindOfTab` rejects, `"unsaved"` for a tab with no link, `"other-connection"` for a link on
another connection, and for a link on this connection `"saved"` or `"changed"`. To decide between
those two, encode the tab's state with the link's range rule and compare
`canonicalDocument(...)` with `link.baseline`. The range rule: if the baseline's range is a preset
and the tab's dates equal that preset's range today, encode with the preset; otherwise encode
with the tab's fixed dates, which then differs from a preset baseline. Unit-test it in
`save-state.test.ts`, including the day after saving with a relative range (still `"saved"`), a
changed step, a changed date range, and another connection.

Write `apps/web/src/features/insights/save-dialog.tsx`, a dialog with name (defaulting to the
tab's title), description, and a range choice between "Keep relative: <preset label>" (shown only
when `suggestRange` finds a preset) and "Fixed dates: <from> – <to>". It validates the name and
description against `ANALYSIS_LIMITS`. On submit it calls `useCreateAnalysis` with
`encodeAnalysis(...)`. On success it calls `linkTab(tab.id, ...)` with the new revision and the
baseline, renames the tab to the analysis name with `renameTab`, and shows a toast "Saved to
Insights" with a link to `links.insights()`. On an encode failure (for example the document
exceeds 32 KiB) the dialog shows the reason and creates nothing. On a 409 with problem type
`analysis_limit` it says the library is full (1,000 analyses).

Write `apps/web/src/features/insights/save-control.tsx`, a `SaveAnalysisControl({ tab })` that
renders the right control for `saveStateOf`. In M1 that is the **Save** button for `"unsaved"`;
other states render nothing yet. Place it in the header of the metric tab (beside the existing
actions in `result-panel.tsx`) and of funnel and retention tabs (in `AnalysisResult`'s header, passing
the tab in, or beside `RunBar` if that reads better). It renders nothing for `"unsaveable"`. Rename
"Save as metric definition" only if needed for clarity; see the Decision Log.

Acceptance (`apps/web/e2e/insights/save.spec.ts`): for a new funnel tab with two steps, Save → name →
submit makes the button read Saved, the tab title becomes the name, and the fake holds an analysis
whose document has `range: { preset: "last-30-days" }`. The same works for a metric tab and a
retention tab. Choosing fixed dates stores `from` and `to`. After a reload the tab is still linked
(the button still reads Saved).


### Milestone 2: save changes, conflicts and the other states

Extend `SaveAnalysisControl`:

- `"saved"`: a disabled "Saved" indicator. Its menu has "Save as new" and "Open Insights".
- `"changed"`: a primary **Save changes** button. If the range kind is unchanged (a preset still
  matches), it saves immediately with `useReplaceAnalysis(link.analysisId, input,
  link.revision)`. Otherwise it opens the save dialog with only the range choice and the existing
  name. On success it updates the link's revision and baseline. Its menu has "Save as new"
  (the save dialog, creating a new analysis and relinking the tab to it) and "Revert to saved"
  (decode the baseline document with `decodeAnalysis` and `update(state)`).
- `"other-connection"`: a Save button that creates a new analysis on the active connection. A
  tooltip explains that the linked analysis belongs to another connection.
- When the analyses resource is unavailable (`isAnalysesUnavailable` from a failed save, or the
  cached list query), the button is disabled with a tooltip saying this kansoku cannot save
  analyses.

Conflicts. A 409 `revision_conflict` from Save changes opens an `AlertDialog`: "<name> was changed
by someone else since you opened it." It offers **Overwrite** (read the current revision with
`analysisQuery`'s fetch, then replace with it), **Save as new**, or **Cancel**. A 404 means
it was deleted: offer **Save as new** or **Keep editing unsaved**, which calls `unlinkTab`. Never
retry a replace with a fresh revision without the analyst choosing Overwrite.

Acceptance (`apps/web/e2e/insights/save.spec.ts`, continued). Open a seeded analysis through
`/insights/<id>` and see Saved. Change a step and see Save changes. Save, and the fake's revision
advances with the new step stored. Replace the analysis directly through `page.request`, change
the tab and save: the conflict dialog appears, and Overwrite stores the tab's version. Delete it
through `page.request` and save: the deleted dialog appears, and Save as new creates a second
analysis that the tab is now linked to. Revert to saved restores the steps. After
`POST /__fake/absent` with `{"routes":["/analyses"]}` the Save button is disabled with its tooltip.
Read screenshots of a linked tab's header in both themes to confirm the control fits beside the
existing actions at the narrowest supported width.


## Concrete Steps

From the repository root: `bun run fake` (fake kansoku on port 8090) and `bun run dev` (UI on
port 3000 with `KANSOKU_BASE_URL=http://127.0.0.1:8090`, as the root `README.md` describes) for
manual checks. Tests:

```bash
bun run test
bun run check
cd apps/web && bun run test:e2e -- e2e/insights e2e/explore e2e/analyses
```

The existing Explorer and analysis suites must stay green, since this plan edits their headers.


## Validation and Acceptance

Accepted when both milestones' tests pass, the full suites stay green, `bun run check` passes, and
the header screenshots have been read. The behaviour to demonstrate end to end is the scenario in
Purpose: save a new funnel, see its card, change it, save changes, and reopen it with the change.
Then provoke and resolve a conflict.


## Idempotence and Recovery

Saving is an explicit action. A failed create leaves the tab unlinked, and a failed replace leaves
the link's revision unchanged, so retrying is safe. `unlinkTab` returns a tab to an ordinary
unsaved tab without losing its state. The fake resets with `POST /__fake/reset`.


## Interfaces and Dependencies

Hard prerequisite: Milestones 1 to 3 of
`docs/plans/33-store-saved-analyses-through-the-server-boundary-and-open-them-as-tabs.md`. The
gated Milestone 4 is not needed.

This plan defines `apps/web/src/features/insights/save-state.ts` (`saveStateOf`),
`save-dialog.tsx` and `save-control.tsx` (`SaveAnalysisControl`), and places the control in the
metric, funnel and retention tab headers. It updates `Tab.link` only through plan 33's store
functions. It does not touch the Insights page
(`docs/plans/34-build-the-insights-library-page.md`), which refreshes itself because every
mutation invalidates the analyses query keys.
