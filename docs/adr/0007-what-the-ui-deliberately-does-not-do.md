---
type: Architecture Decision Record
title: What the UI deliberately does not do
description: The UI excludes authentication, persisted dashboards, administrative operations, experiment significance, SQL or ClickHouse access, chart kinds the aggregate API cannot feed, a command palette, and any change to kansoku's endpoints; gaps become requests to the owning repository.
docId: ADR-7
status: Accepted
date: 2026-11-04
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
- **Persisted dashboards and a command palette.** Neither was requested. The overview is a fixed composition, and a
  saved query is a tab's URL.

A gap found while building becomes a request to the repository that owns it, never a workaround here.

## Consequences

Reversing any of these is a new decision that supersedes this record, not an incremental feature.
