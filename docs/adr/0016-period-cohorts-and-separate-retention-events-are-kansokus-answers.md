---
type: Architecture Decision Record
title: Period cohorts and separate retention events are kansoku's answers
description: Weekly and monthly retention cohorts, and retention with a start event and a return event of its own, are asked of kansoku (IR-20) and shown as it answers them; kansoku-ui never derives a weekly or monthly cohort from daily answers, never sends period=day, and shows a notice where a kansoku predates the request.
docId: ADR-16
status: Accepted
date: 2026-11-13
timestamp: "2026-11-13T15:30:00Z"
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
- The query model carries `period`, `startEvent`, `returnEvent`, `startFilters` and
  `returnFilters` on the retention query. kansoku delivered IR-20 with the proposed names, Monday
  weeks, calendar months, the `from` alignment rule (`invalid_retention_period`) and period-start
  cohort labels (kansoku commit `ad1b6a0`, its plan 70). The wire is confined to
  `packages/api/src/query/wire.ts`, `packages/api/src/errors.ts` and the fake, and needed no change.
- What delivery added: the default offsets depend on the period (`1,7,14,30` days, `1,2,4,8`
  weeks, `1,3,6,12` months; `DEFAULT_RETENTION_OFFSETS`), so a query key drops `days` only when
  it equals its own period's default. A side filter refusing a person or visit term (saved cohort,
  `user:*`, `org:*`, `user_id`, `session:*`) is `invalid_retention_filter`, and an invalid event
  name is `invalid_retention_event`. The shared filters and both side filters spend one budget of
  eight groups and 16,384 bytes. The bounds and the fake follow each rule.
- `period=day` is never sent, so a daily question reaches every kansoku unchanged. A kansoku that
  refuses an IR-20 parameter (`isRetentionFeatureUnsupported`) gets a notice, not a raw error.
- A weekly or monthly query starts on its period's first day (Monday, UTC, or the 1st);
  kansoku-ui aligns `from` before sending. Saved-cohort membership and user or organization traits
  select people, so they go in the filters on both events, never in a side filter.
- The weighted average across cohorts stays allowed: cohorts are disjoint sets of people.

## Consequences

A result is labelled with the period of the query it answers, not the tab's current period:
while the next answer loads the last one stays on screen, and a daily answer read as "weekly"
showed a day-7 zero as "week 7" (`useMetricResult` returns `answered` for this).

A Retention tab asks today's daily question until the analyst chooses weeks, months or an event,
and saved analyses that predate this decision open unchanged (the fields are optional). The
offset list keeps its name `days` and is read in the period's units, so older URLs and saved
documents still mean what they meant.
