---
type: Architecture Decision Record
title: Period cohorts and separate retention events are kansoku's answers
description: Weekly and monthly retention cohorts, and retention with a start event and a return event of its own, are asked of kansoku (IR-20) and shown as it answers them; kansoku-ui never derives a weekly or monthly cohort from daily answers, never sends period=day, and shows a notice where a kansoku predates the request.
docId: ADR-16
status: Accepted
date: 2026-11-13
timestamp: "2026-11-13T06:00:00Z"
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-11-13T06:00:00Z
---

# Period cohorts and separate retention events are kansoku's answers

## Context

The owner asked for cohort analysis modelled on an open-source analytics product: people grouped
by the week (or day, or month) they first did a start event, with the share who came back and did
a return event in each later period ([MasterPlan 7](../masterplans/7-build-the-insights-library-of-saved-analyses.md),
[EP-36](../plans/36-analyse-retention-by-daily-weekly-or-monthly-cohorts-with-start-and-return-events.md)).
kansoku's `/metrics/retention` answers daily cohorts only, and one set of filters selects both the
activity that enters a cohort and the activity that counts as coming back.

A weekly cohort's "came back in week 2" counts each person once, however many days of that week
they were active. Seven daily answers cannot give that: summing them counts a person once per
active day, and cohorts that began on different weekdays do not line up with calendar weeks.
[ADR-11](0011-percentiles-are-kansokus-exact-answers-and-are-never-combined.md) states the same
rule for percentiles: kansoku-ui never combines answers kansoku did not combine.

## Decision

- Weekly and monthly cohorts, and separate start and return events with their own filters, are
  requested from kansoku as `mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-20`.
  kansoku-ui shows them only as kansoku answers them and never derives them from daily answers.
- Until IR-20 is delivered, the query model (`period`, `startEvent`, `returnEvent`,
  `startFilters`, `returnFilters` on the retention query) and the fake follow the request's
  proposal. Every assumption about the wire is confined to `packages/api/src/query/wire.ts`,
  `packages/api/src/errors.ts` and the fake, so the delivered shape changes only those.
- `period=day` is never sent, so a daily question reaches every kansoku unchanged. A kansoku that
  refuses an IR-20 parameter (`isRetentionFeatureUnsupported`) gets a notice, not a raw error.
- A weekly or monthly query starts on its period's first day (Monday, UTC, or the 1st);
  kansoku-ui aligns `from` before sending. Saved-cohort membership and user or organization traits
  select people, so they go in the filters on both events, never in a side filter.
- The weighted average across cohorts stays allowed: cohorts are disjoint sets of people.

## Consequences

A Retention tab asks today's daily question until the analyst chooses weeks, months or an event,
and saved analyses that predate this decision open unchanged (the fields are optional). The
offset list keeps its name `days` and is read in the period's units, so older URLs and saved
documents still mean what they meant.
