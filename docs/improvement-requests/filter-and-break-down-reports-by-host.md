---
type: Improvement Request
title: Filter and break down Reports by host
description: Let a reader of an account that serves several sites see Reports for one site and compare sites, by adding host as a report filter and a Web breakdown with defined session attribution.
requestId: IR-2
status: completed
completedAt: "2026-11-13T16:15:00Z"
resolution: >-
  AC-1 through AC-5 delivered by plan 38: host is a report filter of a new site kind, labelled
  Site, that every Web, Marketing and Health figure honours, sent as host (never session:host);
  the Web tab's Sites panel ranks hosts by visitors, sessions and page views with a No site row
  and non-additive copy. The fake Playwright spec checks every request under the chip, and a
  real kansoku confirmed first-page session attribution and own-host page views for a visit
  that crosses two sites.
targetPlan: docs/plans/38-filter-and-break-down-reports-by-site.md
origin: mori://tan/tan-ng-labs
generated:
  by: process:claude-code
  at: "2026-11-09T18:52:46Z"
reviews:
  - kind: model
    reviewer: process:claude-code
    reviewed_at: "2026-11-09T18:53:15Z"
    document_timestamp: "2026-11-09T18:52:46Z"
    scope: content-and-metadata
    outcome: commented
    provider: Anthropic
    model: claude-opus-5-5
    effort: unspecified
    context: Author self-review against the Reports dimension, breakdown and scope sources at kansoku-ui c846d0d and kansoku's query guide at 20a7223. This is not independent verification or implementation evidence.
acceptanceCriteria:
  - id: AC-1
    statement: Host is a report filter. It can be applied, shown as a chip, removed, and restored from the URL like the existing report dimensions, and it combines with other filters within the existing filter limit.
    verification: With fixtures containing two hosts, apply a host filter, verify the chip reads `Site` (or the chosen label) with the host, reload the URL, remove the chip, and verify the requests sent to kansoku carry `host:eq:<value>` only while the filter is active.
  - id: AC-2
    statement: The Web tab has a breakdown by host showing visitors, sessions and page views per host, and activating a row selects that host in the same way as a row of any other breakdown.
    verification: Render the Web tab against the two-host fixture; verify one row per host with values from queries grouped by `host`, then activate a row and verify the resulting report is scoped to that host.
  - id: AC-3
    statement: Under a host filter, every figure on the Web, Marketing and Health tabs is scoped to that host or shows the existing "Not available" state with a reason. No figure silently reports all hosts under a host chip.
    verification: For each population (event, session, both, conversion) and each tab, inspect the requests under a host filter and verify each one carries the filter or that its figure renders as blocked with an accurate reason.
  - id: AC-4
    statement: Session-based figures attribute a session to the host of its first page, as kansoku's sessions route does, and the interface says so wherever that differs from event-based figures.
    verification: Use a fixture session that spans two hosts within one source service; verify session figures count it only under its first host, page-view figures count each view under its own host, and the explanatory copy matches.
  - id: AC-5
    statement: Host rows are not presented as adding up to the unfiltered visitor total, because a person active on two hosts appears in both rows. Events with no host render under an explicit label instead of an empty row.
    verification: Render a fixture with one person active on two hosts and a host-less web event; verify no summed total or share of total implies additivity for visitors, and that the host-less row has a label.
---

# Filter and break down Reports by host

**Implementation plan:** [ExecPlan 38: Filter and break down Reports by site](../plans/38-filter-and-break-down-reports-by-site.md).
Completed by Plan 38 on 2026-11-13; see `resolution`.

## Problem

Kansoku separates the applications and properties inside one account by
`source_service` and URL `host`. An account can therefore hold several sites:
the Labs intranet at `mori://tan/tan-ng-labs` sends every site to one shared
`intranet` account, each with its own write key.

Reports cannot show those sites separately. `host` is not among
`REPORT_DIMENSION_IDS` in [`search.ts`](../../apps/web/src/features/reports/search.ts),
and `WEB_BREAKDOWNS` in
[`breakdowns.ts`](../../apps/web/src/features/reports/breakdowns.ts) has no view
grouped by it. Every Reports figure is the total of all sites in the account.
The Page filter and the Pages breakdown use `route` alone, so `/` on every site
is a single row, and a reader cannot find out how one site is doing.

Explore already offers `host` as a dimension, and kansoku's metrics routes
already group and filter by it, so the gap is in the Reports screens. An operator
checking one site, or comparing traffic between sites, has to rebuild the
report by hand in Explore.

## Requested behavior

Add `host` as a report filter and as a Web breakdown with visitors, sessions and
page views per host. A row should narrow the report to that host as other
breakdown rows do, and the filter should apply across the Web, Marketing and
Health tabs. Choose a reader-facing label, such as **Site**, during
implementation.

Define what a host means for each population. `scope.ts` classifies a dimension
as `visit` when it is the same on every event of a visit, and as `page` when it
belongs to one event. Host fits neither exactly. A page view has its own host,
while kansoku's sessions route attributes a session to its first page, and its
session key can span hosts. Blocking host on sessions, as `route` is blocked,
would leave visitors, bounce rate and duration unavailable for one site and
defeat the purpose. Honor it on sessions with first-page attribution and say so
in the interface, either through a new dimension kind or a documented use of an
existing one. When a report sends session-scoped event filters, decide
deliberately whether host stays on the event or becomes `session:host`, and
apply that choice consistently.

Distinct visitors per host cannot be summed into the account's total, so the
breakdown must not imply that they can.

This request does not change kansoku. It also does not cover cross-site visitor
identity, which depends on the browser SDK's cookie or handoff configuration, a
`source_service` report dimension, an account-wide site switcher, or
side-by-side charts of several hosts.
