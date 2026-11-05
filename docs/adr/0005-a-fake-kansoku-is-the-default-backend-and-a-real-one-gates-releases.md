---
type: Architecture Decision Record
title: A fake kansoku is the default backend and a real one gates releases
description: Development and every automated test run against a deterministic fake kansoku whose output is validated by the production wire schemas, and a rerunnable session against a real kansoku is the release gate; browser tests alone do not prove a screen looks right.
docId: ADR-5
status: Accepted
date: 2026-11-04
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-11-05T07:02:33Z
---

# A fake kansoku is the default backend and a real one gates releases

## Context

A real kansoku needs PostgreSQL, a qualified ClickHouse build, and a multi-step migration ceremony that CI cannot
run, while browser tests need exact, repeatable values. A test double can also drift from the service it imitates.

## Decision

- **`@kansoku-ui/testing` provides the fake, the backend for development and every automated test.** Its data is a
  pure function of the request: a hash of the canonical query seeds every value, with no clock, randomness, or state
  beyond the saved resources tests create.
- **There is one copy of the contract.** The fake's own tests validate its output against the same zod wire schemas
  `@kansoku-ui/api` uses in production, and contract files are refreshed from kansoku with the package's scripts.
- **A real kansoku is the release gate.** `apps/web/e2e/real/session.spec.ts` walks the production build against a
  running service. It is excluded from `test:e2e` because it needs that service and writes to it, so run it on a
  disposable stack. Kansoku's runbook asks for a new checkout with new database roots, not a shared one.
- **Someone looks at the screen.** The gate includes reading screenshots, because accessibility-tree assertions pass
  over a label painted on top of its control.

## What the gate must look at

The fake hides what is awkward about real data: its cohort names are short, it answers every day, and
every source has sessions. So a real session's step asserts what it asked for, because a kind no answer
can draw falls back to the shape's default, which still renders and would pass. Screenshots are read in
both themes, because a caption can be true in only one, as "Darker is more" was.

## Consequences

- A kansoku change reaches this repository as a contract refresh, and a real session on upgrade confirms the fake
  still tells the truth. At the first gate, against kansoku `8171b5c`, it found no mismatch.
- The first gate found five visual defects that 148 passing browser tests had not. Visual work is not accepted by
  those tests alone.
