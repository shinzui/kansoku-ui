---
id: 37
slug: filter-a-user-s-event-history-by-site
title: "Filter a user's event history by site"
kind: exec-plan
created_at: 2026-11-13T14:18:33Z
intention: "intention_01m7akmvr7ejes4hjc4jac1x33"
provenance:
  created_by:
    model: "claude-opus-5-5"
    harness: "claude-code"
    at: 2026-11-13T14:18:33Z
  revisions:
    - model: "claude-opus-5-5"
      harness: "claude-code"
      at: 2026-11-13T15:21:59Z
      mode: "implement"
      note: "Milestones implemented against kansoku plan 71 as delivered"
---

# Filter a user's event history by site

This ExecPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.
Record friction met while implementing in the friction-log bundle as it occurs (see FRICTION.md).



## Purpose / Big Picture

A user's profile page (`/users/$userId`) has an Event history card that lists everything the
user did, newest first. One person often uses several sites tracked by the same kansoku, for
example `labs.topagentnetwork.net` and a marketing site. Today the card can narrow the history
by event name and period, not by site, so a reader who wants to know what the user did on one
site has to scroll past everything else.

After this change the card has a third control beside the event and period filters, labelled
"Site: All sites". It opens a list of the sites the user has events on, each with its event
count and when it was last seen, and lets the reader tick one or more. The history then shows
only events on those sites, paging still works, and the summary line reads
"Showing 50 of 312 retained events, filtered by 1 site" with an exact total. The selection is in
the URL (`?sites=labs.topagentnetwork.net`), so a filtered history is a link.

The filtering is done by kansoku, not by the browser. Kansoku is adding it in
`mori://shinzui/kansoku/plans/71-filter-a-user-s-event-history-by-site`: a `host` filter term on
`GET /users/{userId}/events` and a new `GET /users/{userId}/hosts` endpoint listing a user's
sites. This plan is the kansoku-ui half. It can be built and tested completely against the fake
kansoku now, and is checked against a real kansoku once kansoku's Milestone 2 is committed.

To see it working: run `bun run dev` at the repository root, open
`http://localhost:3000/users/user-003`, press "Site: All sites", tick `app.example.com`, and
watch the rows, the summary and the URL change.


## Progress

- [x] Milestone 1 (2026-11-13): `@kansoku-ui/api`, the Start server functions and the fake kansoku support a
  `host` term on a user's history and the `/users/{id}/hosts` site list; vitest proves the
  parameters, the fake's answers and its validation errors. Evidence: `bun run test` 56 files
  pass, `bun run check` passes; the fake's `user-003` lists docs (4), app (2), www (2) and
  null (11), each summing to the walked history in both cursor directions; the curl transcript
  matches, with kansoku's own validation messages.
- [x] Milestone 2 (2026-11-13): the Event history card has a working "Site" control and an exact
  "Showing N of M" total; `apps/web/e2e/users/profile.spec.ts` covers filtering, paging, the
  URL, the absent-route state, and screenshots read in both themes. Evidence: the spec's 16
  tests and all 40 Users e2e tests pass; `bun run test` (889 tests) and `bun run check` pass;
  the light and dark screenshots of the open control were read: opaque popover, selected site
  with a filled check on a highlighted row, hosts unclipped beside right-aligned counts.
- [x] Milestone 3 (2026-11-13): checked against a real kansoku that has kansoku plan 71 Milestone 2; the
  wire schema matches kansoku's `docs/api/openapi.json`; the real session's Users step filters
  by site; ADR-15 updated. Evidence: kansoku `47c6298` from the gate clone on ports
  18080/18081; `bun run test:e2e:real -g "Users"` on the `ep29` account passed 3 of 3, the new
  step reporting sites `app.gate.example` (3) and `docs.gate.example` (1) plus 1 event without a
  site, "Showing 3 of 3 retained events, filtered by 1 site", and exactly those three events
  walked one row per page; the existing profile step now reads "Showing 8 of 8 retained events"
  from the real site list. Both themes' screenshots were read. `okf validate docs/adr --strict`
  passes.


## Surprises & Discoveries

- Kansoku plan 71 was already complete when this plan started (kansoku commits `bc390bf` and
  `47c6298`, 2026-11-13), so the fake was written against kansoku's committed
  `kansoku-core/src/Kansoku/Users/Validation.hs` rather than the plan's prose. Its messages
  differ from the prose in places, and the fake uses kansoku's: a 101-value `in` is rejected by
  the shared filter parser first, with "in requires 1..100 scalar values" (still
  `invalid_users_query` on these two routes); an unknown dimension on the history is "history
  requires event_name or host eq/in"; a wrong event-name count is "event names require 1..100
  values"; any OR group, even of one term, is "OR filters are not supported"; and a second or
  non-`event_name` term on `/hosts` is "hosts accepts one event_name eq/in term". The
  `UserHost`/`UserHosts` schemas in kansoku's `docs/api/openapi.json` match `userHosts` exactly.

- A `sites` link opened against a kansoku without the site list would send a host term that
  kansoku rejects, losing the history. So the history drops the selected sites whenever the site
  list answers a 404 other than `user_not_found` (`siteListUnsupported` in
  `apps/web/src/features/users/profile/describe.ts`), and the history renders unfiltered with the
  control disabled, as acceptance item 5 asks.

- React Aria rewrites a table row's `id`, so history rows now carry `data-event-id` for tests
  that compare rows across pages; and the open popover must finish its fade-in
  (`[data-entering]` gone) before a screenshot, or the table shows through it.


## Decision Log

- Decision: Filter by site only through kansoku's `host` term; never hide rows in the browser.
  Rationale: hiding rows after a page arrives would show fewer than a page of rows, break the
  pager, and leave the total counting every site. ADR-7 and ADR-15 reject approximating a
  person's data in the UI. Kansoku plan 71 adds the term.
  Date: 2026-11-13

- Decision: The total M in "Showing N of M" comes from the site list (`/users/{id}/hosts`),
  fetched with the same dates and event names as the history: the sum of `eventCount` over the
  selected sites, or over every entry including the no-site entry when no site is selected. It
  replaces `profile.eventCount` even when nothing is filtered.
  Rationale: kansoku's Relay pages carry no total count. `profile.eventCount` counts every
  retained event including bots, while the history (which sends no `includeBots`) excludes bots,
  so it only matches the history when the user has no bot events. The site list's sum is exact
  by construction, and kansoku's acceptance workflow checks it against the paged history size.
  Date: 2026-11-13

- Decision: Events without a site (server events, whose `host` is null) are shown in the site
  list as a note, not as a choice.
  Rationale: kansoku's `host` term never matches a null host and has no `unset` operator, so
  "no site" cannot be selected. The note keeps the list's counts adding up to the unfiltered
  total.
  Date: 2026-11-13

- Decision: The UI selects at most 20 sites (`MAX_HISTORY_SITES`), as it does for event names,
  although kansoku accepts 100.
  Rationale: the same bound as the event filter keeps the URL short and the button label
  readable; nobody reads a history across more than 20 sites at once.
  Date: 2026-11-13

- Decision: The summary and site-list helpers (`historyTotal`, `describeHistorySummary`,
  `siteListUnavailableReason`) live in `apps/web/src/features/users/profile/describe.ts` as pure
  functions, and `MAX_HISTORY_SITES` is defined once in
  `apps/web/src/features/users/profile/search.ts` and imported by the server function.
  Rationale: the wording rules are unit-tested without rendering, and one constant keeps the URL
  parser and the server validator from drifting.
  Date: 2026-11-13

- Decision: When the site list cannot be read, the history still works: the control is disabled
  with a reason, and the summary falls back to today's wording.
  Rationale: the history and the site list are separate kansoku routes, and a kansoku without
  plan 71 answers 404 for `/users/{id}/hosts`. Losing the history because its filter is
  unavailable would be worse than losing the filter (ADR-9: a filter applies only where kansoku
  honours it).
  Date: 2026-11-13


## Outcomes & Retrospective

Delivered on 2026-11-13 in three commits. The Event history card has a "Site" control that
lists the user's sites from kansoku's `/users/{id}/hosts` with counts and last-seen times, notes
the events without a site, and filters the history through kansoku's `host` term; the selection
is the `sites` search parameter. The summary's total is now exact in every case, filtered or
not, because it is the site list's sum rather than the profile's retained count. A kansoku
without the site list keeps a working, unfiltered history with the control disabled and a
reason.

Kansoku delivered its half before this plan started, so the fake was written against kansoku's
code rather than its plan, and the real service answered every probe with the fake's codes and
messages; nothing in the wire schema changed at Milestone 3. The real-session step seeds its own
user through `/v1/batch` (kansoku requires `receivedAt` and `context` on every event) and waits
for the profile as well as the site list, which became readable a moment earlier.

Friction: FRIC-12 (BSD `pkill` reading a flag after the pattern as another pattern, which
signalled every Rex shell, Chrome and local services while stopping the fake) was triaged
`accepted`: the platform will not change, and stopping servers by recorded PID or listening
port is now the recorded procedure, followed for this plan's teardown.

Left out by design: a Site column and a per-site chart on the profile. One cosmetic note for a
later pass: near the bottom of a short viewport, React Aria places the open popover over its
trigger, as it does for the Events popover.


## Context and Orientation

The repository is a Bun workspace. `apps/web` is a TanStack Start application (React, server
functions, file routes). `packages/api` (`@kansoku-ui/api`) is the typed kansoku client and its
zod wire schemas. `packages/testing` (`@kansoku-ui/testing`) holds the fake kansoku, a
deterministic stand-in that answers the same routes as the real service and is the backend for
development and every automated test. `packages/ui` holds the shared React Aria components.

Terms used below:

- **Host** or **site**: the domain part of an event's page URL, such as
  `labs.topagentnetwork.net`. Kansoku calls it `host`; the screen calls it "site". Kansoku
  canonicalises it: lowercase, no scheme, port, path or trailing dot. Server-side events with no
  URL have a null host.
- **Relay page**: kansoku's cursor pagination. A response is
  `{edges: [{node, cursor}], pageInfo: {hasNextPage, hasPreviousPage, startCursor, endCursor}}`
  and is requested with `first`/`after` or `last`/`before`. There is no total count.
- **Filter term**: a JSON object sent as a repeated `filter` query parameter, such as
  `{"dimension":"event_name","op":"in","value":["page_view","signup"]}`.
- **Site list** or **facet**: kansoku's new `GET /users/{userId}/hosts`, which returns the sites
  a user has events on with counts.

### The Event history card today

`apps/web/src/features/users/profile/history.tsx` renders the card (`EventHistory`). It reads
the URL search through `ProfileSearch`, defined in
`apps/web/src/features/users/profile/search.ts` with zod (`profileSearchSchema`): `events` (a
comma-separated list of event names, parsed by `parseEventNames`, at most `MAX_HISTORY_EVENTS`
= 20), `period` (`all`, `7d`, `30d`, `90d`, turned into a `{from, to}` range by `historyRange`),
and the Relay page fields. Changing a filter calls `withoutHistoryPage` so the history restarts
at its first page. The card fetches `userEventsQuery` from `apps/web/src/lib/queries.ts`,
groups rows by session (`rowsOf`), and shows the host in grey before a path when it changes
from the row above.

The summary line is computed inside `EventHistory`. Unfiltered it reads
"Showing {shown} of {profile.eventCount} retained events"; filtered it reads
"{shown} events on this page, filtered by {k} events, last 7 days", with no total because none
is available.

### The request path

Browsers never call kansoku (ADR-1). `userEventsQuery` calls the server function
`listUserEvents` in `apps/web/src/server/kansoku.ts`, which validates its input with zod
(`eventNames` at most `MAX_HISTORY_EVENT_NAMES` = 20, matching `CONVERSION_EVENT_NAME`) and
calls `clientFor(connectionId).users.events(userId, input)`. That client method lives in
`packages/api/src/client.ts` (`createKansokuClient`, the `users` block) and encodes its input
with `userEventsParams`, which appends one `event_name` filter term (`eq` for one name, `in`
for several). Responses are parsed by schemas in `packages/api/src/wire/users.ts`:
`userEvent` (with `host: string | null`) and `userEventPage`. `UserEventsInput` in the same
file is the input type. Errors arrive as `KansokuError` (`packages/api/src/errors.ts`), which
carries `status` and kansoku's problem `code`.

### The fake

`packages/testing/src/fake/users.ts` builds 240 users (`user-001` to `user-240`) and their
histories in `historyOf`. Every page view uses one constant `HOST = "www.example.com"`, and
actions (`feature_used`, `payment_completed`, `identify`) have a null host. `historyPage`
parses `/users/{id}/events` parameters with kansoku's error codes (`invalid_users_query` with
kansoku's messages, such as "history requires event_name eq/in") and pages with `paginate`.
`packages/testing/src/fake/server.ts` routes `/users/...` through `usersRoute` and
`dispatchUsers`. `POST /__fake/absent` with `{"routes":["/some/path"]}` makes a path answer 404
as a kansoku without that resource would; tests use it to show absent-feature states. The fake's
tests (`packages/testing/src/fake/users.test.ts`, `server.test.ts`) validate its output with the
production zod schemas, so the fake and the client cannot drift apart silently.

### The kansoku contract (from kansoku plan 71)

`GET /users/{userId}/events` will accept at most one `event_name` eq/in term and at most one
`host` eq/in term, ANDed, in the existing filter shape:
`filter={"dimension":"host","op":"in","value":["a.example","b.example"]}`. An `in` takes 1..100
values (counted before deduplication), each 1..253 characters, already canonical: equal to its
own lowercase, no trailing `.`, no whitespace and none of `/ : ? # @`. Anything else is 400
`invalid_users_query` with messages "history accepts at most one event_name and one host term",
"host requires eq/in", "hosts require 1..100 values" and "host values must be canonical lowercase
hostnames without scheme, port, path or trailing dot". Null-host events never match a host
term. Cursors and `hasNextPage`/`hasPreviousPage` respect the filter with no format change.

`GET /users/{userId}/hosts` takes the same `from`/`to`, `includeBots` (default false) and at most
one `event_name` term; a `host` term is rejected with "hosts does not accept a host filter".
It answers:

```json
{"hosts":[
  {"host":"app.example","eventCount":3,"lastOccurredAt":"2026-07-02T10:00:00.000Z"},
  {"host":"docs.example","eventCount":1,"lastOccurredAt":"2026-07-01T09:00:00.000Z"},
  {"host":null,"eventCount":1,"lastOccurredAt":"2026-07-01T08:00:00.000Z"}]}
```

ordered by `eventCount` descending then `host` ascending, the null entry always last, with
zero-count hosts absent and `{"hosts":[]}` for a user with no matching events. Unknown, foreign
or erased users are 404 `user_not_found`. More than 1000 entries is 400 `user_hosts_too_large`
with no partial list. Kansoku's own record of this contract will be its ADR-25 once plan 71
Milestone 3 lands.

### Relevant ADRs

- [ADR-1](../adr/0001-the-start-server-is-the-only-kansoku-caller.md): only the Start server
  calls kansoku, so both new calls go through server functions.
- [ADR-5](../adr/0005-a-fake-kansoku-is-the-default-backend-and-a-real-one-gates-releases.md):
  the fake is the backend for every automated test and must speak kansoku's codes; a real
  session gates the release, and someone reads its screenshots in both themes.
- [ADR-7](../adr/0007-what-the-ui-deliberately-does-not-do.md): the UI does not approximate what
  kansoku cannot answer; a gap becomes a request to kansoku, which is how plan 71 came about.
- [ADR-9](../adr/0009-report-filters-apply-only-where-kansoku-honours-them.md): a filter applies
  only where kansoku honours it and otherwise says so, which is why the site control disables
  itself rather than filtering locally.
- [ADR-15](../adr/0015-a-person-view-reads-only-kansokus-users-resource.md): a person view reads
  only kansoku's users resource through the operations `users.list`, `users.get`,
  `users.events` and `users.counts`; `packages/api/src/wire/users.ts` owns the translation from
  kansoku's field names to the screen's; the fake's users are a deterministic population at
  kansoku's routes with its validation codes. This plan adds the operation `users.hosts` and
  updates ADR-15 in Milestone 3.


## Plan of Work

### Milestone 1: the client, server functions and fake speak the new contract

Nothing on screen changes in this milestone. At its end the history can be requested by site
and the site list can be read, from the fake, through the same layers the screen uses.

In `packages/api/src/wire/users.ts`:

- Add `hosts?: string[]` to `UserEventsInput`, documented as canonical hosts, ANDed with
  `eventNames`.
- Add `export const MAX_USER_HOST_VALUES = 100` and `export const MAX_USER_HOSTS = 1000` beside
  the existing bounds, and a `CANONICAL_HOST` regular expression (or a small `isCanonicalHost`
  function) implementing kansoku's rule: 1..253 characters, equal to its own lowercase, not
  ending in `.`, no whitespace, none of `/ : ? # @`. Export it from the package index so the web
  app and the fake share it.
- Add the site list schema. The wire field `lastOccurredAt` is renamed for screens, following
  ADR-15's "kansoku owns the wire, the UI owns the names":

```typescript
export const userHosts = z
  .object({
    hosts: z.array(
      z.object({
        host: z.string().nullable(),
        eventCount: z.number().int().nonnegative(),
        lastOccurredAt: z.string(),
      }),
    ),
  })
  .transform(({ hosts }) =>
    hosts.map((entry) => ({
      host: entry.host,
      eventCount: entry.eventCount,
      lastSeenAt: entry.lastOccurredAt,
    })),
  )
export type UserHost = z.output<typeof userHosts>[number]

/** The site list's selection: the history's, without its own dimension. */
export type UserHostsInput = Omit<UserEventsInput, "hosts">
```

In `packages/api/src/client.ts`, extend `userEventsParams` so that, after the `event_name`
term, it appends a second `filter` parameter for `hosts`: `{"dimension":"host","op":"eq","value":h}`
for one host and `"op":"in"` with the array for several. Add `userHostsParams(input:
UserHostsInput)` that sets `from`, `to` and the `event_name` term the same way (share a helper
rather than copying). Add to the `users` block:

```typescript
/** The sites a user has history on; same 404 as `events` for an unknown user. */
hosts: (userId: string, input: UserHostsInput = {}): Promise<UserHost[]> =>
  request(userHosts, "GET", `${userPath(userId)}/hosts`, userHostsParams(input)),
```

Extend `packages/api/src/client.test.ts` with the encoded query strings for: one host; two hosts
with two event names (two `filter` parameters, event name first); and the site list with and
without event names.

In `apps/web/src/server/kansoku.ts`, add `export const MAX_HISTORY_SITES = 20`, add an optional
`hosts` field to `listUserEvents`' validator (`z.array(z.string().refine(isCanonicalHost))
.min(1).max(MAX_HISTORY_SITES)`) and pass it through like `eventNames`. Add a server function
`listUserHosts` with `withUser` plus optional `from`, `to` and `eventNames`, calling
`users.hosts`. In `apps/web/src/lib/queries.ts`, add `userHostsQuery(connectionId, userId,
args: UserHostsInput)` with query key `[...connectionKey(connectionId), "users", "hosts",
userId, args]` and the same `staleTime` as `userEventsQuery`; `userEventsQuery` needs no change
beyond its input type accepting `hosts`.

In the fake, `packages/testing/src/fake/users.ts`:

- Replace the single `HOST` with `HOSTS = ["www.example.com", "app.example.com",
  "docs.example.com"]`. A user at population index `i` visits the first `1 + (i % 3)` of them,
  and the page views of visit `k` use `HOSTS[k % visited]`. The signup page view (visit 0) stays
  on `www.example.com`. So `user-001` has one site, `user-002` two and `user-003` three, while
  actions keep a null host. Keep the page view's `url` property consistent with its host. The
  number and timing of events must not change, so existing totals and tests stay valid.
- Rewrite the history's filter parsing to kansoku's new rules and messages: at most one
  `event_name` and one `host` term, each `eq`/`in`, host values counted before deduplication,
  1..`MAX_USER_HOST_VALUES`, each canonical. Apply the host term after the event-name term:
  a row matches when its host is non-null and in the set.
- Add `hostsOf(now, userId, params)`: accept `from`, `to`, `includeBots` and `filter`; reject a
  host term with "hosts does not accept a host filter"; 404 `user_not_found` exactly as
  `historyPage` does; group the user's filtered rows by host, count them, take the latest
  `occurredAt`, order by count descending then host ascending with null last; throw 400
  `user_hosts_too_large` above `MAX_USER_HOSTS` (unreachable with the fake's three hosts, but
  kept so the code mirrors the contract).

In `packages/testing/src/fake/server.ts`, let `usersRoute` accept the tail `hosts` (kind
`"hosts"`) and dispatch it to `hostsOf`.

Extend `packages/testing/src/fake/users.test.ts` (or `server.test.ts`, where the users routes
are already exercised) to prove, through the production `userHosts` and `userEventPage`
schemas: `user-003`'s site list has three hosts plus a null entry, ordered as specified; the sum
of its `eventCount`s equals the number of rows from walking every history page; walking pages
with `filter` host `eq app.example.com` returns exactly that host's count and only rows with
that host; adding an `event_name` term to both requests keeps them equal; every rejected case
answers 400 `invalid_users_query` with kansoku's message (two host terms, `neq`, 101 values,
`App.Example.com`, `app.example.com.`, `app.example.com:443`, `https://app.example.com`, a host
term on `/hosts`); and an unknown user is 404 `user_not_found` on `/hosts`.

Acceptance: `bun run test` and `bun run check` pass at the repository root, and the curl
transcript in Concrete Steps matches.

### Milestone 2: the Site control and an exact total

At the end of this milestone the card filters by site.

In `apps/web/src/features/users/profile/search.ts`, add `sites: z.string().max(8192).optional()
.catch(undefined)` to `profileSearchSchema`, and `parseSites`/`formatSites` mirroring
`parseEventNames`/`formatEventNames`: split on commas, keep canonical, distinct values in order,
stop at `MAX_HISTORY_SITES`. Malformed values are dropped silently, as malformed event names are.
Export `MAX_HISTORY_SITES` from here (the server function imports the same constant, or both
import it from one place). Extend `apps/web/src/features/users/profile/profile.test.ts`.

In `apps/web/src/features/users/profile/history.tsx`:

- Parse `sites` and pass `hosts` to `userEventsQuery` when non-empty.
- Fetch `userHostsQuery` with the same range and event names as the history, but never the
  selected sites (the list is what the sites are chosen from).
- Add a `SiteFilter` component beside `EventFilter`, following its popover pattern. Its button
  (`data-testid="history-sites-filter"`) reads "Site: All sites", "Site: {host}" for one, or
  "Sites: {n} sites". The popover lists the non-null entries as a multiple-selection list
  (React Aria `ListBox` with `selectionMode="multiple"`, or checkboxes, styled like the event
  picker), each row showing the host, its event count (`formatNumber`) and its last-seen time
  (`formatRelativeTime`). A selected host missing from the current list (because the period or
  event filter left it with no events) still appears, with count 0, so it can be unticked. When
  the list has a null entry, a muted line below it reads "{n} events without a site (server
  events) can't be filtered by site". Selecting or clearing navigates with
  `withoutHistoryPage`, like the event filter, and a "Show all sites" button clears the
  selection. At `MAX_HISTORY_SITES` selected, unselected rows are disabled with a note.
- While the site list loads, the control is enabled but its popover shows a skeleton. If it
  fails, the control is disabled and its `title` says why: a 404 whose code is not
  `user_not_found` means "Filtering by site needs a newer kansoku"; `user_hosts_too_large`
  means "This user has events on more than 1,000 sites"; anything else uses the error's
  message. The history itself is unaffected.
- Rewrite the summary. When the site list has loaded, M is the sum of `eventCount` over the
  selected sites (0 for one absent from the list), or over every entry including null when none
  is selected. The text is "Showing {shown} of {M} retained events", followed, when any filter
  is active, by ", filtered by" and the parts that apply joined with "and" ("1 event", "2
  events", "1 site", "3 sites"), then the period label in lowercase as today. When the site list
  is unavailable, keep today's two wordings. Keep `data-testid="history-summary"`.
- The empty state already says "No events match these filters." when filtered; include the site
  selection in `filtered`.

Add tests to `apps/web/e2e/users/profile.spec.ts` against the fake:

- On `/users/user-003`, the button reads "Site: All sites"; opening it lists
  `www.example.com`, `app.example.com`, `docs.example.com` and the no-site note; the summary's M
  equals the sum of the listed counts plus the note's count.
- Ticking `app.example.com` puts `sites=app.example.com` in the URL, every `history-row` whose
  page is not "—" shows that host in its `title`, the summary reads
  "Showing N of {app count} retained events, filtered by 1 site", and walking Next to the end
  visits exactly that many rows.
- Combining with the events filter (`page_view`) and a period updates the counts in the list.
- Loading `/users/user-003?sites=App.Example.com,app.example.com` keeps only the valid one.
- With `POST /__fake/absent {"routes":["/users/user-003/hosts"]}` (see how
  `apps/web/e2e/insights/fixtures.ts` drives it), the control is disabled, its title mentions a newer
  kansoku, the rows still render, and the summary uses today's wording.
- Screenshots of the open popover in light and dark themes (the cookie pattern at the end of
  `profile.spec.ts`), saved and read: the host column must not truncate a long host under its
  count, and the selected state must be visible in both themes.

Acceptance: the e2e file passes, `bun run test` and `bun run check` pass, and the screenshots
have been looked at.

### Milestone 3: check against a real kansoku and record the decision

This milestone waits for kansoku plan 71 Milestone 2, which commits the regenerated
`docs/api/openapi.json` in `mori://shinzui/kansoku`. Check its Progress section before starting.

First compare the contract: in kansoku's `docs/api/openapi.json`, find the
`/users/{userId}/hosts` operation and `UserHost` schema, and confirm the field names and
nullability match `userHosts`, and that the `/users/{userId}/events` description states the host
term. Fix the wire schema and the fake together if anything differs, and record the difference
in Surprises & Discoveries.

Then run a real session, following the repository's real-session runbook (a disposable kansoku
from a short-path clone on ports 18080/18081, as described in ADR-5 and
`apps/web/e2e/real/session.spec.ts`). Seed one identified user with page views on two hosts and
one server event without a URL, via `POST /v1/batch` with `userId` on each event. Extend the
test "a Users profile reads the real service, its Activity agreeing with its history" in
`apps/web/e2e/real/session.spec.ts`, or add a sibling test, to: open that user's profile, open
the Site control, report the listed sites, tick one, walk every page, and assert the number of
rows equals the summary's M. Take screenshots of the open control in both themes and read them.

Finally, update [ADR-15](../adr/0015-a-person-view-reads-only-kansokus-users-resource.md)
following `agents/skills/exec-plan/ADR.md`: add `/users/{id}/hosts` and the operation
`users.hosts` to its first bullet, and state that the history's total is the site list's sum
because the Relay page has none. Cite kansoku's ADR-25 by the canonical handle Mori returns.


## Concrete Steps

All commands run from the repository root,
`/Users/shinzui/Keikaku/bokuno/kansoku-project/kansoku-ui`, unless a step says otherwise.

Milestone 1, after the edits:

```bash
bun run test
bun run check
```

Both finish without failures. Then exercise the fake directly:

```bash
bun run fake &
curl -s 'http://localhost:8090/users/user-003/hosts' -H 'Authorization: Bearer ksk_s_fake'
curl -s --get 'http://localhost:8090/users/user-003/events' -H 'Authorization: Bearer ksk_s_fake' \
  --data-urlencode 'first=3' \
  --data-urlencode 'filter={"dimension":"host","op":"eq","value":"app.example.com"}'
curl -s --get 'http://localhost:8090/users/user-003/events' -H 'Authorization: Bearer ksk_s_fake' \
  --data-urlencode 'filter={"dimension":"host","op":"eq","value":"App.Example.com"}'
kill %1
```

Expected, in shape (counts depend on the fake's seed and the current UTC day):

```text
{"hosts":[{"host":"www.example.com","eventCount":…},{"host":"app.example.com",…},{"host":"docs.example.com",…},{"host":null,…}]}
{"edges":[{"node":{…,"host":"app.example.com",…}},…],"pageInfo":{…}}
{"type":…,"code":"invalid_users_query","detail":"host values must be canonical lowercase hostnames without scheme, port, path or trailing dot",…}
```

The fake accepts any bearer token that starts with `ksk_s_` (a service key), as kansoku's read
routes do; a missing or `ksk_w_` token is rejected.

Milestone 2:

```bash
cd apps/web
bunx playwright test e2e/users/profile.spec.ts
```

Expected: every test passes, including the new site tests. Then `bun run test` and
`bun run check` from the root again.

Milestone 3 (real kansoku running on port 18080 and the production build served on port 3100,
as in the runbook):

```bash
cd apps/web
bun run build
PORT=3100 node .output/server/index.mjs &
PLAYWRIGHT_BASE_URL=http://localhost:3100 KANSOKU_BASE_URL=http://localhost:18080 \
  KANSOKU_SERVICE_TOKEN=<token> SHOTS=<dir> bun run test:e2e:real -g "Users"
```

Expected: the Users steps pass and `<dir>` holds the new site-control screenshots.

Commit after each milestone with a Conventional Commits message and the trailers:

```text
feat(users): filter a user's event history by site

ExecPlan: docs/plans/37-filter-a-user-s-event-history-by-site.md
Intention: intention_01m7akmvr7ejes4hjc4jac1x33
```


## Validation and Acceptance

The feature is accepted when, against the fake:

1. `/users/user-003` shows "Site: All sites"; its list shows three sites with counts and
   last-seen times, plus a no-site note, and the summary's M equals their sum.
2. Ticking `app.example.com` filters the rows to that host, changes the URL to include
   `sites=app.example.com`, and the summary reads "Showing N of M retained events, filtered by 1
   site" where M is that site's count. Paging forward to the end visits exactly M rows, and
   paging back returns to the first page.
3. Reloading that URL restores the same selection and rows.
4. Combining the site with the events filter and a period narrows both the rows and the counts
   in the site list.
5. When the site list route is absent, the history still renders unfiltered, the control is
   disabled with "Filtering by site needs a newer kansoku" in its title, and the summary uses
   today's wording.
6. The screenshots of the open control, light and dark, have been read and show no clipping or
   invisible selection.

And, against a real kansoku with plan 71 Milestone 2, the real session's Users step selects a
site and its paged row count equals the summary's M. This is the early check of the
independently developed interface: if the fake and kansoku disagree, it fails here.

Required checks: `bun run test`, `bun run check`, `bunx playwright test e2e/users/profile.spec.ts`
in `apps/web`, and for Milestone 3 `bun run test:e2e:real -g "Users"`. A "Site" column or a
site breakdown chart on the profile is not part of this plan.


## Idempotence and Recovery

Every step is a code change verified by tests, and can be repeated. The fake's history changes
in Milestone 1 move some page views to other hosts; if an existing test asserted
`www.example.com` on a specific row, update that assertion rather than the fake's rule, and
record it in Surprises & Discoveries. The real session writes to the kansoku it runs against, so
run it only on a disposable stack, never on `../kansoku`'s own database. If kansoku plan 71
changes its contract before Milestone 2 lands, update this plan's Context section and the wire
schema together, and add a revision note.


## Interfaces and Dependencies

Prerequisite: `mori://shinzui/kansoku/plans/71-filter-a-user-s-event-history-by-site`.
Milestones 1 and 2 of this plan depend only on its stated contract and can proceed now.
Milestone 3 needs that plan's Milestone 2 committed (the `/users/{userId}/hosts` route and the
regenerated `docs/api/openapi.json`), and benefits from its Milestone 3 (kansoku's ADR-25
update).

Interfaces this plan introduces, which later work may depend on:

- In `packages/api/src/wire/users.ts`: `UserEventsInput.hosts?: string[]`, `UserHostsInput`,
  `userHosts`, `UserHost` (`{ host: string | null; eventCount: number; lastSeenAt: string }`),
  `MAX_USER_HOST_VALUES`, `MAX_USER_HOSTS`, and the canonical-host check.
- In `packages/api/src/client.ts`: `users.hosts(userId, input): Promise<UserHost[]>` and
  `userHostsParams`.
- In `apps/web/src/server/kansoku.ts`: `listUserHosts` and the `hosts` field of
  `listUserEvents`.
- In `apps/web/src/lib/queries.ts`: `userHostsQuery`.
- In `apps/web/src/features/users/profile/search.ts`: the `sites` search field,
  `parseSites`, `formatSites`, `MAX_HISTORY_SITES`.
- In the fake: `/users/{id}/hosts` and the `host` history term, with kansoku's messages.

Libraries: zod for schemas, TanStack Query and Router for data and URL state, React Aria
Components (through `@kansoku-ui/ui`) for the popover and list. No new dependency is needed.


Revision note (2026-11-13): Milestone 1's fake follows kansoku's committed validation messages
rather than this plan's prose (see Surprises & Discoveries), and Milestone 3's real-session
step seeds its own user, since kansoku plan 71 had already landed.
