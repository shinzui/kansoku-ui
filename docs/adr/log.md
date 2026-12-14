# Bundle Update Log

## 2026-12-14
* **Update**: ADR-17: a Meibo team may be copied into a static cohort on request, and refreshed only on request
* **Update**: ADR-17: Reports can be narrowed to a Meibo team, and a profile's teams link to their team pages
* **Update**: ADR-17: a Teams section measures a Meibo team as kansoku's exact answer for its members' IDs, as ORed `user_id in` terms added on the server, and refuses with `team_unavailable` when it cannot be exact

## 2026-12-12
* **Update**: ADR-17: the directory also finds an organization's members by name; typed text, never an ID, goes to Meibo, and kansoku still decides who is listed

## 2026-12-11

* **Addition**: ADR-17: People may be named from an optional Meibo directory, which narrows ADR-15

## 2026-11-28

* **Update**: ADR-12 records the explicit Today so far selection and concrete UTC dates for MCP Analytics.

## 2026-11-13

* **Update**: ADR-15: add /users/{id}/hosts and users.hosts, filter a history only by kansoku's event_name and host terms, and take its total from the site list's sum


* **Update**: ADR-16: record the delivered IR-20 (kansoku ad1b6a0): per-period default offsets, invalid_retention_filter and invalid_retention_event, the shared filter budget, and labelling a result by the period of the query it answers


* **Update**: ADR-14: record the delivered IR-19 wire (integer revisions, 200 for create and delete, analysis_revision_conflict and analysis_limit_reached) and where it is absorbed

* **Create**: Record ADR-16: period cohorts and separate retention events are kansoku's answers (IR-20), never derived from daily answers

* **Update**: ADR-14: record the rules implementation settled: unavailability read from the collection, JSON-typed documents, change detection by documents, and replaces that read the current analysis

* **Update**: ADR-15: name IR-18's delivered user_id filter, its operators and routes, and that a rejecting route's figure is shown as unavailable

* **Create**: Record ADR-15: a person view reads only kansoku's users resource (IR-17) and IR-18's user filter, shows evidence as counts and declared properties only, and never builds a user from aggregates or writes

## 2026-11-12

* **Create**: Record ADR-14: saved analyses are a kansoku resource (IR-19) holding a versioned kansoku-ui document, opened as linked analysis tabs

* **Update**: ADR-7: saved trends, funnels and retention analyses are no longer excluded; they are kansoku saved analyses as ADR-14 records, while dashboards stay excluded

## 2026-11-09
* **Create**: Record ADR-13: use server-relayed WebSockets for Live activity with bounded state and explicit recovery.

## 2026-11-08
* **Addition**: ADR-12: only Health includes partial UTC days; comparisons are withheld and requested dates survive complete-day navigation
* **Update**: ADR-9: diagnostic counts use the route that honours a source, with one bot rule per route kind
* **Update**: ADR-7: the Health tab excludes pages that look broken, replay-derived signals, and stack traces, issue grouping and alerting
* **Update**: ADR-7: percentiles are no longer excluded; they are shown as ADR-11 says
* **Addition**: ADR-11: Percentiles are kansoku's exact answers and are never combined, which supersedes ADR-7's exclusion of arbitrary percentiles

## 2026-11-07
* **Update**: ADR-4: bundle a custom production listener with validated runtime keep-alive timeouts, gateway ordering, and real socket distribution checks
* **Update**: ADR-3: period bounce headlines use session weighting through statHeadline while retaining the daily trend and waiting for complete answers

## 2026-11-06
* **Update**: ADR-9: since kansoku's IR-5 the conversion population honours what sessions honour
* **Update**: ADR-10: under a report filter, key-event tiles are kansoku's acquisition conversion rate grouped by the filtered dimension, and conversion goals add Converted and Conversion rate to the acquisition tables
* **Update**: ADR-9: since kansoku's IR-9, a source filter reaches page views, users and custom as the session-scoped dimension, so only a page filter blocks anything
* **Update**: ADR-9: a segment page is the report with one more filter, row links carry their filters, and the main chart opens on an allowed measure
* **Update**: ADR-9: key-event tiles add a conversion population that honours no report filter until IR-5
* **Addition**: ADR-10: Key events are kansoku saved ratio metrics
* **Update**: ADR-6: every package that draws UI with Tailwind classes must be a Tailwind source in the ui package's stylesheet
* **Addition**: ADR-9: Report filters apply only where kansoku honours them

## 2026-11-05
* **Update**: ADR-5: what the release gate must look at: a real session's step asserts the kind it asked for, and screenshots are read in both themes
* **Update**: ADR-3: the rules for derived series: a moving average never spans a gap, a running total exists only for additive metrics, and each is named
* **Update**: ADR-3: paired panels are how this UI shows measures with different units
* **Update**: ADR-8: a cohort series says when membership was judged, and the two recipes that answer composition and overlap
* **Update**: ADR-3: a kind is a registered definition declared against result shapes, a chart fed by several answers receives one composed result, and reductionOf is the one rule for collapsing a series
* **Addition**: ADR-8: A chart may combine several aggregate answers, which narrows ADR-7's exclusion of two-metric scatters

## 2026-11-04
* **Addition**: ADR-7: What the UI deliberately does not do
* **Addition**: ADR-6: One component package on React Aria, with Paper Mono as the only typeface
* **Addition**: ADR-5: A fake kansoku is the default backend and a real one gates releases
* **Addition**: ADR-4: A Node server package and nix2container image built from the frozen Bun lockfile
* **Addition**: Add ADR-3: MetricChart is the single chart boundary
* **Addition**: Add ADR-2: the shell owns layout, sheets, and the tab workspace
* **Addition**: Add ADR-1: the Start server is the only kansoku caller
* **Adoption**: Adopt the `architecture-decision-records` profile (`documentation.architectureDecisions`) from https://raw.githubusercontent.com/shinzui/okf-profiles/v0.20.0/package.dhall.
