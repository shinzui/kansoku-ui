---
type: Architecture Decision Record
title: What the UI deliberately does not do
description: The UI excludes authentication, persisted dashboards, administrative operations, experiment significance, SQL or ClickHouse access, chart kinds the aggregate API cannot feed, a command palette, and any change to kansoku's endpoints; gaps become requests to the owning repository.
docId: ADR-7
status: Accepted
date: 2026-11-04
timestamp: "2026-11-12T23:55:00Z"
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-11-05T05:16:59Z
---

# What the UI deliberately does not do

## Context

An analytics UI invites requests that belong elsewhere. Recording the boundary stops each one from being re-argued
or quietly worked around.

## Decision

These are outside this application:

- **Authentication and authorization.** They belong to the operator's gateway, as
  [ADR-4](0004-a-node-server-package-and-nix2container-image-built-from-the-frozen-bun-lockfile.md) states.
- **Administrative operations.** These belong to kansoku's administrative executable.
- **SQL or ClickHouse access, and any change to kansoku's endpoints.** The UI reads and writes only through the
  published API, per [ADR-1](0001-the-start-server-is-the-only-kansoku-caller.md).
- **Experiment significance.** Kansoku does not provide it, and the UI will not invent statistics over approximate
  counts.
- **Chart kinds the aggregate API cannot feed.** A chart must be honest about the data behind it, per
  [ADR-3](0003-metricchart-is-the-single-chart-boundary.md). Combining several aggregate answers is permitted, which
  [ADR-8](0008-a-chart-may-combine-several-aggregate-answers.md) records; histograms and box plots stay excluded
  because no answer holds their data. Percentiles are kansoku's exact answers since its IR-7 and are shown as
  [ADR-11](0011-percentiles-are-kansokus-exact-answers-and-are-never-combined.md) says.
- **Site-health signals kansoku does not record.** The Health tab of the Reports page
  (`docs/masterplans/4-build-the-health-tab-of-the-reports-page.md`) reports JavaScript errors and web vitals only.
  "Pages that look broken" is excluded because kansoku's page views carry no title or HTTP status, and a path heuristic
  would miss sites that serve their 404 page at the requested URL. Rage clicks, dead clicks, failed requests and
  console errors are excluded because they come from session replay, which kansoku does not have. Stack traces, issue
  grouping and alerting are excluded because kansoku stores only sanitized error labels; error tracking is another
  product.
- **Persisted dashboards and a command palette.** Neither was requested. The overview is a fixed composition. Saved
  trends, funnels and retention analyses are kansoku's saved-analysis resource, listed on the Insights page, as
  [ADR-14](0014-saved-analyses-are-a-kansoku-resource-opened-as-tabs.md) records; any other saved query is a tab's URL.
  A layout of several charts on one page stays excluded.

A gap found while building becomes a request to the repository that owns it, never a workaround here.

## Consequences

Reversing any of these is a new decision that supersedes this record, not an incremental feature.
