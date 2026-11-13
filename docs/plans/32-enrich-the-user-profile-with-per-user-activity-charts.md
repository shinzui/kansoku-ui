---
id: 32
slug: enrich-the-user-profile-with-per-user-activity-charts
title: "Enrich the user profile with per-user activity charts"
kind: exec-plan
created_at: 2026-11-12T23:39:30Z
intention: "intention_01m79211k6exp96qd67t2b3zmx"
master_plan: "docs/masterplans/6-build-the-users-directory-and-user-profile-pages.md"
provenance:
  created_by:
    model: "claude-opus-5-5"
    harness: "claude-code"
    at: 2026-11-12T23:39:30Z
  revisions:
    - model: "claude-opus-5-5"
      harness: "claude-code"
      at: 2026-11-13T02:23:22Z
      mode: "update"
      note: "Context updated for delivered UserProfile shapes and the fake's visit-grouped histories"
    - model: "claude-opus-5-5"
      harness: "claude-code"
      at: 2026-11-13T02:42:55Z
      mode: "implement"
      note: "M1-M3 implemented: user_id filter, Activity section, real check against kansoku 2278725"
---

# Enrich the user profile with per-user activity charts

This ExecPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.
Record friction met while implementing in the friction-log bundle as it occurs (see FRICTION.md).


## Purpose / Big Picture


The user profile page (`/users/<userId>`) shows who a user is and a list of their events. A list does not answer "how engaged is this person?", "what do they use?", "how did they find us?" or "which of our goals and segments do they belong to?". Kansoku answers all of these for populations through its aggregate metric routes, and kansoku `mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-18` lets those routes select one identified user. After this plan, the profile has an "Activity" section between its identity cards and its event history:

- tiles for the chosen period (last 90 complete days by default): active days, events, page views, sessions, and revenue when the user has any;
- a calendar of the days they were active;
- what they do (their events ranked by count) and where (their pages ranked);
- how they arrive: the channel and landing page of their first visit, and their sessions by device class, browser and country;
- key events: which of the workspace's key events they have reached, and how often;
- cohorts: which saved cohorts they are in today;
- an "Open in Explore" button that opens an explorer tab already filtered to this user.

The explorer also gains the user filter, so an analyst can chart any metric for one user. To see it working: start the fake and the app, open `http://localhost:3000/users/user-001`, and compare the calendar and event ranking with the event history below them; they agree.


## Progress


- [x] M1 (2026-11-12): `user_id` in `packages/api/src/query/dimensions.ts` (`USER_ID_DIMENSION`, `userFilterGroup`), `USER_FILTER_ROUTES`/`acceptsUserFilter` in `model.ts`, operand and route checks in `bounds.ts` (`MAX_USER_ID_VALUES` = 20); the explorer's filter editor offers "user ID" on accepting routes; the fake answers `eq`/`in` user-filtered events, page views, users, sessions, acquisition and revenue from the users' histories (`packages/testing/src/fake/metrics/per-user.ts`) and refuses the filter elsewhere with `invalid_metric`. The real check in `packages/api/src/users.real.test.ts` passes against kansoku 2278725.
- [x] M2 (2026-11-12): `apps/web/src/features/users/profile/insights.tsx`: Activity section with its own complete-day period (clamped to the first active day), tiles (events, active days, page views, sessions, revenue when nonzero), the calendar, "What they do" and "Where" rankings, first-day arrival and session device/browser/country rankings.
- [x] M3 (2026-11-12): key events reached, cohort membership (eight cohorts at most), "Open in Explore", and `apps/web/e2e/users/insights.spec.ts` (8 specs). Evidence: `bun run check` clean; `bun run test` 805 passed, 5 skipped; `playwright test --project users --project explore --project charts --project saved` 194 passed and the two `calendar-quarter` scenarios failed until the calendar fix below kept long ranges unchanged, after which they pass; the `users` project was rerun after the final refactors. Light and dark screenshots read; the section was also walked against the real kansoku (account `ep29`): `user-001` showed 8 events, 4 active days, 3 page views, 1 session, revenue 49 and "First came from Direct, landing on /pricing", all agreeing with its history.


## Surprises & Discoveries


- Kansoku delivered IR-18 as the filter-only dimension `user_id`: `eq`/`neq` with one nonempty string, `in` with 1..20 strings; accepted on events, page-views, users, sessions, acquisition (first resolved user of the session), revenue, feature-adoption and custom; every other route answers `invalid_metric` ("user_id is unsupported on this metric"), and `groupBy=user_id` is `invalid_group_by`. The request read `status: completed` and kansoku plan 68 had every milestone checked; kansoku stopped its broad packaged acceptance early at its user's request, with focused acceptance passed.
- Real answers for one user are sparse (a day series has only days with events) and an unknown user gives empty points even with `timeGrain=none`, never a zero point. `/metrics/revenue` has no whole-range grain, so the revenue tile sums the day series. The fake was written to match.
- The real check: for the first user active in the last 30 days, `/metrics/events` grouped by `event_name` summed to exactly the number of history rows in the same range; `/metrics/users` answered 1; retention refused the filter; an unknown ID answered `[]`.
- The calendar kind drew one bar per weekday across the whole width when a user had one week of data, because its columns were only the weeks with data. `packages/charts` now spans the query's range when given one and lays out at least 13 week columns, left-aligned, so a short period keeps small square cells; ranges of 13 weeks or more draw exactly as before (the `calendar-quarter` visual baselines pass unchanged).
- The fake's `user-001` is dormant (last active about 93 days before today), so the default 90-day period is empty for it; it now serves as the empty-state test, and the panel tests pick a user active in the last 30 complete days from the fake's directory.


## Decision Log


- Decision: The delivered dimension is `user_id` (filter-only; `eq`, `neq`, `in` with at most 20 IDs). The UI exposes it as "user ID" in the explorer's filter editor only on routes that accept it.
  Rationale: Read from `../kansoku/docs/guides/query-metrics.md`, "Select identified users", at 2278725.
  Date: 2026-11-12

- Decision: The Activity period is a preset select (7, 30, 90 days, year to date) rather than `DateRangeControl`, clamped to the user's first active day; the first-visit arrival reads acquisition over the user's first complete UTC day.
  Rationale: As in the directory (EP-30), a page header wants one compact control; clamping avoids months of empty calendar for new users. Acquisition over the whole period would describe every session, not how the user first arrived.
  Date: 2026-11-12

- Decision: Several figures come from one answer each (events total and active days from the calendar's day series, sessions from the device breakdown, page views from the page ranking, key events from the event ranking), each captioned with its source.
  Rationale: ADR-8 allows combining answers when each figure says which it shows; reusing answers keeps the section at ten queries plus at most eight cohort checks.
  Date: 2026-11-12


- Decision: Panels use their own period control, defaulting to the last 90 complete UTC days, independent of the event history's filter.
  Rationale: Aggregates must use complete days (ADR-12), whereas the history includes today; one shared control would force one of them to be wrong.
  Date: 2026-11-12

- Decision: Check cohort membership for at most eight saved cohorts, one query each, and say how many were not checked.
  Rationale: Kansoku groups by at most two dimensions, so membership needs one query per cohort; eight matches the UI's other bounded fan-outs (ADR-8's eight answers, ADR-10's eight key events).
  Date: 2026-11-12


## Outcomes & Retrospective


Complete on 2026-11-12. A user's profile now answers how engaged they are, what they use, how they arrived, which key events they reached and which cohorts they are in, through the aggregate routes narrowed by kansoku's `user_id`; the explorer can chart any accepting metric for chosen users. The figures agree with the event history on the same page, against the fake and against a real kansoku. Reading screenshots again caught what assertions did not: the stretched calendar. No friction met the friction-log threshold. The MasterPlan's release gate then passed with two Users steps added to `apps/web/e2e/real/session.spec.ts`.


## Context and Orientation


**The repository.** kansoku-ui is a Bun workspace. `apps/web` is a TanStack Start application (React, server-rendered; server functions run on the Node server). `packages/api` holds the kansoku client and the metric query model; `packages/charts` the chart components; `packages/ui` the primitives; `packages/testing` the fake kansoku used in development and tests. Run commands from the repository root.

**The metric query model.** `packages/api/src/query/model.ts` defines `MetricQuery`: `{ route, from, to, timeGrain, groupBy, filters, ... }` where `route` is one of kansoku's metric routes (`events`, `page-views`, `users`, `sessions`, `acquisition`, `revenue`, `custom`, ...), `from`/`to` are `CalendarDate`s with `to` exclusive, `timeGrain` is `hour`, `day`, `week`, `month` or `none` (one exact answer for the whole range), `groupBy` is up to two dimensions, and `filters` is a list of `FilterGroup`s (`packages/api/src/query/filters.ts`), each `{ terms: [{ dimension, op, value }] }`, ANDed. `packages/api/src/query/dimensions.ts` lists the dimensions the UI knows (`BUILTIN_DIMENSIONS`, `ENRICHMENT_DIMENSIONS`, `SESSION_ATTRIBUTES`, and the prefixes `prop:`, `user:` for governed traits, `org:`, `session:`, `cohort:`), with `parseDimension`. `packages/api/src/query/bounds.ts` checks a query against kansoku's documented limits before sending it (for example, strict funnels accept only `user:` and `cohort` filters, see `checkStrictFilters`). `filters.ts` also has a compact text grammar (`parseFilterGrammar`, `filterGroupToGrammar`, for example `user:company_size:gt:2`) used in URLs.

**What IR-18 adds in kansoku.** A filter dimension that selects one or a few identified users by user ID after identity resolution (`eq`, `neq`, bounded `in`), on `/metrics/events`, `/metrics/page-views`, `/metrics/users`, `/metrics/sessions`, `/metrics/acquisition`, `/metrics/revenue`, `/metrics/feature-adoption` and `/metrics/custom`; routes that cannot honour it reject it. Sessions and acquisition attribute a whole session to its first resolved user. Kansoku chose the dimension's name; it is deliberately not `user:<something>`, because that prefix is for traits. Read the delivered name, operators and `in` bound in `../kansoku/docs/guides/query-metrics.md` and `../kansoku/docs/api/openapi.json`, record them in this plan's Decision Log, and use that name wherever this plan says "the user filter". Read the full request in `../kansoku/docs/improvement-requests/select-one-identified-user-in-metric-queries.md`.

**The gate.** IR-18 is delivered when its `status` is `completed`, or its kansoku `targetPlan` (in `../kansoku/docs/plans/`) shows the filter implemented with acceptance passed at kansoku HEAD; kansoku has delivered before updating the status, so read both. This plan also needs `docs/plans/31-build-the-user-profile-page-with-identity-and-event-history.md` M1: the `/users/$userId` route and its `ProfileInsights` slot in `apps/web/src/features/users/profile/insights.tsx`, a component with props `{ userId: string; profile: UserProfile }` that renders nothing until this plan fills it. `UserProfile` (from `@kansoku-ui/api`, added by `docs/plans/29-integrate-kansoku-s-users-resource-through-the-server-boundary.md`) carries `firstSeenAt` and `lastSeenAt` (both `string | null`; null for a user with identity events only, such as the fake's `user-080`, who should get the default period and the empty texts), which bound the default period sensibly for new users. EP-31 M1 is complete (2026-11-12): the slot renders `null` today.

**The fake.** `packages/testing/src/fake/` serves deterministic synthetic answers: metric routes in `packages/testing/src/fake/metrics/` produce values from a seed hashed from the canonical query (`seed.ts`, `query.ts`), so they do not follow any event list. EP-29 added `packages/testing/src/fake/users.ts`, a population of users `user-001` to `user-240` each with a deterministic event history (events with names, times, session IDs, hosts and paths, and declared properties). This plan must make the fake answer user-filtered queries from that history, so the charts agree with the history on the same page, and must not change the population, which EP-30 and EP-31 tests assert. Read histories through `historyOf(user)` and `populationOf(now)` exported from `users.ts`; the history is grouped into visits (sessions of one to six events) and its non-identity events span exactly the user's `firstActivity`..`lastActivity` (a unit test in `users.test.ts` asserts it). The fake's population depends on the UTC day of `now`, so tests pin the clock with `createFakeHandler({ now })`.

**Charts and pieces to reuse.** `MetricChart` (`packages/charts/src/metric-chart.tsx`) draws a `MetricResult` as a chosen `kind`; `calendar` is one of `CHART_KINDS` in `packages/charts/src/kinds.ts` and draws a day-grain series as a calendar heatmap. `StatTile` draws a headline value; `RankedTable` draws a grouped result as ranked rows. `metricQuery(connectionId, query)` in `apps/web/src/lib/queries.ts` runs one query. `DateRangeControl` (`apps/web/src/features/explore/date-range-control.tsx`) is the period control. Key events: `useKeyEvents()` in `apps/web/src/features/reports/key-events/use-key-events.ts` returns the workspace's key events, parsed from saved metric definitions named `key:<role>:<event>` (at most eight). Saved cohorts: `cohortsQuery(connectionId, page)`. Opening the explorer with a query: `cohort-detail.tsx` in `apps/web/src/features/cohorts/` shows the pattern, `openTab("metric", toSearch(queryOfState(state)), name)` then `navigate(links.explore(tab))`, with `createDefaultMetricState` and `queryOfState` from `@/features/explore` and `openTab` from `@/shell/tabs/store`.

**ADRs.** [ADR-3](../adr/0003-metricchart-is-the-single-chart-boundary.md): every chart goes through `MetricChart` (or the package's tile and table components) with an existing kind; absent data stays absent, so a user with no sessions shows "No sessions in this period", never a zero bar. [ADR-8](../adr/0008-a-chart-may-combine-several-aggregate-answers.md): a panel may combine up to eight bounded answers if each figure says which answer it shows; "active days" is a count of nonzero days in the events day series, and its caption says so. [ADR-10](../adr/0010-key-events-are-kansoku-saved-ratio-metrics.md): key events come only from saved definitions named `key:<role>:<event>`. [ADR-11](../adr/0011-percentiles-are-kansokus-exact-answers-and-are-never-combined.md): no percentile here. [ADR-12](../adr/0012-only-health-reports-may-include-todays-unfinished-utc-day.md): aggregate periods end at today's UTC date, exclusive. [ADR-7](../adr/0007-what-the-ui-deliberately-does-not-do.md): if a route rejects the user filter, the panel says the figure is not available for one user, and the UI does not work around it.


## Plan of Work


### Milestone 1: the user filter in the query model, explorer and fake

Add the user filter to `packages/api/src/query/dimensions.ts` as a filter-only built-in dimension (not offered for grouping unless kansoku documents grouping by it), to the grammar in `filters.ts` (its value is a string; IDs may contain `:`, so the grammar must quote or escape them; test `user-1:a` and `a@b.c` round-trips), and to `bounds.ts`: the `in` list bound, and a problem for routes kansoku documents as rejecting it. The explorer's filter editor lists dimensions from these tables; confirm it now offers "User" with a text value input, and that an explorer tab URL with the filter round-trips.

In the fake, when a metric query carries the user filter with `eq`, answer `events`, `page-views`, `users` and `sessions` from that user's history in `packages/testing/src/fake/users.ts`: count events per bucket and group (`event_name`, `route`, `host`, enrichment dimensions the history carries), page views where `isPageView`, users as 1 on active buckets, sessions by distinct session ID with the session's first event supplying its attributes. For `acquisition`, use the user's first session. For `revenue`, `feature-adoption` and `custom`, return the existing synthetic answer scaled to one user's magnitude, or an empty result, whichever the fake's structure makes simpler; the plan does not require them to match the history. Unknown user IDs give empty results, as kansoku does. Add tests in `packages/testing/src/fake/server.test.ts` that the filtered `events` day series sums to the number of history events in the same range.

Then run one representative real query (Concrete Steps): `/metrics/events` grouped by `event_name`, `timeGrain: "none"`, filtered to one seeded user, against a disposable kansoku with IR-18, parsed by the production schemas. Record the output in Surprises & Discoveries.

Acceptance: `bun run test` and `bun run check` pass; in the explorer, adding "User = user-001" to an events chart shows only that user's events; the real query passes.

### Milestone 2: activity, usage and arrival panels

Fill `ProfileInsights` in `apps/web/src/features/users/profile/insights.tsx` with an "Activity" section (`data-testid="profile-insights"`) that has its own `DateRangeControl` (default: the last 90 complete days, or from the user's first-seen date if later). Every query below carries the user filter with `eq` and the user's ID.

Tiles (`data-testid="insight-tiles"`): Events (`events`, `timeGrain: "none"`), Page views (`page-views`, `none`), Sessions (`sessions`, `measure: "count"`, `none`), Active days (the number of nonzero days in the calendar's series, captioned "days with at least one event"), and Revenue (`revenue`, `none`, shown only when nonzero).

Calendar (`data-testid="insight-calendar"`): `events`, `timeGrain: "day"`, drawn with `MetricChart` kind `calendar`.

What they do (`data-testid="insight-events"`): `events` grouped by `event_name`, `none`, as a `RankedTable` whose rows link to the event catalog with `links.event`. Where (`data-testid="insight-pages"`): `page-views` grouped by `route`, `none`, as a `RankedTable`.

How they arrive (`data-testid="insight-arrival"`): first touch from `acquisition` grouped by `channel` and then by `entry_page`, `none` (one row each for a user's first session, shown as "First came from Organic search, landing on /pricing"); and their sessions grouped by `device_class`, by `browser_family` and by `country_code`, `none`, as three compact ranked lists. If kansoku answers that a route rejects the user filter, show "Not available for a single user" in that panel.

Acceptance: with the fake, `/users/user-001` shows the tiles, a calendar whose active days match the event history's dates within the period, rankings whose top event matches the most frequent event in the history, and arrival panels; a user with no sessions in the period shows the empty texts.

### Milestone 3: key events, cohorts, Explore and tests

Key events (`data-testid="insight-key-events"`): from `useKeyEvents()`, at most eight; one `events` query grouped by `event_name`, `none`, filtered to the key event names (`in`) and the user; show each key event with "Reached 3 times, last in this period" or "Not reached in this period", conversion roles first. When the workspace has no key events, show "No key events are marked" with a link to the Reports page's key-event control.

Cohorts (`data-testid="insight-cohorts"`): the first eight saved cohorts from `cohortsQuery`; for each, one `users` query with `timeGrain: "none"`, the user filter, and `groupBy: ["cohort:<id>"]`, ending at the period's `to`; show the cohorts whose `in` group is 1 as linked badges ("In: Power users, Beta list") and say "Not in 5 other cohorts"; when there are more than eight cohorts, say "Checked 8 of 12 cohorts." Membership is evaluated at the period's end; caption it "as of <date>".

"Open in Explore" in the section header: open a metric tab with the default explorer state plus the user filter, titled with the user ID, and navigate to it.

Add `apps/web/e2e/users/insights.spec.ts` (in the `users` Playwright project): the section renders every panel for `user-001`; the calendar's active days equal the count of distinct history dates in the period; changing the period updates the tiles; "Open in Explore" opens a tab with the filter chip. Screenshot the profile in light and dark themes (set the `kansoku-ui.theme` cookie; tall viewport) and read them, checking which chart kind actually drew: a kind that cannot draw a result silently falls back to the default and still renders.

Acceptance: `bun run test:e2e -- --project users` passes; screenshots read correctly in both themes; `bun run check` and `bun run test` pass.


## Concrete Steps


Check the gate:

```bash
grep -E '^(status|targetPlan):' ../kansoku/docs/improvement-requests/select-one-identified-user-in-metric-queries.md
```

Develop and test:

```bash
bun run fake         # terminal 1
KANSOKU_BASE_URL=http://localhost:8090 KANSOKU_SERVICE_TOKEN=ksk_s_fake bun run dev   # terminal 2
open http://localhost:3000/users/user-001
bun run test -- packages/api packages/testing apps/web/src/features/users
bun run check
bun run test:e2e -- --project users
```

The real query uses a disposable kansoku at IR-18's delivering commit, set up as in `docs/plans/29-integrate-kansoku-s-users-resource-through-the-server-boundary.md` (clone to a short path, `KANSOKU_SERVER_PORT=18080`, `issue-key`, seed with `POST /v1/batch`). With the delivered dimension name in place of `<dimension>`:

```bash
curl -sS --get http://localhost:18080/metrics/events -H "Authorization: Bearer $TOKEN" \
  --data-urlencode from=2026-10-01 --data-urlencode to=2026-11-12 \
  --data-urlencode timeGrain=none --data-urlencode groupBy=event_name \
  --data-urlencode 'filter={"dimension":"<dimension>","op":"eq","value":"user-001"}' | jq .
```


## Validation and Acceptance


A reader on a user's profile sees how active they are, what they use, how they arrived, which key events they reached and which cohorts they belong to, for a period they choose, and can open an explorer tab scoped to them; the figures agree with the event history on the same page. Over the fake this is proven by the `users` Playwright project; against a real kansoku by the parent MasterPlan's release gate.


## Idempotence and Recovery


Changes are additive. The query-model change adds one dimension; existing URLs keep parsing. The fake's population is unchanged, only read. Tests are repeatable.


## Interfaces and Dependencies


Requires `docs/plans/31-build-the-user-profile-page-with-identity-and-event-history.md` M1 (the route and the `ProfileInsights` slot) and kansoku `mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-18` delivered. Uses EP-29's `UserProfile` type and fake population, which it must not change.

Produced: the user filter dimension in `packages/api/src/query/dimensions.ts`, `filters.ts` and `bounds.ts` (this plan owns the query model change), the fake's per-user metric answers, and the filled `ProfileInsights`. Consumed: `metricQuery`, `cohortsQuery`, `useKeyEvents`, `MetricChart`, `StatTile`, `RankedTable`, `DateRangeControl`, `openTab`, `links.event`, `links.explore`.
