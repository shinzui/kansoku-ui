---
id: 29
slug: integrate-kansoku-s-users-resource-through-the-server-boundary
title: "Integrate kansoku's users resource through the server boundary"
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
      at: 2026-11-13T02:08:26Z
      mode: "implement"
      note: "M1-M3 implemented; real check passed against kansoku be4d38b; ADR-15 written"
---

# Integrate kansoku's users resource through the server boundary

This ExecPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.
Record friction met while implementing in the friction-log bundle as it occurs (see FRICTION.md).


## Purpose / Big Picture


kansoku-ui is getting a Users section: a directory of identified users at `/users` and a page per user at `/users/$userId` (see the parent, `docs/masterplans/6-build-the-users-directory-and-user-profile-pages.md`). Kansoku, the analytics service this UI reads, is adding a read-only "users resource" for it, requested as `mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-17`. This plan connects that resource to the UI: typed and validated wire schemas, client operations, server functions the browser can call, query options the screens will use, and a deterministic fake of the resource for development and tests.

After this plan, a developer running the fake kansoku (`bun run fake`, port 8090) and the app (`KANSOKU_BASE_URL=http://localhost:8090 KANSOKU_SERVICE_TOKEN=ksk_s_fake bun run dev`) can open `http://localhost:3000/dev/api`, see a "Users" card that lists the first page of identified users, the profile and first history page of the first user, and the identified and anonymous counts for the last 30 days. The same card works against a real kansoku that has IR-17, and a test proves the production schemas accept what the real service returns. No user-facing screen is part of this plan; `docs/plans/30-build-the-users-directory-page.md` and `docs/plans/31-build-the-user-profile-page-with-identity-and-event-history.md` build on it.


## Progress


- [x] M1 (2026-11-12): Wire schemas (`packages/api/src/wire/users.ts`), the client's `users` namespace, four fixtures recorded from a real kansoku at be4d38b, and tests (`packages/api/src/wire/users.test.ts`, seven new cases in `packages/api/src/client.test.ts`).
- [x] M2 (2026-11-12): `packages/testing/src/fake/users.ts` serves `user-001`..`user-240` at kansoku's four routes with its validation codes; behavioural cohort members come from it; `packages/testing/src/fake/users.test.ts` (20 cases) parses every answer with the M1 schemas.
- [x] M3 (2026-11-12): `listUsers`, `getUser`, `listUserEvents`, `getUserCounts`, the four query options, the `/dev/api` Users card (asserted in `apps/web/e2e/fake/smoke.spec.ts`), `packages/api/src/users.real.test.ts` passing against a real kansoku, and ADR-15.


## Surprises & Discoveries


IR-17 was delivered with `status: accepted` still in the request; its target plan (`mori://shinzui/kansoku/plans/67-read-identified-users-profiles-and-event-history`) had every milestone checked and its aggregate acceptance passed at kansoku HEAD be4d38b, which is what the gate accepts.

Kansoku's shape differs from this plan's draft types in four ways, absorbed in the schemas and recorded for the screen plans: activity times are nullable (a user with identity events only has `firstActivityAt: null`, sorted last); organisation is one nullable current membership, not a list, so `UserProfile.organization` replaces the drafted `organizations[]`; `source`, `sourceService` and `sessionId` are non-null strings on history rows; and traits come back alphabetically keyed, so screens must order them themselves (`GOVERNED_TRAITS` gives the order).

The real check (2026-11-12, account `ep29` on a disposable kansoku at be4d38b, port 18080, seeded with 17 events: three identified users with activity including one whose ID holds `/`, one identity-only user, three anonymous visitors, stitched pre-login page views, an organisation): `bun run test -- packages/api/src/users.real.test.ts` gave "Test Files 1 passed, Tests 4 passed". Counts were `{identified: 3, anonymous: 3}` and `/metrics/users?timeGrain=none` answered 6 for the same range. `/users/user-003%2Feu` resolved the slash ID. Ingestion takes a few seconds after the 202; the first read returned an empty directory.

Kansoku's validation codes, probed on the real service and copied by the fake: `invalid_users_query` for the resource's own rules (order, search length, paired dates, filter shape, history's single `event_name` term, counts without a range), `unsupported_query_parameter`, `invalid_query_parameter` for a repeated scalar, `cohort_not_found` (404), `user_not_found` (404), and Relay `invalid_cursor` ("cursor does not match user order") and `page_size_too_large` as plain JSON.

The fake's `/metrics/users` reports more active users than its 240-user population, so its counts route answers `anonymous = total - identified`; the two add up to `/metrics/users`, as kansoku guarantees. The fake's trait breakdowns remain synthetic and do not sum to the population.


## Decision Log


- Decision: Kansoku's delivered routes are `GET /users`, `GET /users/activity-counts`, `GET /users/{userId}` and `GET /users/{userId}/events`. Parameters: `from`/`to` (paired, 1..366 days), `search` (1..256 code points), `order=lastActivity|firstActivity`, `includeBots`, repeated `filter` (at most eight `user:` terms plus one `cohort` eq/neq term, no OR), Relay `first`/`after`/`last`/`before` (1..100, default 20); history takes one `event_name` eq/in `filter`; counts require `from`/`to`.
  Rationale: Read from `../kansoku/docs/api/openapi.json` and the query guide's "Identified users, profiles and history" at be4d38b before writing code.
  Date: 2026-11-12

- Decision: Make `firstSeenAt`/`lastSeenAt` nullable and `organization` a single nullable value, departing from the drafted types; keep every other UI name.
  Rationale: Kansoku returns null activity for identity-only users and one current membership; a list or an invented timestamp would misstate what it says. The screen plans had not started, so their Context sections were updated instead.
  Date: 2026-11-12

- Decision: Fix the UI-side names (`UserSummary`, `UserProfile`, `UserEvent`, `UserCounts`, `UserDirectoryInput`, the client's `users` namespace and the four server functions) in this plan, and adapt only the wire field names to what kansoku ships.
  Rationale: Two screen plans consume these names in parallel; kansoku owns the wire, so the wire schemas translate rather than the screens.
  Date: 2026-11-12


## Outcomes & Retrospective


Complete on 2026-11-12. The screens can now read kansoku's users resource through `@kansoku-ui/api`'s `users` namespace, the server functions `listUsers`, `getUser`, `listUserEvents`, `getUserCounts` and the query options `usersQuery`, `userQuery`, `userEventsQuery`, `userCountsQuery`; the fake serves a deterministic 240-user population at the same routes, and the production schemas were proven against a real kansoku before any screen depends on them. `bun run check` and `bun run test` pass (781 passed, 4 real tests skipped without credentials); the fake smoke and users e2e specs and the 32 saved-cohort specs pass with the new member IDs. [ADR-15](../adr/0015-a-person-view-reads-only-kansokus-users-resource.md) records what a person view may show.

Recording real fixtures first, before writing the fake, paid off: the nullable activity times and the single organisation would otherwise have been modelled wrongly in both. No friction met the friction-log threshold.


## Context and Orientation


**The repository.** kansoku-ui is a Bun workspace. `apps/web` is a TanStack Start application (React, server-rendered, with "server functions": functions declared with `createServerFn` that run on the Node server and are called from the browser like RPC). `packages/api` is a framework-free TypeScript client for kansoku with zod wire schemas. `packages/testing` contains a fake kansoku HTTP server used in development and every automated test. `packages/charts` and `packages/ui` hold charts and UI primitives and are not touched here. Run commands from the repository root unless stated.

**How a kansoku read flows today.** Take cohort members as the model to copy:

1. `packages/api/src/wire/cohort.ts` and `packages/api/src/wire/relay.ts` define zod schemas. `connectionOf(node)` in `relay.ts` builds the schema of a Relay connection (a page object `{ edges: [{ node, cursor }], pageInfo: { hasNextPage, hasPreviousPage, startCursor, endCursor } }`, the cursor-pagination shape kansoku uses for resource lists).
2. `packages/api/src/client.ts`, `createKansokuClient`, has namespaces such as `cohorts` with operations like `members(id, args)` that call `request(schema, method, path, params)`. `request` sends the bearer token, parses JSON, and turns `application/problem+json` errors into `KansokuError` (`packages/api/src/errors.ts`). `PageArgs` (`first`, `after`, `last`, `before`) and the helpers `appendPage` and `pageParams` add pagination parameters. `MAX_RELAY_PAGE` (100) and `DEFAULT_RELAY_PAGE` (20) live in `packages/api/src/limits.ts`. Everything public is exported from `packages/api/src/index.ts`.
3. `apps/web/src/server/kansoku.ts` declares server functions, for example `listCohortMembers = createServerFn({ method: "GET" }).validator(...).handler(({ data }) => attempt(() => clientFor(data.connectionId).cohorts.members(...)))`. `clientFor` and `attempt` are in `apps/web/src/server/kansoku.server.ts`; the `.server.ts` suffix keeps the service token out of the browser bundle. `attempt` returns a serializable `{ ok, data } | { ok: false, error }` union.
4. `apps/web/src/lib/queries.ts` wraps each server function in TanStack Query `queryOptions`, keyed by `[...connectionKey(connectionId), "<resource>", ...]` so switching connection never shows another connection's cache, and `unwrap`s the union back into data or a thrown `KansokuError`.
5. `packages/testing/src/fake/server.ts` routes paths (see the route table near line 65 and the `switch` near line 150) to `packages/testing/src/fake/store.ts`, which keeps cohorts and definitions in memory and generates behavioural cohort members as `user-01`, `user-02`, ... in `membersOf`. `packages/testing/src/fake/seed.ts` provides `rng(seed, ...salts)` and `between(...)`, deterministic pseudo-random numbers from a seed and string salts. `packages/testing/src/fake/server.test.ts` tests the fake over HTTP.
6. Recorded real responses live in `packages/api/src/wire/__fixtures__/` and are parsed by `packages/api/src/wire/wire.test.ts`.

**What IR-17 asks kansoku for** (read `../kansoku/docs/improvement-requests/read-identified-users-their-profiles-and-event-history.md` for the full request). A directory: identified users of the token's account as a Relay connection, newest last activity first by default or by first activity, optionally restricted to users active in a closed date range, a case-insensitive user-ID substring, up to eight governed trait filters in kansoku's filter grammar, and saved-cohort inclusion or exclusion; each row has the user ID, current governed traits, and first and last activity. A profile: traits with the time and kind (set or set-once) of each winning observation, first and last activity, retained event count, counts of identity evidence by kind (cookie, device, fingerprint, email_hmac, email_sha256) without values, the number of anonymous subjects stitched to the user, and current organisation membership. An event history: one user's resolved events newest first as a Relay connection with optional date range and event-name selection; each row has event ID, name, occurrence time, source, source service, session ID, nullable host and path, a page-view flag, and declared scalar properties only. Counts: exact identified and anonymous-only subjects active in a closed range, which kansoku may ship as a route, a field, or a `/metrics/users` grouping. An "identified user" is a subject that resolved to an explicit user ID; an "anonymous subject" is one that did not. "Governed traits" are kansoku's six declared user traits: plan, signup_source, initial_plan, country, role (strings) and company_size (number).

**The gate.** This plan cannot start until IR-17 is delivered. Check in the kansoku checkout at `../kansoku`: the request's `status` in `docs/improvement-requests/read-identified-users-their-profiles-and-event-history.md` is `completed`, or its `targetPlan` (a file in `../kansoku/docs/plans/`) shows the routes implemented with acceptance passed at HEAD. Kansoku has in the past delivered before updating the status, so read both. The served contract is `../kansoku/docs/api/openapi.json`; the prose contract is `../kansoku/docs/guides/query-metrics.md`. Locate kansoku's sources with `mori registry show shinzui/kansoku --full` if the checkout is elsewhere.

**ADRs.** [ADR-1](../adr/0001-the-start-server-is-the-only-kansoku-caller.md): only the Start server calls kansoku, holding the service token; browser-facing functions accept a connection ID, never a URL or token, and caches are keyed by connection. [ADR-5](../adr/0005-a-fake-kansoku-is-the-default-backend-and-a-real-one-gates-releases.md): the fake is the default backend, its output must pass the production wire schemas, and a real kansoku gates release. [ADR-7](../adr/0007-what-the-ui-deliberately-does-not-do.md): the UI reads only through the published API; anything missing becomes a request to kansoku. Upstream, `mori://shinzui/kansoku/okf/adrs/concepts/ADR-5` (conservative identity resolution) and `mori://shinzui/kansoku/okf/adrs/concepts/ADR-16` (governed current traits and erasure) define what the resource returns.


## Plan of Work


### Milestone 1: wire schemas, client operations and fixtures

Start by reading IR-17's delivered routes in `../kansoku/docs/api/openapi.json` (search for the new paths; they are expected under something like `/users`) and the new section of the query guide. Record the actual paths, parameter names and field names in this plan's Decision Log before writing code.

Create `packages/api/src/wire/users.ts` with zod schemas that parse kansoku's JSON and transform it into these UI-side types, exported from `packages/api/src/index.ts`:

```typescript
export interface UserTraits {
  plan?: string
  signup_source?: string
  initial_plan?: string
  country?: string
  role?: string
  company_size?: number
}

export interface UserSummary {
  userId: string
  traits: UserTraits
  firstSeenAt: string // ISO-8601 UTC instant
  lastSeenAt: string
}

export interface TraitObservation {
  value: string | number
  observedAt: string
  origin: "set" | "set_once"
}

export interface UserProfile {
  userId: string
  traits: Partial<Record<keyof UserTraits, TraitObservation>>
  firstSeenAt: string
  lastSeenAt: string
  eventCount: number
  evidence: Partial<Record<"cookie" | "device" | "fingerprint" | "email_hmac" | "email_sha256", number>>
  stitchedAnonymousSubjects: number
  organizations: { organizationId: string; traits: Record<string, string | number> }[]
}

export interface UserEvent {
  eventId: string
  eventName: string
  occurredAt: string
  source: string | null
  sourceService: string | null
  sessionId: string | null
  host: string | null
  path: string | null
  isPageView: boolean
  properties: Record<string, string | number | boolean | null>
}

export interface UserCounts {
  identified: number
  anonymous: number
}

export interface UserDirectoryInput {
  from?: string // YYYY-MM-DD, with `to`: users active in [from, to)
  to?: string
  search?: string
  order?: "last_seen" | "first_seen"
  traits?: FilterTerm[] // from packages/api/src/query/filters.ts, dimensions `user:<trait>`
  cohort?: { id: string; op: "eq" | "neq" }
}
```

Use strict object schemas only where kansoku documents a closed shape; allow unknown trait keys to pass through untyped, because kansoku may add governed traits. If kansoku's names differ (for example `firstActivityAt`), transform in the schema; the exported types above stay as written so the screen plans can rely on them. If kansoku ships something the types cannot hold (for example no set/set-once origin), make the field optional, record the gap in Surprises & Discoveries and in the parent MasterPlan, and tell the screen plans by updating their Context sections.

Add a `users` namespace to `createKansokuClient` in `packages/api/src/client.ts`: `list(input: UserDirectoryInput & PageArgs)`, `get(userId)`, `events(userId, args: { from?: string; to?: string; eventNames?: string[] } & PageArgs)`, and `counts(range: DateRange)`. Encode trait filters exactly as the metric routes already do (see how `packages/api/src/query/wire.ts` serializes `FilterTerm`s) and URL-encode user IDs in paths, because IDs may contain `@`, `/` or `:`. If the counts arrive as a `/metrics/users` grouping, implement `counts` by running that metric query and reading the two group values, so callers always get `UserCounts`.

Record one real response per route into `packages/api/src/wire/__fixtures__/` (`users-page.json`, `user-profile.json`, `user-events-page.json`, `user-counts.json`) from a disposable real kansoku (see Concrete Steps), replacing any real-looking identifiers with `user-…` IDs, and extend `packages/api/src/wire/wire.test.ts` to parse each. Add client tests in `packages/api/src/client.test.ts` that assert the request URL for each operation, including a user ID with `/` in it and two trait filters.

Acceptance: `bun run test -- packages/api` passes with the new tests, and `bun run typecheck` passes.

### Milestone 2: the fake user population

Create `packages/testing/src/fake/users.ts`, a pure module that, given the fake's seed and the current date, produces a deterministic population: 240 identified users with fixed-width IDs `user-001` ... `user-240`, plus a number of anonymous-only subjects for the counts. Today `membersOf` in `packages/testing/src/fake/store.ts` invents behavioural cohort members as `user-01` ... with a width that depends on the cohort's size (8 to 240, from `behaviouralSize` in `packages/testing/src/fake/server.ts`), so a 42-member cohort yields `user-01` while the population would say `user-001`. Change `membersOf` to return the first `seedSize` IDs of the population in population order, so every behavioural cohort member is a user the fake can profile. No existing test asserts the old IDs (checked with `grep -rnE "user-0|user-1" packages apps` on 2026-11-12). Each user gets traits drawn with `rng` (a plan from `free`, `pro`, `team`; a role; a country code; a signup source; an initial plan; a company size; and a few users with missing traits so "unset" is exercised), first and last activity times spread over the last 120 days (a few users active today, a few dormant for 90 days), evidence counts, a stitched-anonymous count, an optional organisation, and an event history generated lazily from the user's ID: `$identify`/`identify` at signup, `page_view` rows with paths from the fake's existing page list, and product events from the fake's existing event catalog, each with declared properties taken from that catalog. The history must be stable for a given seed and ID, and ordered newest first with a deterministic tiebreak.

Serve it from `packages/testing/src/fake/server.ts` at the same paths and parameters kansoku ships, implementing ordering, the active-in-range restriction, substring search, trait filters (reuse the fake's existing filter evaluation in `packages/testing/src/fake/query.ts` where it fits), cohort inclusion (via `membersOf`), Relay paging with opaque cursors (reuse whatever the fake's `paginate` helper in `store.ts` does), event-name selection, 404 problems for unknown users, and the documented bound problems (page size over 100, too many filters). Validate every fake response with the M1 schemas in `packages/testing/src/fake/server.test.ts`, and add tests for each selection, paging forward and back across equal timestamps, and the 404.

Acceptance: `bun run test -- packages/testing` passes; `bun run fake` then `curl` of the directory route returns 20 users, most recently active first.

### Milestone 3: server functions, query options, the dev card and the real check

In `apps/web/src/server/kansoku.ts`, add `listUsers` (GET; validator: connection ID, `UserDirectoryInput` fields, and a page), `getUser` (GET; connection ID and user ID), `listUserEvents` (GET; connection ID, user ID, optional range, optional event names up to 20, a page) and `getUserCounts` (GET; connection ID and a range). Keep the validators as strict as the existing ones: calendar dates match `YYYY-MM-DD`, page sizes are integers, search text has kansoku's documented bound. In `apps/web/src/lib/queries.ts`, add `usersQuery`, `userQuery`, `userEventsQuery` and `userCountsQuery`, keyed `[...connectionKey(connectionId), "users", "<operation>", args]`.

Add a "Users" card to `apps/web/src/routes/dev/api.tsx` that shows the counts for the last 30 complete days (use `todayUtc()` from `@kansoku-ui/api`), the first five directory rows, and the first user's profile and first five events, with `data-testid` values `dev-users-counts`, `dev-users-list`, `dev-user-profile`, `dev-user-events`.

Then run the real check (Concrete Steps): against a disposable real kansoku that has IR-17, seed identified users, stitched pre-login events and anonymous visitors, and run a small Vitest file `packages/api/src/users.real.test.ts`, skipped unless `KANSOKU_BASE_URL` and `KANSOKU_SERVICE_TOKEN` are set, that calls every client operation and parses it with the production schemas. This is the representative producer/consumer check the parent plan schedules before any screen depends on these schemas.

Acceptance: `bun run check` and `bun run test` pass; with the fake running, the dev page shows the four test IDs populated; the real test passes against the disposable kansoku and its output is recorded in this plan's Surprises & Discoveries.

Finally, write the ADR the parent plan assigns to this plan: allocate the next handle with `okf id next docs/adr --profile docs/adr/profile.dhall ADR` and record that the UI shows kansoku's identified users only through the users resource and the user filter of IR-18, shows evidence counts but never identifier values, shows declared properties only, and never derives a user from aggregates or writes. Validate with the command in Concrete Steps and add a log line with `okf log add docs/adr`.


## Concrete Steps


Check the gate (from the repository root):

```bash
grep -E '^(status|targetPlan):' ../kansoku/docs/improvement-requests/read-identified-users-their-profiles-and-event-history.md
jq -r '.paths | keys[]' ../kansoku/docs/api/openapi.json | grep -i user
```

Unit and fake tests, then the whole check:

```bash
bun run test -- packages/api packages/testing
bun run check
```

Exercise the fake directly:

```bash
bun run fake --port 8090
curl -s -H 'Authorization: Bearer ksk_s_fake' 'http://localhost:8090/<directory path>?first=3' | jq '.edges[].node.userId'
```

Expected, with the default seed, three `user-…` IDs ordered by last activity, newest first.

Run a disposable real kansoku as the release gate does: clone kansoku to a short path such as `~/.cache/kansoku-gate`, follow `../kansoku/docs/guides/clickhouse-migrations.md` for the first install inside `nix develop`, run the built `kansoku-server` with `KANSOKU_SERVER_PORT=18080` (ports 8080 and 8081 may be taken on this machine), issue a service key with `kansoku-server issue-key` (the token matches `ksk_[ws]_…`), and seed through `POST /v1/batch` with `userId` on identified events, `identify` events with `schemaVersion: 2` carrying traits, anonymous events sharing a session and cookie with a later identify (so they stitch), and anonymous-only events. Then:

```bash
KANSOKU_BASE_URL=http://localhost:18080 KANSOKU_SERVICE_TOKEN=ksk_s_... bun run test -- packages/api/src/users.real.test.ts
```

ADR validation after writing the ADR:

```bash
okf validate docs/adr --strict --profile docs/adr/profile.dhall --profile-enforce --log-enforce
```


## Validation and Acceptance


The plan is accepted when: the wire tests parse four recorded real responses; the fake serves the same routes and every fake response passes the same schemas; `bun run check` and `bun run test` pass; the `/dev/api` Users card shows counts, five users, one profile and five events from the fake; and the real test passes against a kansoku at IR-17's delivering commit. A fake-only pass does not satisfy acceptance.


## Idempotence and Recovery


All changes are additive. The fake's population is a pure function of its seed and date; rerunning tests gives the same users. The real kansoku is disposable and must not be `../kansoku`'s own database; delete its clone to start over. Recording fixtures overwrites the four JSON files, which is safe.


## Interfaces and Dependencies


Prerequisite: `mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-17` delivered, as described under "The gate". No other child plan is required.

Produced for other plans, with these exact names: from `@kansoku-ui/api`, the types `UserTraits`, `UserSummary`, `TraitObservation`, `UserProfile`, `UserEvent`, `UserCounts`, `UserDirectoryInput` and the client namespace `users` with `list`, `get`, `events`, `counts`; from `apps/web/src/server/kansoku.ts`, `listUsers`, `getUser`, `listUserEvents`, `getUserCounts`; from `apps/web/src/lib/queries.ts`, `usersQuery(connectionId, input & { page })`, `userQuery(connectionId, userId)`, `userEventsQuery(connectionId, userId, args & { page })`, `userCountsQuery(connectionId, { from, to })`; from `packages/testing/src/fake/users.ts`, the deterministic population whose IDs match cohort members. `docs/plans/32-enrich-the-user-profile-with-per-user-activity-charts.md` extends the fake's metric routes using this population and must not change it.

Libraries already in use: zod, TanStack Start (`createServerFn`), TanStack Query (`queryOptions`), `@internationalized/date`, Vitest.
