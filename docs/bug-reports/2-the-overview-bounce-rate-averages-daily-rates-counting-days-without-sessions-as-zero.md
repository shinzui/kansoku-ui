---
type: Bug Report
title: The Overview bounce rate averages daily rates, counting days without sessions as zero
description: The Overview's Bounce rate tile shows the unweighted mean of 30 daily bounce rates, including the 0 kansoku answers for days with no sessions, so it reads 29.8% where the Reports page and kansoku's own period answer give 65.4%.
generated:
  by: process:claude-code
  at: "2026-11-07T15:40:00Z"
bugId: BUG-2
status: reported
severity: degraded
workaround: >-
  Read the bounce rate from the Reports page's Bounce rate tile, which is weighted by each day's
  sessions and matches kansoku's `timeGrain=none` answer. The Overview's sparkline (one point per
  day) is still right; only its headline number and its "previous 30 days" delta are wrong.
origin: mori://tan/tan-ng-labs/plans/15-deploy-kansoku-ui-to-the-intranet-as-a-login-protected-app
affects: mori://shinzui/kansoku-ui/packages/@kansoku-ui/web
affectedVersion: unreleased
environment: >-
  Observed on the Nagare intranet at b9a2dd9232679764043b7a940af0e6191cb1ffdf against kansoku
  7a754743314a5a88a4f63db0d1aaad3127342e80. apps/web/src/features/overview and
  packages/charts/src/stat-tile.tsx are unchanged at 6e428852d0a5b043fbdf31ea336bf57a957a7aac.
  It shows on any account with uneven daily traffic, and most on one with days without sessions.
observed: >-
  On 2026-11-06 the Overview showed a 27.7% bounce rate while the Reports page showed 65.6% for the
  same 30 days. Recomputed from kansoku on 2026-11-07 for 2026-10-09 to 2026-11-07: GET
  /metrics/sessions?measure=bounce_rate&timeGrain=day answers all 30 days, 15 of them with no
  sessions and a value of 0. The mean of the 30 daily values is 0.298 (the Overview's 29.8%). The
  rates weighted by each day's sessions (191 in total) give 0.654, and
  measure=bounce_rate&timeGrain=none answers 0.6544502617801047 (the Reports page's 65.4%).
expected: >-
  One bounce rate for the period: the share of the period's sessions that bounced. That is the
  definition on the Reports page (apps/web/src/features/reports/reports-layout.tsx, "exact over
  the period, weighted by each day's sessions"), and it is kansoku's own answer for the period
  with `timeGrain=none`. The two pages should show the same number for the same period.
reproduction:
  - "Use a kansoku account whose sessions are uneven across days, with some days having none (the intranet's `intranet` account between 2026-10-09 and 2026-11-07 is one)."
  - "Open the Overview and read the Bounce rate tile (the last 30 days)."
  - "Open Reports for the same 30 days and read its Bounce rate tile; observe a different, larger number."
  - "Query kansoku: `GET /metrics/sessions?measure=bounce_rate&timeGrain=day` and `measure=count&timeGrain=day` for the period. Observe that a day with no sessions has a bounce rate of 0, and that the plain mean of the daily values equals the Overview's number."
  - "Query `GET /metrics/sessions?measure=bounce_rate&timeGrain=none` for the period and observe that it equals the Reports page's number and the session-weighted mean."
reviews:
  - kind: model
    reviewer: process:claude-code
    reviewed_at: "2026-11-07T15:40:00Z"
    document_timestamp: "2026-11-07T15:40:00Z"
    scope: content-and-metadata
    outcome: commented
    provider: anthropic
    model: claude-opus-5-5
    effort: unspecified
    context: >-
      Author review from the code paths named here and kansoku's answers on 2026-11-07 for
      2026-10-09 to 2026-11-07 (day-grain bounce rate and count, and timeGrain=none), recomputed
      both ways. No independent verification is claimed.
---

# The Overview bounce rate averages daily rates, counting days without sessions as zero

**Reported by:** a `claude-code` session deploying kansoku-ui on the Nagare intranet,
`mori://tan/tan-ng-labs/plans/15-deploy-kansoku-ui-to-the-intranet-as-a-login-protected-app`, at
`b9a2dd9232679764043b7a940af0e6191cb1ffdf`.

## What happens

The Overview's Bounce rate tile (`apps/web/src/features/overview/queries.ts`, id `bounce-rate`)
asks kansoku for `sessions`, `measure: "bounce_rate"`, at day grain, and sets `aggregate:
"average"`. `StatTile` passes that on as `statAggregate`, and `headlineOf` in
`packages/charts/src/stat-tile.tsx` then sums the daily values and divides by their count. The
"previous 30 days" delta compares two numbers computed the same way.

That is wrong for a rate in two ways:

- **Every day counts the same.** A day with one bounced session weighs as much as a day with fifty.
- **Days without sessions count as 0%.** kansoku answers every day in the range, and gives a day
  with no sessions a bounce rate of 0, so a quiet account's headline is pulled toward zero.

The intranet's numbers for 2026-10-09 to 2026-11-07:

| Computation | Value |
| --- | --- |
| Mean of the 30 daily rates (the Overview) | 29.8% |
| Mean of the 15 days that had sessions | about 59.6% |
| Daily rates weighted by sessions, 191 in total (the Reports page) | 65.4% |
| kansoku, `timeGrain=none` | 65.4% |

The Reports page already does this right. `sessionRate` in
`apps/web/src/features/reports/figures.ts` asks for the sessions count as well, and weights each
day's rate by it (`weightedReduce` in `packages/charts/src/transform/reduce.ts`).

## Why it matters

It is the headline number on the home page, and it disagrees with the Reports page by a factor of
two with no explanation. Whichever number a reader trusts, the other makes the product look wrong.

## Suggested fixes, for the owner to decide

1. Give the Overview tile the Reports page's weighting: fetch the day-grain sessions count beside
   the rate and reduce with `weightedReduce`, for the headline and for the previous period.
2. Or ask kansoku for the headline directly with `timeGrain=none`, which kansoku 7a75474 answers,
   and keep the day-grain query for the sparkline only.
3. Consider making `statAggregate: "average"` unavailable for `valueKind: "ratio"`, so the next
   rate tile cannot repeat this. The Overview's Active users tile also uses `"average"`. As the
   average of daily active users that is a defensible number, but it is labelled only "Active
   users", and it is not part of this report.

## Workaround

Read the bounce rate on the Reports page.
