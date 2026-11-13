---
id: 31
slug: build-the-user-profile-page-with-identity-and-event-history
title: "Build the user profile page with identity and event history"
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
      mode: "implement"
      note: "M1-M3 implemented: profile route, cards, event history, member links, e2e"
---

# Build the user profile page with identity and event history

This ExecPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.
Record friction met while implementing in the friction-log bundle as it occurs (see FRICTION.md).


## Purpose / Big Picture


After this plan, every identified user has a page in kansoku-ui at `/users/<userId>`. It answers "who is this person and what did they do?":

- a header with the user ID, a copy button, how many events kansoku holds for them, and when they were first and last active;
- a **Traits** card listing each current trait with when it was set and whether it was set or only initialized at signup ("set once");
- an **Identity** card saying how kansoku linked this person's devices (counts of cookies, devices, fingerprints and email hashes, never the values), how many anonymous visitors were stitched to them, and that this is inferred, not authenticated;
- an **Organisation** card when the user belongs to one;
- an **Event history**: their events newest first, grouped by session, with time, event name, page and declared properties, filterable by event name and period, and paged.

The page is reached from the Users directory, from any cohort's member list, and by URL. Dataflare's person page (`/Users/shinzui/Keikaku/dashboards/glass-analytics/packages/dashboard/src/pages/people.ts`, the `personPage` part) is the starting point; the trait timing, identity evidence, session grouping and filters are additions kansoku can answer. To see it working: start the fake and the app (Concrete Steps), open `http://localhost:3000/users/user-001`, filter the history to `page_view`, and page back and forth.


## Progress


- [x] M1 (2026-11-12): `apps/web/src/routes/_shell/users/$userId.tsx` and `apps/web/src/features/users/profile/profile-page.tsx`: breadcrumb, header with monogram and Copy ID, Traits, Identity and Organisation cards, a 404 not-found state, and the empty `ProfileInsights` slot (`insights.tsx`) between the cards and the history.
- [x] M2 (2026-11-12): `history.tsx`: newest-first history with session divider rows, an event-name filter (the explorer's `EventPicker` in a popover, up to 20 names), a period select through today, 50-row Relay paging, property popovers, all in the route's search params.
- [x] M3 (2026-11-12): Cohort member entries link to `links.user`; directory rows link too (EP-30). `apps/web/e2e/users/profile.spec.ts` (9 specs) passes with the rest of the `users` project; light and dark screenshots of `/users/user-001` read without clipping. A probe against the disposable real kansoku showed `user-001`'s stitched pre-login page view, evidence "1 browser cookie, 1 device ID and 1 email hash", `org_acme`, and the slash ID `user-003/eu` round-tripping through the route.


## Surprises & Discoveries


- TanStack Router round-trips a user ID containing `/` through `$userId` (`/users/user-003%2Feu` renders `user-003/eu` and requests kansoku's `/users/user-003%2Feu`), so no custom encoding was needed; verified against the real kansoku.
- The first screenshots showed a session divider above every history row: the fake gave each event its own session. `packages/testing/src/fake/users.ts` now builds histories as visits of one to six events, and a unit test checks that every fake history agrees with the directory's first and last activity.
- Short property text could overflow its cell; it now truncates, with the full text as its title, and longer text opens a popover.


## Decision Log


- Decision: The event filter reuses the explorer's `EventPicker` (catalog names, searchable, multiple) inside a popover, rather than a `Combobox`.
  Rationale: It already lists the catalog with version notes and supports several selections; a multi-select Combobox does not exist in `@kansoku-ui/ui`.
  Date: 2026-11-12

- Decision: Trait and history times use the app's `en-US` UTC format (`Oct 13, 2026, 03:16 UTC`) via new `formatInstant` and `formatInstantDay` in `apps/web/src/lib/format.ts`.
  Rationale: Every date on screen is formatted there with one fixed locale so server and browser renders agree.
  Date: 2026-11-12


- Decision: The profile is a route, not a right-hand sheet.
  Rationale: A user page is linked from several sections and bookmarked; ADR-2's sheet is for inspecting a detail without leaving a page within one section.
  Date: 2026-11-12

- Decision: The history shows all retained history by default, not the directory's period.
  Rationale: The page is about one person; the most recent events are what a reader wants first, and kansoku's history route pages newest first without needing a range.
  Date: 2026-11-12


## Outcomes & Retrospective


Complete on 2026-11-12. Every identified user has a page at `/users/<id>`, reached from the directory, cohort member lists or a link, showing current traits with when and how they were set, how kansoku linked the person (counts only), stitched visitors, organisation, and a filterable, paged history grouped by session; unknown and erased users get a clear not-found state. The `ProfileInsights` slot awaits `docs/plans/32-enrich-the-user-profile-with-per-user-activity-charts.md`, which is blocked on kansoku IR-18. Reading screenshots found two defects that every DOM assertion passed (per-row session dividers from the fake, overflowing property text). No friction met the friction-log threshold.


## Context and Orientation


**The repository.** kansoku-ui is a Bun workspace. `apps/web` is a TanStack Start application (React, server-rendered; server functions declared with `createServerFn` run on the Node server and are called from the browser). Routes are files under `apps/web/src/routes/` (TanStack Router file routes; `_shell` is the layout with the rail and footer; `apps/web/src/routeTree.gen.ts` is regenerated by the dev server or build). Screens live under `apps/web/src/features/<feature>/`. `packages/api` is the kansoku client and types, `packages/charts` the chart components, `packages/ui` the primitives (`Card`, `Table`, `Badge`, `Button`, `Tooltip`, `Popover`, `Select`, `Combobox`, `Skeleton`, `Empty`, `Breadcrumb` under `@kansoku-ui/ui/components/*`), `packages/testing` the fake kansoku. Run commands from the repository root.

**Users, traits and identity in kansoku.** An identified user is someone kansoku resolved to an explicit user ID; anonymous visitors are not listed and have no profile. Kansoku resolves identity conservatively: it links a browser cookie, device ID, fingerprint or email hash to a user only when the evidence is unambiguous, and it then counts that browser's earlier anonymous events as the user's ("stitched" events). Traits are six governed fields (`plan`, `signup_source`, `initial_plan`, `country`, `role`, and numeric `company_size`) set by `identify` events ("set", latest wins) or `identify_once` ("set once", only if never set). They are current values. The upstream decisions are `mori://shinzui/kansoku/okf/adrs/concepts/ADR-5` (identity resolution) and `mori://shinzui/kansoku/okf/adrs/concepts/ADR-16` (traits and erasure); erased users return 404.

**What arrives from EP-29.** `docs/plans/29-integrate-kansoku-s-users-resource-through-the-server-boundary.md` provides, once complete, from `@kansoku-ui/api`: `UserProfile` (`userId`; `traits` as a map from trait name to `{ value, observedAt, origin: "set" | "set_once" }`; `firstSeenAt`; `lastSeenAt`; `eventCount`; `evidence` as counts by kind `cookie`, `device`, `fingerprint`, `email_hmac`, `email_sha256`; `stitchedAnonymousSubjects`; `organization` as `{ organizationId, traits } | null`, kansoku's one current membership) and `UserEvent` (`eventId`, `eventName`, `occurredAt`, `source`, `sourceService`, `sessionId` (non-null strings), `host`, `path` (nullable), `isPageView`, `properties`). `firstSeenAt` and `lastSeenAt` are `string | null`: a user with identity events only (in the fake, `user-080`, `user-160`, `user-240`) has no activity, so the header says "No activity yet" rather than a date. `GOVERNED_TRAITS` from `@kansoku-ui/api` gives the six traits in display order (kansoku returns them keyed alphabetically). In the fake, every tenth user (`user-004`, `user-014`, ...) has `set_once` traits, and every history starts with a stitched page view and an `identify` event at signup. (EP-29 is complete; its Surprises & Discoveries list how kansoku's wire differs from the first draft of these types.); and from `apps/web/src/lib/queries.ts`, `userQuery(connectionId, userId)` and `userEventsQuery(connectionId, userId, { from?, to?, eventNames?, page })`. A missing user surfaces as a `KansokuError` (`packages/api/src/errors.ts`) with status 404. If EP-29 recorded that kansoku omitted a field (for example the set/set-once origin), its Decision Log says so; render what exists and omit the rest without placeholders. The fake kansoku's population has users `user-001` to `user-240` with deterministic traits and histories, and behavioural cohort members are drawn from it.

**Existing pieces to reuse.** `links` in `apps/web/src/lib/links.ts` (add `user`); `useConnection()` in `apps/web/src/lib/connection.tsx`; `formatRelativeTime` and `formatNumber` in `apps/web/src/lib/format.ts`; `PageControls`, `pageFromSearch` and `relaySearchSchema` in `apps/web/src/lib/relay.tsx`; `ErrorState` from `@kansoku-ui/charts`; `toast` from `@kansoku-ui/ui/components/sonner` for "Copied"; `schemaCatalogQuery(connectionId)` in `apps/web/src/lib/queries.ts` for the list of known event names; `links.event(name)` opens an event's catalog page. `apps/web/src/features/cohorts/members-preview.tsx` renders cohort member IDs as plain `<li>` text today. `apps/web/src/features/cohorts/cohort-detail.tsx` is a model of a detail page with a not-found state.

**What the directory adds.** `docs/plans/30-build-the-users-directory-page.md` adds the Users rail section, `links.users(search?)`, and the directory's search schema in `apps/web/src/features/users/directory/search.ts`. If its M2 landed first it may have added `links.user` and a placeholder `/users/$userId` route; replace that placeholder here. If it has not, add `links.user` here and leave the directory to link to it.

**ADRs.** [ADR-1](../adr/0001-the-start-server-is-the-only-kansoku-caller.md): data only through server functions, cached per connection. [ADR-2](../adr/0002-the-shell-owns-layout-sheets-and-the-tab-workspace.md): the rail navigates; this is a route under the Users section. [ADR-6](../adr/0006-one-component-package-on-react-aria-with-paper-mono.md): primitives from `@kansoku-ui/ui`; Paper Mono is the only face. [ADR-7](../adr/0007-what-the-ui-deliberately-does-not-do.md): nothing kansoku does not return is shown or inferred; identifier values and undeclared properties are never displayed because kansoku never sends them. [ADR-12](../adr/0012-only-health-reports-may-include-todays-unfinished-utc-day.md) restricts aggregates to complete days; the event history is not an aggregate and shows today's events.


## Plan of Work


### Milestone 1: route, header and cards

Add `links.user(userId)` returning `{ to: "/users/$userId", params: { userId } }`. Create `apps/web/src/routes/_shell/users/$userId.tsx` rendering `UserProfilePage` from `apps/web/src/features/users/profile/profile-page.tsx`. User IDs can contain characters such as `@`, `/` and `:`; confirm with a test that TanStack Router round-trips `a/b@c:d` through the path parameter, and if it does not, encode the ID in the link builder and decode in the route.

The page starts with a breadcrumb "Users › <userId>" (`Breadcrumb` primitive; "Users" links to `links.users()`). The header (`data-testid="profile-header"`) shows a large monogram (first two alphanumeric characters of the ID, background hue from a hash of the ID; share the helper with the directory by putting it in `apps/web/src/features/users/avatar.tsx`), the ID as the title, the line "Identified user · 1,284 events · first seen 13 Oct 2026, last seen 10 min ago", and a "Copy ID" button that writes the ID to the clipboard and toasts "Copied".

Below it, a responsive grid of cards. **Traits** (`data-testid="card-traits"`): each of the six governed traits in a fixed order, its value, and in muted text "set 3 days ago" or "set once, 13 Oct" (absolute date in a tooltip); traits the user lacks appear at the bottom as "Not set" in muted text so the reader sees what kansoku could hold. **Identity** (`data-testid="card-identity"`): first and last seen with absolute UTC times; linked evidence in words, for example "Linked by 2 browser cookies, 1 device ID and 1 email hash", omitting zero kinds; "3 anonymous visitors stitched to this user; their earlier events appear in the history"; and the caption "Kansoku infers identity from these signals. It is not authentication." **Organisation** (`data-testid="card-organization"`, only when present): organisation ID and its traits.

Below the cards, render `<ProfileInsights userId={…} />` from `apps/web/src/features/users/profile/insights.tsx`, which in this plan returns `null`. `docs/plans/32-enrich-the-user-profile-with-per-user-activity-charts.md` fills it; keep its props to `{ userId: string; profile: UserProfile }`.

Not found: when `userQuery` fails with status 404, show "No identified user ‘<id>’ in this connection." and "Anonymous visitors and erased users have no profile." with a link back to Users. Other errors use `ErrorState`. Loading uses `Skeleton`s shaped like the cards.

Acceptance: with the fake, `/users/user-001` shows the header and cards with the fake's values; a user with no organisation shows no Organisation card; `/users/nobody` shows the not-found state; the copy button copies.

### Milestone 2: the event history

Below the insights region, an "Event history" card (`data-testid="card-history"`) with a toolbar and a table. The toolbar has an event-name multi-select (a `Combobox` fed by `schemaCatalogQuery`'s event names, up to 20 selections), a period select ("All history", "Last 7 days", "Last 30 days", "Last 90 days", ending at tomorrow's UTC date so today's events are included, since this is not an aggregate), and a count line "Showing 50 of 1,284 events" when the filter is empty (otherwise "Filtered by 2 events"). Put the filter and page state in the route's search params (`events`, `period`, and the Relay fields) so a filtered history is linkable.

The table (`data-testid="history-table"`) has columns Time (date and time in UTC, relative time in a tooltip), Event (the name in a monospace `Badge`, linking to `links.event(name)`; page views use a quieter badge), Page (`host` and `path`, with the host muted and omitted when it equals the previous row's), and Properties (`key: value` pairs separated by commas, truncated to one line; clicking a truncated cell opens a `Popover` with all pairs as a definition list). When consecutive rows have different `sessionId`s, insert a full-width divider row "Session · started 29 Oct 03:16 · 6 events on this page" so a reader sees visits; when `sessionId` is null, no divider. Events kansoku stitched from anonymous activity look the same as any other; the Identity card explains why they are there. Page with `PageControls`, 50 rows per page.

Acceptance: with the fake, the history shows 50 events newest first with session dividers; filtering to `page_view` shows only page views; "Last 7 days" narrows; paging forward then back returns the same first page; a long property value opens in a popover.

### Milestone 3: links in and tests

In `apps/web/src/features/cohorts/members-preview.tsx`, render each member ID as a `Link` with `links.user(id)`. If the directory's table exists, make sure its rows use `links.user`; if `docs/plans/30-build-the-users-directory-page.md` added a placeholder route, delete it in favour of this one.

Add `apps/web/e2e/users/profile.spec.ts` (and the `users` Playwright project in `apps/web/playwright.config.ts` if the directory plan has not added it; copy the `reports` project entry): open a cohort, click a member, land on the profile; check header, cards and history; filter and page the history; open `/users/nobody`. Screenshot the profile in light and dark themes (set the `kansoku-ui.theme` cookie; use a tall viewport because the shell scrolls inside its own pane) and read the screenshots for clipped IDs, overflowing property cells and contrast of muted text.

Acceptance: `bun run test:e2e -- --project users` passes; screenshots read correctly in both themes; `bun run check` and `bun run test` pass.


## Concrete Steps


```bash
bun run fake         # terminal 1: the fake kansoku on port 8090
KANSOKU_BASE_URL=http://localhost:8090 KANSOKU_SERVICE_TOKEN=ksk_s_fake bun run dev   # terminal 2
open http://localhost:3000/users/user-001
```

```bash
bun run test -- apps/web/src/features/users
bun run check
bun run test:e2e -- --project users
```


## Validation and Acceptance


A reader can reach a user's page from a cohort member list or the directory, see their traits with timing, how kansoku linked their identity, their organisation, and page through their events grouped by session with filters, in both themes; an unknown or erased ID shows a clear not-found state. The `users` Playwright project passes over the fake; the parent MasterPlan's release gate repeats the walk against a real kansoku with stitched pre-login events.


## Idempotence and Recovery


All changes are additive except `members-preview.tsx`, whose list items become links. Search params that fail to parse are dropped, so edited URLs still render. Tests are repeatable because the fake is deterministic.


## Interfaces and Dependencies


Requires `docs/plans/29-integrate-kansoku-s-users-resource-through-the-server-boundary.md` complete, which itself requires kansoku `mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-17`. Soft: `docs/plans/30-build-the-users-directory-page.md` M2, for directory row links.

Produced for other plans: `links.user(userId)`; the route `/users/$userId`; `apps/web/src/features/users/avatar.tsx`; and the `ProfileInsights` slot in `apps/web/src/features/users/profile/insights.tsx` with props `{ userId: string; profile: UserProfile }`, which `docs/plans/32-enrich-the-user-profile-with-per-user-activity-charts.md` fills after this plan's M1. Consumed: `UserProfile`, `UserEvent`, `userQuery`, `userEventsQuery` (EP-29); `schemaCatalogQuery`, `PageControls`, `links.event`, `links.users` (existing or EP-30).
