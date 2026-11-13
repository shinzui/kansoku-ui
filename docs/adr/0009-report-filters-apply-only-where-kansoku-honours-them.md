---
type: Architecture Decision Record
title: Report filters apply only where kansoku honours them
description: A report filter is an equality on one report dimension; each figure declares the population its queries count, applies only the filters that population honours (sending a source to event routes as the session-scoped dimension), and says it is not available instead of showing an unfiltered number, and rates over a period are weighted by sessions.
docId: ADR-9
status: Accepted
date: 2026-11-06
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-11-06T19:40:00Z
---

# Report filters apply only where kansoku honours them

## Context

The Reports page (`/reports`, MasterPlan 3) shows many numbers for one period and lets a reader narrow all of them at
once with filters such as "Channel: Organic search" or "Device: mobile". kansoku applies a filter differently by route.
On `sessions` and `acquisition`, a filter selects whole sessions by their first-touch attributes, taken from the first
page view of the visit (`mori://shinzui/kansoku/okf/adrs/concepts/ADR-13`). On `page-views`, `users` and `custom`, a
filter selects each event by that event's own request. So `channel=organic_search` on sessions means "visits that arrived
from search", while on page views it means "page views whose own request came from a search engine", which is only the
landing page of such a visit. Both answers are valid kansoku answers, and the second looks exactly like a real number.
Since `mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-9`, those three routes also accept a session-scoped
form, `session:channel`, which selects every event of the visits whose first touch has that value.

The device class, browser, operating system and country are the same on every event of a visit, so they mean the same on
both kinds of route. A page (`route`) belongs to one event; on sessions kansoku would read it as the first page, which
`entry_page` already says.

## Decision

- **A report filter is an equality on one report dimension**, AND-ed with the others: `{dimension, value}` in the URL,
  sent as kansoku's `eq`, or `unset` when the value is null. Report dimensions are of four kinds: *acquisition*
  (`channel`, `referrer_host`, `utm_source`, `utm_medium`, `utm_campaign`, `entry_page`), *visit* (`country_code`,
  `device_class`, `browser_family`, `os_family`), *page* (`route`) and *site* (`host`, labelled Site).
- **Each figure declares its population**: `session` for the sessions and acquisition routes, `event` for page-views,
  users and custom, `both` for a figure that combines the two (views per session).
- **A figure applies only the filters its population honours.** Visit, acquisition and site dimensions are honoured
  by every population, page dimensions only by `event`; `both` honours what both honour. The rule is `honours` and
  `applyFilters` in `apps/web/src/features/reports/scope.ts`, the only place it is written.
- **On page-views, users and custom, an acquisition filter is sent as the session-scoped dimension** (`channel` →
  `session:channel`, `entry_page` → `session:entry_page`), so a source filter selects whole visits on every route.
  The rewrite is per query, by route (`scopeQuery` in `scope.ts`), because one figure may combine routes (views per
  session asks page-views and sessions with the same filters), and sessions and acquisition reject the `session:`
  form. Visit dimensions stay per event: they are the same on every event of a visit.
- **A site is an event's own host, and a session's first page's host.** A `host` filter is sent as `host` on every
  route, never as `session:host`: page-views, users and custom count each event under its own site, and sessions and
  acquisition count a visit under the site of its first page view, as kansoku attributes every session dimension. A
  visit that crosses sites within one `source_service` therefore counts toward the first site only, and the
  interface says so wherever a site filter or the Sites table is shown. Sessions are not blocked under a site
  filter, unlike a page filter, because a reader of one site needs its visits, bounce rate and session length.
- **A diagnostic count uses the route that honours a source, and one bot rule.** The Health tab counts `client_error`
  and `web_vital` through `custom`, because `events` rejects the session-scoped form and one route keeps one bot policy;
  every such query carries `is_bot:eq:false`, as a JSON Boolean, so bots a person never saw are left out.
  Figures on `sessions` omit that filter, because the route already leaves out any session containing a bot event.
- **A figure that cannot honour an active filter says so** ("Not available with a Channel filter", with the reason)
  instead of showing a number, and a table column that cannot honour it is left out with its panel naming it. A number
  computed under fewer filters than the chips show is never drawn beside one computed under all of them.
- **Rates over a period are exact.** A per-bucket rate (bounce rate, average session length) is reduced over a period
  as Σ(rate·sessions)/Σsessions with the bucket's session count (`weightedReduce` in `@kansoku-ui/charts`), never as a
  plain average of buckets, which would give a quiet day the weight of a busy one. A ratio of two answers (views per
  session) is the ratio of their totals.

- **A segment page is the report with one more filter.** The page about one value (`/reports/segment`, reached from
  any row of a Reports table) adds `{dimension, value}` to the report filters, replacing a filter on the same
  dimension, and every figure and breakdown on it follows this rule; a breakdown view grouped by the segment's own
  dimension (one row) is left out, as is a panel whose every column is blocked. A row links to the segment page under
  the filters its own numbers were computed with, so the page's headline numbers are the row's. "Filter all reports"
  turns the segment into an ordinary report filter.
- **The main chart opens on a measure the filters allow** (Visitors, else the first of Page views and Sessions that
  can honour them); a measure named in the URL is kept and says why it is not available.

## Consequences

Until kansoku implemented IR-9 an acquisition filter blocked every event figure; since
[ExecPlan 20](../plans/20-build-the-marketing-tab-and-the-segment-drill-down-page.md)'s milestone M6 (2026-11-06) only a
page filter blocks anything, and only session figures. An explorer tab opened from a filtered figure carries the
`session:` filter, which the explorer shows as "channel (first page)".

Later figures (key events, the Marketing tab, the segment page) declare a population and inherit the rule; a new
population, such as a conversion one, is added in `scope.ts` with its own row of the rule and noted here.

Key-event tiles have the population `conversion`. Since kansoku attributes conversions to first-touch acquisition
(`mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-5`, adopted by
[ExecPlan 19](../plans/19-mark-key-events-and-show-their-conversion-on-the-reports-page.md)'s M4 on 2026-11-06) it
honours exactly what `session` honours: under a filter a tile asks `/metrics/acquisition` for the conversion measures,
which select people by their first visit and credit a conversion sent from a server to that visit. Before IR-5 it
honoured nothing, because filtering a conversion by its own request would drop server-sent ones and show a false zero.
A page filter still blocks it. kansoku's acquisition route is always grouped, so a figure that needs one value for a
filtered population groups by a dimension a filter fixes (one group); see
[ADR-10](0010-key-events-are-kansoku-saved-ratio-metrics.md).
