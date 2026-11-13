---
id: 30
slug: build-the-users-directory-page
title: "Build the Users directory page"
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
      at: 2026-11-13T00:56:29Z
      mode: "implement"
      note: "M1 implemented: Users section, period, trait filters and breakdowns"
    - model: "claude-opus-5-5"
      harness: "claude-code"
      at: 2026-11-13T02:23:22Z
      mode: "implement"
      note: "M2-M3 implemented: identified users table, counts tiles, empty states, e2e"
---

# Build the Users directory page

This ExecPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.
Record friction met while implementing in the friction-log bundle as it occurs (see FRICTION.md).


## Purpose / Big Picture


An analyst using kansoku-ui can count visitors and draw trends, but cannot see who the identified users are. After this plan, the rail has a **Users** entry. Its page, `/users`, answers "who are our users right now" for a chosen period (the last 30 complete UTC days by default):

- headline tiles: active users; and, once kansoku's users resource is integrated, identified users, anonymous visitors, and the identified share with a bar;
- a "Who they are" panel: how active users split by each governed trait (plan, role, country, signup source, initial plan, company size), where clicking a value filters the whole page to it;
- a paged table of identified users, most recently active first, with their current traits as columns and their first and last activity, searchable by user ID, filterable by trait values and by a saved cohort, reorderable by first activity; each row opens that user's page.

The design is inspired by Dataflare's People screen (`/Users/shinzui/Keikaku/dashboards/glass-analytics/packages/dashboard/src/pages/people.ts`) but enriched with the trait breakdowns and filters kansoku can answer. To see it working: start `bun run fake` and `bun run dev`, open `http://localhost:3000/users`, change the period, click "pro" in the plan breakdown, and watch the tiles, other breakdowns and table narrow to pro users.


## Progress


- [x] M1: The Users section, the `/users` route with period and trait filters in its URL, the active-users tile, and the trait breakdown panels, from shipped `/metrics/users` features only. (2026-11-12. Evidence: `bun run check` clean; `bun run test` 47 files, 753 tests passed; `bun run test:e2e -- --project users --project shell` 48 passed, including the new `apps/web/e2e/users/directory.spec.ts` (rail entry, default period, breakdown click filters the page with pro marked, back restores, chips, period change, malformed link). Light and dark screenshots of `/users?traits=plan:pro` at 1440×1100 read: no clipped text or overflow.)
- [x] M2 (2026-11-12): The identified users table (`apps/web/src/features/users/directory/users-table.tsx`) with debounced search, order, cohort in/not-in, trait-cell filters, 50-row Relay paging and row links to `links.user`; the URL-to-kansoku mapping is `directoryInputOf` in `search.ts`.
- [x] M3 (2026-11-12): Identified users, Anonymous visitors and Identified share tiles from `userCountsQuery`, captioned "Whole period, before filters" whenever anything narrows the page; empty, no-match (with Clear filters) and unsupported-combination states. Evidence: `bun run check` clean; `bun run test` 50 files, 791 passed, 4 skipped; `playwright test --project saved --project shell --project fake --project users` 101 passed, including 16 directory specs. Light and dark screenshots of `/users?traits=plan:pro` at 1440×2400 read: no clipped text or overflowing table; monograms distinct. A probe against the disposable real kansoku (account `ep29`) showed 3 rows and tiles 3 identified / 3 anonymous for Nov 1–12.


## Surprises & Discoveries


- The fake returned `alpha`/`beta`/`gamma` for every `user:` trait except `plan`, so five of the six breakdowns looked meaningless. M1 gave the six governed traits realistic vocabularies in `packages/testing/src/fake/metrics/shared.ts` (`role`: admin, member, viewer; `country`: US, JP, DE, GB; `signup_source`: organic, referral, paid, partner; `initial_plan`: free, trial, pro; `company_size`: 1, 12, 48, 250, 1200; each with "not set"). `docs/plans/29-integrate-kansoku-s-users-resource-through-the-server-boundary.md` should draw its population's traits from these values so the table's trait cells and the breakdowns name the same things.
- Kansoku's `/users` rejects OR filters ("OR filters are not supported"), while the page ORs several values of one trait. The table sends one `in` term per trait; "Not set" together with values of the same trait has no single-term form, so the table says so (`users-unsupported`) instead of dropping a filter, and the tiles and breakdowns, which use `/metrics/users` and accept OR, still apply it.
- The first monogram (first two letters) read "US" on every fake row, because every ID starts with `user-`. Numbered IDs now use their last two digits (`user-042` → `42`); other IDs keep their first two letters.
- The fake's `/metrics/users` answers are seeded per query, so a trait's breakdown need not sum to the Active users tile. That is a property of the fake, not of the page; tests assert that figures change with filters, never that they add up.


## Decision Log


- Decision: Several values of one trait go to `/users` as one `in` term; "Not set" mixed with values of that trait is shown as unsupported in the table only.
  Rationale: kansoku's directory accepts one term per trait and no OR; dropping a filter silently would show users the chips exclude (ADR-9's principle).
  Date: 2026-11-12

- Decision: The counts tiles are custom cards, not `StatTile`.
  Rationale: `StatTile` draws a `MetricResult`; the counts are a resource read with no series, and a meter for the share is clearer than a synthetic result.
  Date: 2026-11-12


- Decision: Put Users in the rail after Explore and before Cohorts, with the lucide `UserRound` icon (Cohorts keeps `Users`).
  Rationale: The user chose "Users at /users" with its own rail entry on 2026-11-12; Cohorts stays a separate section rather than a tab of Users as in Dataflare.
  Date: 2026-11-12

- Decision: Trait breakdowns count active users over the whole period with `timeGrain=none`, one query per trait, and clicking a value adds a `user:<trait>` equality filter to the page.
  Rationale: Summing daily distinct users overcounts returning users (kansoku IR-4 exists for this). One filter model for tiles, breakdowns and table keeps the page consistent.
  Date: 2026-11-12

- Decision: The period is a preset select in the page header (last 7, 14, 30, 90 days, last month; a link's other period shows as "Custom"), resolved by the Reports page's `resolvePeriod` with the closed-day policy, rather than the explorer's `DateRangeControl`.
  Rationale: `DateRangeControl` is a sidebar form with grain and calendar controls; a page header wants one compact control, which is how Reports does it. Reusing `resolvePeriod` keeps one rule for complete UTC days (ADR-12) and one wording for clamped or invalid links.
  Date: 2026-11-12

- Decision: Trait filters live in the URL as `traits=plan:pro,country:JP,role` (a bare name is "not set"); values of one trait are ORed, different traits ANDed; only `%` and `,` are escaped in values. A breakdown row is a link to the toggled URL, so the back button undoes a click.
  Rationale: Compact and readable in the address bar, and links keep middle-click and history behaviour for free. OR within a trait lets an analyst pick "free or pro" without a second control.
  Date: 2026-11-12

- Decision: `RankedTable` in `packages/charts/src/ranked-table.tsx` gained two optional props: `isSelected` (marks a row with `data-active`, a tint and a check) and `rowOrder` (sorts by value; used for numeric `company_size`). Existing callers are unchanged.
  Rationale: The breakdowns must show which value the page is filtered to and read company size in its own order; both are presentation of an existing kind, inside the chart boundary ADR-3 names.
  Date: 2026-11-12

## Outcomes & Retrospective


Complete on 2026-11-12. `/users` answers who the identified users are for a period: active users, identified and anonymous counts with the identified share, six trait breakdowns, and a searchable, filterable, orderable table of identified users that opens each profile. Every figure comes from kansoku (`/metrics/users` and the users resource); the counts say plainly when filters do not narrow them. ADR-2 names no section list, so adding Users needed no amendment; [ADR-15](../adr/0015-a-person-view-reads-only-kansokus-users-resource.md) covers what the table may show. Remaining: the parent MasterPlan's release gate against a real kansoku, which waits on EP-32. No friction met the friction-log threshold.


## Context and Orientation


**The repository.** kansoku-ui is a Bun workspace. `apps/web` is a TanStack Start application (React, server-rendered; "server functions" declared with `createServerFn` run on the Node server and are called from the browser). Routes are files under `apps/web/src/routes/` (TanStack Router file routes; `_shell` is the layout that draws the rail, footer and page frame; `apps/web/src/routeTree.gen.ts` is generated by the dev server or build). Screens live under `apps/web/src/features/<feature>/`. `packages/api` holds the kansoku client and query model, `packages/charts` the chart components, `packages/ui` the primitives, `packages/testing` the fake kansoku. Run commands from the repository root.

**Pieces to reuse.**

- Navigation: `apps/web/src/shell/navigation.ts` defines `SectionId` and the ordered `sections` array (`{ id, title, href, icon }`, icons from `lucide-react`); `sectionForPathname` picks the active section by href prefix. The rail (`apps/web/src/shell/rail.tsx`) renders that array.
- Links: `apps/web/src/lib/links.ts` exports `links`, one typed builder per route (`links.cohorts()`, `links.cohort(id)`); screens use these, never spelled paths.
- Period: `DateRangeControl` from `apps/web/src/features/explore/date-range-control.tsx` (exported via `@/features/explore`) takes `route`, `value`, `onChange` and `wholeRange`; the cohort page uses it with `defaultCohortRange()` from `apps/web/src/features/cohorts/range.ts`, which returns the last 30 days ending at `todayUtc()` (exclusive `to`, so complete UTC days only).
- Metric queries: `MetricQuery` in `packages/api/src/query/model.ts` (`{ route: "users", from, to, timeGrain, groupBy, filters, ... }`; `from`/`to` are `CalendarDate`s from `@internationalized/date`, `to` exclusive). `timeGrain: "none"` asks kansoku for one exact answer over the whole range (kansoku's delivered IR-4). `groupBy: ["user:plan"]` groups by a governed current trait. `filters` is `FilterGroup[]` from `packages/api/src/query/filters.ts`, each `{ terms: [{ dimension, op, value }] }`; groups are ANDed. `metricQuery(connectionId, query)` in `apps/web/src/lib/queries.ts` is the TanStack Query option that runs one; `useConnection()` from `apps/web/src/lib/connection.tsx` gives the active connection ID.
- Charts: `StatTile` (`packages/charts/src/stat-tile.tsx`) draws a headline number from a `MetricResult`; `RankedTable` (`packages/charts/src/ranked-table.tsx`) draws a grouped result as ranked rows with a share bar and accepts `rowHref`; `ErrorState` and the loading states are in `packages/charts/src/states.tsx`. Import from `@kansoku-ui/charts`.
- Paging: `apps/web/src/lib/relay.tsx` has `relaySearchSchema`, `pageFromSearch` and `PageControls` for Relay connections; `apps/web/src/features/cohorts/members-preview.tsx` is a short example.
- Reports as a layout model: `apps/web/src/features/reports/web-tab.tsx` and `headline-strip.tsx` show how a page composes tiles and panels with `data-testid`s that tests read.

**Governed traits.** Kansoku declares exactly six user traits: `plan`, `signup_source`, `initial_plan`, `country`, `role` (strings) and `company_size` (a nonnegative integer). They are current values ("latest set wins"), so they reclassify history: a user who is pro today counts as pro for last month too. Say so in a one-line caption under the breakdowns. Users without a trait group under `null`; show it as "Not set". `company_size` is numeric; group it as kansoku returns it, sorted by value, not by count.

**What arrives from EP-29.** `docs/plans/29-integrate-kansoku-s-users-resource-through-the-server-boundary.md` provides, once complete: types `UserSummary` (`userId`, `traits`, `firstSeenAt`, `lastSeenAt`; the two times are `string | null`, null for a user with identity events only, whom kansoku sorts last and who appears only when no period restricts the directory), `UserDirectoryInput` (`from`, `to`, `search`, `order: "last_seen" | "first_seen"`, `traits: FilterTerm[]`, `cohort: { id, op }`) and `UserCounts` (`identified`, `anonymous`) from `@kansoku-ui/api`; and query options `usersQuery(connectionId, input & { page })` and `userCountsQuery(connectionId, { from, to })` in `apps/web/src/lib/queries.ts`. The directory lists identified users only; anonymous visitors are counted, never listed. EP-29 is complete: the counts are kansoku's `/users/activity-counts`, which take only the range and `includeBots`, so trait and cohort filters never narrow them (M3's "Whole period, before filters" caption applies). Kansoku returns a row's traits keyed alphabetically; `GOVERNED_TRAITS` from `@kansoku-ui/api` gives the display order. Kansoku's page size is at most 100. The fake's directory is `user-001`..`user-240`, and its counts add up to its `/metrics/users` answer.

**What EP-31 adds.** `docs/plans/31-build-the-user-profile-page-with-identity-and-event-history.md` adds `/users/$userId` and `links.user(userId)`. If it has not landed when M2 is done, add `links.user` and a placeholder route that renders the user ID and a "Back to users" link, and let EP-31 replace the placeholder.

**ADRs.** [ADR-1](../adr/0001-the-start-server-is-the-only-kansoku-caller.md): data arrives only through server functions, cached per connection. [ADR-2](../adr/0002-the-shell-owns-layout-sheets-and-the-tab-workspace.md): the rail alone navigates; a page may render a right-sidebar panel through `<RightSidebarContent>` but does not need one here. [ADR-3](../adr/0003-metricchart-is-the-single-chart-boundary.md): charts come from `@kansoku-ui/charts` components fed with kansoku results; absent data stays absent, never zero. [ADR-6](../adr/0006-one-component-package-on-react-aria-with-paper-mono.md): primitives (`Table`, `Badge`, `Input`, `Select`, `Button`, `Skeleton`) come from `@kansoku-ui/ui/components/*`. [ADR-8](../adr/0008-a-chart-may-combine-several-aggregate-answers.md): the identified share combines two answers and must say which. [ADR-9](../adr/0009-report-filters-apply-only-where-kansoku-honours-them.md) is about the Reports page, but its principle holds here: a filter applies only where kansoku honours it, and a figure that cannot honour it says so rather than showing an unfiltered number. [ADR-12](../adr/0012-only-health-reports-may-include-todays-unfinished-utc-day.md): periods are complete UTC days; last activity in the table may still be today, because it is a resource read, not an aggregate.


## Plan of Work


### Milestone 1: the section, period, filters and trait breakdowns (no prerequisite)

Add `"users"` to `SectionId` and `{ id: "users", title: "Users", href: "/users", icon: UserRound }` to `sections` in `apps/web/src/shell/navigation.ts`, between Explore and Cohorts. Add `links.users(search?)` to `apps/web/src/lib/links.ts`. Fix any test that counts rail entries (search `apps/web/src/shell` and `apps/web/e2e/shell` for the section list).

Create `apps/web/src/features/users/directory/search.ts` with the page's URL search schema (zod): `from` and `to` (`YYYY-MM-DD`, defaulting to the last 30 complete days), `traits` (up to eight `{ trait, value }` equalities, encoded compactly, for example `traits=plan:pro,country:JP`, with the trait limited to the six governed names and `company_size` parsed as a number), and, reserved for M2, `q` (search text), `order`, `cohort`, `cohortOp`, and the Relay page fields from `relaySearchSchema`. Write `toFilterGroups(search)` that turns trait equalities into `user:<trait>` `eq` filter groups. Unit-test parsing, defaults, bad values dropped rather than erroring, and the filter conversion.

Create the route `apps/web/src/routes/_shell/users/index.tsx` that validates search with that schema and renders `UsersPage` from `apps/web/src/features/users/directory/users-page.tsx`. The page header reads "Users" with the sentence "Identified users and how much of your traffic is still anonymous." and the period control on the right. Under it, a tile strip (`data-testid="users-tiles"`) with "Active users" (`data-testid="tile-active-users"`): `/metrics/users`, `timeGrain: "none"`, the period, and the trait filters, drawn with `StatTile`. Under that, a "Who they are" panel (`data-testid="panel-traits"`) holding one `RankedTable` per trait (`data-testid="trait-<name>"`), each from `/metrics/users`, `timeGrain: "none"`, `groupBy: ["user:<name>"]`, the period, and the trait filters except the one on the trait itself (so the plan breakdown still shows all plans while filtered to `plan:pro`, with the selected value highlighted). Clicking a row toggles that equality in the URL. Active filters show as removable chips above the tiles (`apps/web/src/features/reports/filter-chips.tsx` is a model; do not import Reports types into Users). Each panel shows its own loading, empty and error state; a trait with no values in the period says "No active users have this trait set."

Acceptance: with `bun run dev` and the fake, `/users` shows the rail entry highlighted, the Active users tile, and six breakdowns; clicking "pro" under plan adds a `plan:pro` chip, changes the tile, and keeps the plan breakdown showing all plans with pro highlighted; the browser back button restores the previous state. `bun run check` and `bun run test` pass.

### Milestone 2: the identified users table (requires EP-29 complete)

Below the breakdowns, add an "Identified users" panel (`data-testid="panel-users"`) with a toolbar and a table. The toolbar has a search input (debounced 300 ms, writes `q` to the URL, `aria-label="Search users by ID"`), an order select ("Most recently active", "Newest first" for first activity), and a cohort select listing saved cohorts from `cohortsQuery` with "in" and "not in" (writes `cohort` and `cohortOp`). Map the URL to `UserDirectoryInput`: period as `from`/`to` (users active in the period), `search`, `order`, trait filters as `FilterTerm`s, and the cohort. Changing any of these resets paging.

The table (`data-testid="users-table"`, built with the `Table` primitive) has columns: User (a monogram avatar whose hue is derived from a hash of the ID, and the ID itself in the monospace face, linking with `links.user(userId)`), one column per governed trait that has at least one value on the current page (in the order plan, role, country, company size, signup source, initial plan; `—` when a user lacks it; plan as a `Badge`), First seen (formatted date and time in UTC), and Last seen (relative time from `formatRelativeTime` in `apps/web/src/lib/format.ts`, with the absolute UTC time as its `title`). The panel subtitle states what is shown, for example "Identified users active from 13 Oct to 12 Nov, most recently active first." Use `PageControls` for paging, 50 rows per page.

Clicking a trait cell adds that equality to the page filters, the same as clicking a breakdown row, so the table, tiles and breakdowns stay in agreement.

Acceptance: against the fake, the table shows 50 users ordered by last activity; searching `user-01` shows only IDs containing it; choosing "Newest first" reorders; choosing a cohort with "in" shows only its members; clicking a user opens `/users/<id>`; clicking a plan badge adds the plan chip and every figure on the page narrows.

### Milestone 3: identified and anonymous tiles, empty states, and tests

Add three tiles to the strip, from `userCountsQuery` for the period: "Identified users" with caption "Signed in at least once", "Anonymous visitors" with caption "Never identified", and "Identified share" as identified divided by identified plus anonymous with a thin bar and a caption naming both sources (ADR-8). The counts are not narrowed by trait or cohort filters if kansoku's counts do not accept them (anonymous visitors have no traits); when filters are active, show these three tiles with the caption "Whole period, before filters" rather than hiding or silently mixing them (the ADR-9 principle).

Empty states: no identified users at all says "No identified users yet. Users appear here after your app calls identify with a user ID." with a link to kansoku's identity guide text in the About sheet if one exists, otherwise plain text; no match for the filters says "No users match these filters." with a "Clear filters" button. Errors use `ErrorState`.

Add Playwright tests in a new project directory `apps/web/e2e/users/` (register a `users` project in `apps/web/playwright.config.ts`, copying the `reports` project entry): the rail entry navigates; the default period loads every tile and breakdown; a breakdown click filters everything; search, order, cohort and paging work; a row opens the profile URL. Take screenshots of the page in light and dark themes (set the `kansoku-ui.theme` cookie; `emulateMedia` does not switch the theme) with a tall viewport, because the shell scrolls inside its own pane; read them for clipped text, overflowing tables and unreadable badges.

Acceptance: `bun run test:e2e -- --project users` passes; both screenshots read correctly; `bun run check` and `bun run test` pass.


## Concrete Steps


```bash
bun install
bun run fake         # terminal 1: the fake kansoku on port 8090
KANSOKU_BASE_URL=http://localhost:8090 KANSOKU_SERVICE_TOKEN=ksk_s_fake bun run dev   # terminal 2: http://localhost:3000
open http://localhost:3000/users
```

```bash
bun run test -- apps/web/src/features/users
bun run check
bun run test:e2e -- --project users
```

Expected Playwright tail:

```text
  N passed (…)
```


## Validation and Acceptance


After M1, the Users rail entry opens a page whose tiles and six trait breakdowns change with the period and with clicked trait values, using only shipped kansoku features. After M2, the identified users table lists, searches, filters, orders and pages users and links to their profiles. After M3, the identified, anonymous and share tiles appear with honest captions, empty states read correctly, and the `users` Playwright project passes with screenshots read in both themes. The parent MasterPlan's release gate then repeats this against a real kansoku.


## Idempotence and Recovery


All changes are additive except the navigation list, which gains one entry. URL search parsing drops bad values instead of failing, so old or hand-edited URLs still render. Rerunning tests is safe; the fake is deterministic.


## Interfaces and Dependencies


M1 has no prerequisite. M2 and M3 require `docs/plans/29-integrate-kansoku-s-users-resource-through-the-server-boundary.md` complete (the users resource is integrated and its real check passed), which itself requires kansoku `mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-17`.

Produced for other plans: the `users` section and `links.users(search?)`; the directory's URL search schema in `apps/web/src/features/users/directory/search.ts`, which `docs/plans/31-build-the-user-profile-page-with-identity-and-event-history.md` may use to build a "Back to users" link that preserves the directory's state. Consumed: `UserSummary`, `UserDirectoryInput`, `UserCounts`, `usersQuery`, `userCountsQuery` (EP-29); `links.user` (EP-31, or this plan's placeholder); `metricQuery`, `cohortsQuery`, `DateRangeControl`, `StatTile`, `RankedTable`, `PageControls` (existing).
