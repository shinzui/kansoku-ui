---
type: Architecture Decision Record
title: Key events are kansoku saved ratio metrics
description: A key event (a conversion goal or an important event) is recorded as a kansoku saved ratio metric named key:<role>:<event> whose numerator is the unique users of the event and whose denominator is the unique users of page_view; kansoku-ui parses the name and shape strictly, shows at most eight, and stores nothing of its own.
docId: ADR-10
status: Accepted
date: 2026-11-06
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-11-06T15:48:00Z
---

# Key events are kansoku saved ratio metrics

## Context

The Reports page (MasterPlan 3) shows a tile per *key event*: an event that matters to the business, either a
**conversion goal** (`user_registered`, `subscription_started`) or an **important** event worth watching that is not a
goal. The tile's headline is the share of the period's visitors who did the event, and a "Converted" tile is the share
who reached any goal. Which events are key events is account state that someone chooses and that must survive a reload,
another browser and another analyst.

[ADR-7](0007-what-the-ui-deliberately-does-not-do.md) keeps kansoku-ui free of persistence of its own, and kansoku has no
"goal" resource. It does store account-scoped saved metric definitions (`/metric-definitions`), and a saved *ratio* of
unique users is exactly the tile's headline over a period: `GET /metrics/custom?metric=<name>&from&to` answers one
unbucketed value, numerator ÷ denominator, over the whole range.

## Decision

- **A key event is a saved ratio metric** named `key:<role>:<event>`, `role` being `conversion` or `important`. Its
  numerator is `{eventNames: [event], aggregation: unique_count}` and its denominator
  `{eventNames: ["page_view"], aggregation: unique_count}`, both with no property, no filters, empty `groupBy` and no
  `timeGrain`; the sides are named `<name> numerator` and `<name> denominator`. The description is the analyst's own.
  `keyEventDefinition` in `apps/web/src/features/reports/key-events/convention.ts` writes it.
- **Parsing is strict.** `parseKeyEvent` accepts a saved metric only when the name, the ratio shape and both sides are
  exactly what `keyEventDefinition` writes. A metric that uses the prefix but differs (hand-edited, filtered, another
  denominator) is not a key event; screens list it as such and draw no tile for it. `page_view` cannot be a key event
  (its rate is always 100%). When two metrics mark the same event, conversion wins over important.
- **Marking is a kansoku write in the active account**: create to mark, update (which renames) to change the role,
  delete to unmark. The saved metric stays visible and editable in `/saved-metrics`, with a badge saying why it exists.
- **At most eight key events.** Each tile costs three queries per period; eight keeps the strip readable and the load
  bounded, in the spirit of [ADR-8](0008-a-chart-may-combine-several-aggregate-answers.md)'s eight answers.
- **Key-event tiles have their own population, `conversion`**, which honours no report filter until kansoku attributes
  conversions to first-touch acquisition (`mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-5`). kansoku
  filters each event by its own request, and conversions are often sent from a server with no device, country or
  referrer, so any filter would drop them and show a false zero. See
  [ADR-9](0009-report-filters-apply-only-where-kansoku-honours-them.md) for the rule this extends.

Rejected: a kansoku-ui configuration file or database (ADR-7 excludes it, and it would not follow the account across
deployments); a new kansoku resource, or a tag field on saved metrics. The naming convention needs nothing from kansoku;
if it proves fragile (for example, people rename the metrics by hand), a tag field can be requested from kansoku then.

## Consequences

Key events live wherever the account's saved metrics live, and a kansoku export or another client sees them as ordinary
ratio metrics. The tile's headline is exact over the period because kansoku computes the ratio over the whole range; its
sparkline, daily unique users of the event, is a separate query. When IR-5 lands, the tiles switch to the acquisition
conversion measure so that filtered and unfiltered tiles share one definition, the `conversion` population honours what
`session` honours, and this record is updated; the saved ratios remain the record of which events are key events.
