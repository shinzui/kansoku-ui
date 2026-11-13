---
type: Architecture Decision Record
title: Saved analyses are a kansoku resource opened as tabs
description: An Insights library of saved trends, funnels and retention analyses is stored as kansoku's account-scoped saved-analysis resource holding a versioned kansoku-ui document with a relative date range; opening one makes an ordinary analysis tab linked to it, and dashboards, automatic seeding and agent prompts stay excluded.
docId: ADR-14
status: Accepted
date: 2026-11-12
timestamp: "2026-11-13T06:30:00Z"
generated:
  by: claude-code/claude-opus-5-5
  at: "2026-11-12T23:55:00Z"
---

# Saved analyses are a kansoku resource opened as tabs

## Context

The owner asked for an Insights page modelled on an open-source analytics product: a library of
saved analyses (trends, funnels, retention) shown as cards with a preview, searchable and
filterable by kind, with a "New analysis" menu ([MasterPlan 7](../masterplans/7-build-the-insights-library-of-saved-analyses.md)).
A saved analysis is account state that must outlive a browser and be shared by everyone using the
account. [ADR-7](0007-what-the-ui-deliberately-does-not-do.md) keeps kansoku-ui free of
persistence and said "a saved query is a tab's URL". Kansoku stores saved metric definitions and
cohorts, but neither can hold a funnel, a retention analysis or a trend that combines several
answers.

## Decision

- **Kansoku stores the library.** Saved analyses are kansoku's account-scoped saved-analysis
  resource, requested as `mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-19`: an
  envelope of name, description, kind (`trends`, `funnel`, `retention`), `documentVersion`,
  revision and timestamps around an opaque JSON document. kansoku-ui adds no database, file or
  browser store for them; the tab store's links to saved analyses are a convenience, not the record.
- **The document is kansoku-ui's own versioned format.** It holds the tab's state in the search
  form the tab already uses (the metric query plus chart options), except that the date range is a
  relative preset from `packages/api/src/query/presets.ts` (or, when the analyst chooses, fixed
  dates). A saved analysis shows current data when it is reopened. One codec module encodes and
  decodes it, and rejects a document it cannot read rather than guessing. A `trends` analysis is a
  `metric` tab, `funnel` a `funnel` tab, `retention` a `retention` tab. Paths and experiment tabs
  are not saved.
- **Opening a saved analysis opens an ordinary tab** of that kind in the Explorer workspace
  ([ADR-2](0002-the-shell-owns-layout-sheets-and-the-tab-workspace.md)), linked to the saved
  analysis's ID and revision. Saving from a linked tab replaces the analysis with the revision it
  read; a stale revision is a conflict the analyst resolves (overwrite or save as new), never a
  silent overwrite.
- **Card previews are ordinary kansoku queries** drawn through `@kansoku-ui/charts`
  ([ADR-3](0003-metricchart-is-the-single-chart-boundary.md)) and fetched only for cards on screen.
- **Starter analyses are created on request.** An empty library offers a button that saves a
  fixed set (daily, weekly and monthly active users, page views, retention). Nothing is seeded
  automatically, and kansoku is not asked to seed.
- **Until IR-19 is delivered**, the library runs against the fake kansoku
  ([ADR-5](0005-a-fake-kansoku-is-the-default-backend-and-a-real-one-gates-releases.md)), and a
  real connection whose kansoku lacks the resource shows that saved analyses are unavailable rather
  than falling back to anything local.

Rejected: kansoku-ui storage (it would not follow the account across deployments and would reverse
ADR-7 wholesale); encoding analyses as saved metric definitions (only some trends fit); a typed,
executable document validated by kansoku (it would bind kansoku to kansoku-ui's chart vocabulary;
it can be requested later if agents need to build analyses through kansoku alone).

Still excluded: dashboards that lay several charts out on one page, and the "ask your coding agent"
prompt, which waits until agents have a supported way to save analyses.

## Consequences

ADR-7's "a saved query is a tab's URL" now holds only for paths and experiments. kansoku-ui owns
the compatibility of its document format across releases: a new `documentVersion` needs a decoder
for every older version still stored. Another kansoku client sees each analysis's name, kind and
timestamps but not what it computes.

Implementation settled five rules that later work must keep (MasterPlan 7, plans 33 to 35):

- **"Unavailable" is read from the collection.** `GET /analyses/{id}` answers 404 both for a
  deleted analysis and on a kansoku without the resource, so the client marks failures of the
  collection routes (`GET` and `POST /analyses`) with `resource: "analyses"`, which survives the
  server-function boundary, and `isAnalysesUnavailable` is true only for a 404 or 405 so marked.
  A page that gets a 404 for one analysis asks the collection before saying which it is.
- **A document is JSON-typed** (`JsonObject` in `packages/api/src/wire/analysis.ts`), because
  TanStack Start's server functions refuse `unknown` as possibly unserializable.
- **"Changed" compares documents, never states.** A linked tab's baseline is the canonical JSON
  of the document re-encoded from the decoded state with the saved range, and the tab is encoded
  under the link's range rule (the baseline's preset while the tab's dates still match it). The
  day after a save still reads as saved; a range moved by hand reads as changed.
- **The delivered wire is reconciled in three files.** kansoku delivered integer revisions,
  200 for create and delete, and the codes `analysis_revision_conflict` and
  `analysis_limit_reached`. `packages/api/src/wire/analysis.ts`, the client's `analyses` methods
  and the fake absorb that; the UI holds a revision as text.
- **A replace never starts from the link alone.** The link holds no description, so saving
  changes reads the analysis for its current name and description and sends the revision the link
  holds; another editor's change is then a 409 the analyst resolves.
