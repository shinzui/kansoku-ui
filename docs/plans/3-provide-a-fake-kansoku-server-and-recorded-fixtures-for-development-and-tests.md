---
id: 3
slug: provide-a-fake-kansoku-server-and-recorded-fixtures-for-development-and-tests
title: "Provide a fake kansoku server and recorded fixtures for development and tests"
kind: exec-plan
created_at: 2026-11-04T14:37:41Z
intention: "intention_01m6kfkc2ze57b93nqz2cw1zv1"
master_plan: "docs/masterplans/1-build-the-kansoku-analytics-ui.md"
provenance:
  created_by:
    model: "claude-fable-5-1"
    harness: "claude-code"
    at: 2026-11-04T14:37:41Z
  revisions:
    - model: "claude-opus-5-5"
      harness: "claude-code"
      at: 2026-11-04T16:22:27Z
      mode: "implement"
      note: "Implemented through EP-3: API layer, fake kansoku, credential boundary check"
---

# Provide a fake kansoku server and recorded fixtures for development and tests

This ExecPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.
Record friction met while implementing in the friction-log bundle as it occurs (see FRICTION.md).


## Purpose / Big Picture

Kansoku is the analytics service this repository builds a UI for. Running the real thing
locally means PostgreSQL, a qualified ClickHouse 26.8.28.14 build that runs only on arm64
macOS, a migration ceremony, and hand-issued credentials, and it ships with no sample data.
Nobody can build a chart, a screen, or a browser test against that every day, and no CI job
can run it at all. After this plan, a developer in this repository runs one command and gets
a **fake kansoku**: a small Bun HTTP server that speaks kansoku's API — every operation in
kansoku's OpenAPI document plus the two health probes — from deterministic synthetic data,
with the same authentication rules, the same bounds, and the same error documents the real
service produces. The same query always returns the same points, so browser tests can assert
exact values; cohorts and saved metric definitions can be created, listed, edited, and
deleted in memory; and a request log records whether each call carried an `Authorization`
header without ever recording the token, which is how the data layer plan proves that no
credential leaks to the browser.

You can see it working by running, from the repository root:

```bash
bun run fake
```

and then, in another terminal:

```bash
curl -sS -H 'Authorization: Bearer ksk_s_anything' \
  'http://127.0.0.1:8090/metrics/events?from=2026-07-01&to=2026-07-04&timeGrain=day' | jq .
```

which prints a `{"metric":"events","points":[…]}` document with three daily points whose
values are identical every time you run it, while
`curl -sS -i 'http://127.0.0.1:8090/metrics/events?from=2026-07-01&to=2026-07-04'` without a
token answers `401` with an `application/problem+json` body. This plan also produces the JSON
**fixtures** under `packages/testing/fixtures/` that the chart library plan renders in its
gallery, and wires Playwright so every browser test in this repository starts the fake and the
application automatically.


## Progress

- [x] M1 — Server skeleton, authentication, problems, health: `bun run fake` listens on
  `127.0.0.1:8090`, answers `/health/live` and `/health/ready`, rejects a missing or
  unknown token with 401 and a `ksk_w_` token with 403 as `application/problem+json`, logs
  every request to stdout and `GET /__fake/requests` without the token value, and
  `POST /__fake/reset` clears state.
  (2026-11-04: authentication, problems, health, the request log, and reset are covered by `server.test.ts`; the token appears in no log.)
- [x] M2 — Deterministic metric routes: all eighteen `GET /metrics/*` operations return
  `MetricResult` documents shaped per route from a request-seeded generator; repeating a
  request returns byte-identical JSON; every documented bound produces its documented
  problem code.
  (2026-11-04: all eighteen routes answer, byte-identically on repeat; every documented bound produces its code.)
- [x] M3 — Cohorts, definitions, and the schema catalog: in-memory CRUD with validation,
  Relay pagination with opaque cursors, `/cohorts/{id}/members` and `/size`, and
  `GET /v1/schemas` serving the vendored kansoku event contract with a refresh script.
  (2026-11-04: CRUD, Relay paging, members, size, and the vendored catalog (version 4) pass.)
- [x] M4 — Fixtures and contract tests: `bun run --filter @kansoku-ui/testing fixtures`
  writes one JSON fixture per route under `packages/testing/fixtures/`, `record` can refresh
  them from a real kansoku, and the vitest suite validates every fake response against the
  wire schemas.
  (2026-11-04: `fixtures` wrote 55 files; 81 tests validate each response with `@kansoku-ui/api`'s wire schemas, so `wire-local.ts` was never needed.)
- [x] M5 — Playwright wiring: `apps/web/playwright.config.ts` starts the fake and the
  application with `KANSOKU_BASE_URL=http://127.0.0.1:8090`, and a smoke spec reaches the
  application's placeholder page while the fake's request log shows the health probe.
  (2026-11-04: `bun run test:e2e` starts both servers unattended; `smoke` and `fake` projects pass.)


## Surprises & Discoveries

- vitest executes on Node, where `Bun.serve` does not exist, so the fake is a pure handler
  (`createFakeHandler`) that the suite calls directly; `startFake` wraps it in `Bun.serve` under bun and
  `node:http` under Node.
- kansoku's codes for the two authentication failures are `unauthorized` (401) and `forbidden` (403); its
  metric names for experiments are `experiment_exposures`, `experiment_conversion`, `experiment_funnel`,
  and `experiment_diagnostics`; its failing health status is `failed` (the plan said `fail`).
- With `measure=time_to_convert`, kansoku emits timing rows only (plus `entries` under totals), not counts
  and timings together; the fake follows the guide.
- Fidelity gap: real kansoku rejects a `prop:` dimension on `/metrics/events` without a finite event-name
  scope; the fake does not, because M2's acceptance groups by `source,prop:plan` on that route to reach the
  point cap. Screens must not rely on the fake for that rule; EP-6's dimension picker owns offering `prop:`
  only when events are selected.


## Decision Log

- Decision: The fake is the default backend for development and every automated test in this
  repository; a real kansoku is exercised only at the Phase 3 release gate named in the
  MasterPlan.
  Rationale: Fixed by the MasterPlan (`docs/masterplans/1-build-the-kansoku-analytics-ui.md`,
  Decision Log): real kansoku needs PostgreSQL, an arm64-macOS-only ClickHouse build, and a
  migration ceremony that CI cannot run, and browser assertions need deterministic data.
  Date: 2026-11-04

- Decision: Synthetic data is a pure function of the request. The seed is a 64-bit FNV-1a
  hash of the canonical query string (sorted keys, repeated keys kept in order), and every
  value is derived from that seed and the point's position; no clock, no randomness, no
  state.
  Rationale: Playwright specs in every later plan assert on exact rendered values; a fake that
  drifted between runs would make them flaky, and a fake that depended on wall-clock time
  would make fixtures unreproducible.
  Date: 2026-11-04

- Decision: The fake validates its own output against `@kansoku-ui/api`'s wire schemas in
  its test suite rather than carrying its own copy of the contract. Until the data layer
  plan's first milestone lands, a local copy of those schemas lives in
  `packages/testing/src/fake/wire-local.ts` and is deleted when the real ones exist.
  Rationale: Two copies of the contract would drift; the MasterPlan names this validation as
  the early producer/consumer check between the data layer and the fake.
  Date: 2026-11-04


## Outcomes & Retrospective

Complete on 2026-11-04. Every later plan has a deterministic backend, 55 fixtures under
`packages/testing/fixtures/`, and a Playwright configuration that starts both servers. The filter grammar
parser is shared with `@kansoku-ui/api` rather than reimplemented, so the fake would not catch a bug in it;
the guide's examples are tested on the api side. No friction entries were recorded under this plan.


## Context and Orientation

This repository is a bun workspace (see the MasterPlan at
`docs/masterplans/1-build-the-kansoku-analytics-ui.md`, section "Integration Points",
paragraph "Workspace layout and package names"). The scaffolding plan
`docs/plans/1-scaffold-the-workspace-design-system-and-application-skeleton.md` creates
`packages/testing` with the package name `@kansoku-ui/testing`, an empty `src/` directory,
and a `package.json` with `typecheck` and `test` scripts; this plan fills it. The
application lives in `apps/web` (`@kansoku-ui/web`), a TanStack Start application whose
server-side code will call kansoku at the base URL given by the `KANSOKU_BASE_URL`
environment variable (data layer plan,
`docs/plans/2-build-the-server-side-kansoku-connection-and-typed-api-layer.md`). Pointing
that variable at the fake is how the application runs without a real kansoku.

**Kansoku's API**, the contract this plan imitates, is described by two checked-in sources in
the sibling checkout at `../kansoku` (the Mori project `mori://shinzui/kansoku`): the
OpenAPI 3.1 document `../kansoku/docs/api/openapi.json` and the reference guide
`../kansoku/docs/guides/query-metrics.md`. Read both before writing the generator. The
thirty-five operations are: `GET /metrics/{events, page-views, acquisition, sessions, users,
stickiness, lifecycle, retention, funnel, paths, feature-adoption, conversion, revenue,
organizations, custom, experiments, experiments/conversion, experiments/funnel}` (eighteen
metric reads), `GET` and `POST /cohorts`, `GET`, `PUT`, and `DELETE /cohorts/{id}`, `GET`
and `PUT /cohorts/{id}/members`, `GET /cohorts/{id}/size`, `GET` and `POST
/metric-definitions`, `GET`, `PUT`, and `DELETE /metric-definitions/{id}`, `GET
/v1/schemas`, and the three ingest operations `POST /v1/events`, `POST /v1/batch`, `POST
/v1/beacon`. The UI never ingests, so the fake answers the three ingest routes with a 202
acknowledgement that records nothing (they exist so an SDK pointed at the fake does not
fail). Kansoku's README also documents `GET /health/live` and `GET /health/ready`, which are
not in the OpenAPI document but which the UI's footer polls.

Every metric read returns a **MetricResult**: `{"metric": "<name>", "points": [{"bucket":
"2026-07-01" | null, "group": {"<dimension>": "<text>" | null}, "value": 42}]}`. `bucket`
is an ISO date (or date-time at hour grain) when the request has a time grain and `null`
for unbucketed answers; `group` always exists and holds full dimension names such as
`source`, `prop:plan`, `user:plan`, `cohort:<uuid>`, or route-specific keys such as funnel
`step` and `index`, retention `cohort` and `offset`, paths `step`, `from`, and `to`, and
`measure` for stickiness, sessions, and experiment diagnostics. Failures are **RFC 9457
problem documents** with media type `application/problem+json` and the fields `type`
(`about:blank`), `title` (the status phrase), `status`, `detail`, `code`, and `retryable`
(`mori://shinzui/kansoku/okf/adrs/concepts/ADR-8`). Relay-paginated lists (`/cohorts`,
`/metric-definitions`, `/cohorts/{id}/members`) return `{"edges": [{"node", "cursor"}],
"pageInfo": {"hasNextPage", "hasPreviousPage", "startCursor", "endCursor"}}` and reject bad
paging with a `RelayPageError` body `{"code", "message", "retryable", "parameter"}` at 400
— a plain JSON shape, not a problem document. Authentication is a service token in
`Authorization: Bearer <token>` or `X-Api-Key: <token>`; `Authorization` wins when both are
present. Tokens prefixed `ksk_s_` read metrics; tokens prefixed `ksk_w_` are write keys and
receive 403 on every non-ingest route; anything else is 401
(`mori://shinzui/kansoku/okf/adrs/concepts/ADR-3`). Public bounds come from
`mori://shinzui/kansoku/okf/adrs/concepts/ADR-9`: a positive date range of at most 366 days
(`invalid_date_range`, `query_range_too_large`), at most 10,000 points
(`metric_result_too_large`), 1..20 funnel steps (`too_many_funnel_steps`), retention offsets
in 1..365 with at most 32 distinct values (`invalid_retention_days`,
`too_many_retention_days`), paths controls (`invalid_path_options`), at most eight AND filter
groups of at most eight OR terms within 16 KiB (`invalid_filter`), unknown parameters
(`unsupported_query_parameter`), repeated scalar parameters (`invalid_query_parameter`),
and the closed-day rule for users, stickiness, lifecycle, and retention
(`unclosed_observation_window` when `to` is later than today in UTC). Cohort and definition
lookups that miss return 404 `cohort_not_found` and `metric_not_found`; invalid bodies return
400 `invalid_cohort` and `invalid_metric`.

The **wire schemas** are zod schemas, one per OpenAPI component, that the data layer plan
places under `packages/api/src/wire/` and exports from `@kansoku-ui/api` (MasterPlan,
"Wire schemas and the typed client"). This plan's tests import them so the fake cannot emit a
shape the real client would reject. **Relay pagination** is the cursor-based paging
convention where each item carries an opaque `cursor` string and a page is requested with
`first`/`after` (forward) or `last`/`before` (backward). **Deterministic** here means the
response bytes depend only on the request. **Fixtures** are JSON response bodies saved to
disk so tests and the chart gallery can load them without a server.

This repository has no local ADRs yet; the data layer plan writes the first (the
credential boundary). The cross-repository decisions this plan must honour are kansoku's
ADR-3 (authentication), ADR-8 (problem details), ADR-9 (bounds and complete answers), and
ADR-11 (`mori://shinzui/kansoku/okf/adrs/concepts/ADR-11`: group values keep their
namespace and may be `null` or `""`, which are distinct; immature retention offsets are
omitted rather than zero). Friction met while doing this work — for example an OpenAPI
detail that contradicts the guide — is recorded with
`bun agents/skills/exec-plan/record-friction.ts log --plan docs/plans/3-provide-a-fake-kansoku-server-and-recorded-fixtures-for-development-and-tests.md …`
as described in `agents/skills/exec-plan/FRICTION.md`.


## Plan of Work

The fake lives under `packages/testing/src/fake/` and is organized as a tiny HTTP framework
over `Bun.serve` plus one module per concern:

```text
packages/testing/
├── package.json              scripts: fake, fixtures, record, refresh-contracts, test, typecheck
├── fixtures/                 <route>.json response bodies (M4)
├── contracts/
│   ├── events.json           vendored copy of ../kansoku/docs/contracts/events.json
│   └── SOURCE.md             the kansoku commit it was copied from
└── src/
    ├── index.ts              exports: startFake(options), fixture(name) loader
    ├── fake/
    │   ├── main.ts           CLI entry: parses --port, calls startFake, prints the URL
    │   ├── server.ts         Bun.serve, router, auth, request log, /__fake/* endpoints
    │   ├── problems.ts       problem(status, code, detail, retryable) → Response
    │   ├── query.ts          parses and validates the common metric query contract
    │   ├── seed.ts           canonical query string → 64-bit seed; seeded PRNG
    │   ├── metrics/          one module per route family (see M2)
    │   ├── store.ts          in-memory cohorts and definitions, Relay paging
    │   ├── schemas.ts        serves contracts/events.json as the SchemaCatalog
    │   └── wire-local.ts     temporary zod schemas until @kansoku-ui/api M1 lands
    └── scripts/
        ├── fixtures.ts       generates fixtures/ from a fresh fake
        ├── record.ts         records fixtures/ from a real kansoku
        └── refresh-contracts.ts
```

**M1 — Server skeleton, authentication, problems, health.** `server.ts` exports
`startFake({port = 8090, hostname = "127.0.0.1"})` returning `{url, stop(), requests()}`.
It uses `Bun.serve({hostname, port, fetch})`; `fetch` matches the method and path against a
small table of route patterns (write a `match(pattern, pathname)` that handles one `{id}`
segment; do not add a dependency for this) and dispatches. Before dispatch it appends
`{at, method, path, hasAuthorization: boolean, hasApiKey: boolean}` to an in-memory array and
prints one line per request to stdout — never the header value. Health routes bypass
authentication and return `{"status":"ok","check":"all","failingSince":null}`; set
`FAKE_UNREADY=1` in the environment (or `POST /__fake/health {"ready": false}`) to make
`/health/ready` answer 503 with `{"status":"fail","check":"clickhouse_query_reachable",
"failingSince":"<iso>"}` so the footer's amber state can be tested. Every other route runs the
authentication rule from Context and Orientation and answers with `problems.ts`, which
builds `Response.json(body, {status, headers: {"content-type": "application/problem+json"}})`
with `type: "about:blank"` and the standard title for the status. `GET /__fake/requests`
returns the log as JSON and `POST /__fake/reset` empties the log and the store. The three
ingest routes answer `202` with `{"accepted": 1, "rejected": []}` without parsing the body.
Unknown paths answer 404 as a problem with code `not_found`; a known path with the wrong
method answers 405.

**M2 — Deterministic metric routes.** `query.ts` parses the common contract exactly as
kansoku documents it: `from` and `to` as `YYYY-MM-DD` (both required; `to` must be later
than `from`; the range must be at most 366 days), `timeGrain` in `hour | day | week | month`
(default `day`), `groupBy` as one or two distinct comma-separated full dimension names,
`filter` repeated (each a JSON object `{dimension, op, value?}`, an `{or: [...]}` object, or
the shorthand `dim:op:value` with `|` alternatives; validate the grammar and the eight-by-eight
bound and reject with `invalid_filter`), and `includeBots` as `true | false`. Any parameter the
route does not accept is `unsupported_query_parameter`; a repeated scalar parameter is
`invalid_query_parameter`. Route modules under `metrics/` declare which extra parameters they
accept and produce their points. `seed.ts` canonicalizes the parsed request (route, then
parameters sorted by name with repeated values in received order) into one string, hashes it
with 64-bit FNV-1a into a `bigint`, and exposes `rng(seed, ...salts)` returning a value in
`[0, 1)` from a splitmix64 step over the seed combined with the salts (bucket index, group
index, measure). The shapes per route follow the guide: `events` and `page-views` produce a
base level (hundreds to low thousands) with weekly seasonality (weekends at 60 %) and
mild noise; `users` produces `calendar` counts around a tenth of events, and for
`window=rolling7|rolling30` a smoothed series about four and twelve times higher; `sessions`
produces `count`, `bounce_rate` in `[0.2, 0.6]`, or `average_duration_seconds` in `[40,
400]` per `measure`; `acquisition` defaults to `groupBy=channel` with channels `direct`,
`organic_search`, `paid_search`, `referral`, `social`, `email` summing per bucket;
`stickiness` emits three points per bucket with `group.measure` in `daily_active`,
`rolling30_active`, `ratio`; `lifecycle` emits `group.status` in `new`, `returning`,
`resurrecting`, `dormant` with new + returning + resurrecting consistent across the series;
`retention` emits `bucket: null` points with `group.cohort` (one per day in the range) and
`group.offset` (`0` then the requested `days`), offset 0 as the cohort size and later offsets
decaying geometrically (around 45 %, 30 %, 22 %, 15 % at 1, 7, 14, 30), omitting any offset
whose day `cohort + offset` is not fully before `to` (the immature rule of ADR-11);
`funnel` emits `bucket: null` points with `group.step` and one-based `group.index` and
`group.measure: "count"`, reach decreasing by 35–60 % per step, plus `p50_seconds` and
`p90_seconds` points for steps two onward when `measure=time_to_convert`, and an `entries`
point when `counting=totals`; `paths` emits `group.step`, `group.from`, `group.to` for
`steps` transitions (default 5) with `top` kept transitions (default 10) plus one `(other)`
fold per step and an `(end)` transition on the last step, in kansoku's documented ordering;
`feature-adoption` groups by `prop:feature` by default with four features; `conversion`
returns one unbucketed ratio in `[0.1, 0.4]`; `revenue` produces sums with occasional spikes;
`organizations` counts in the tens; `experiments` emits per-variant exposure counts (variants
`control`, `treatment`) or, for `measure=diagnostics`, `metric: "experiment_diagnostics"`
with `exposed_users`, `multiple_exposure`, `assigned_users`, and `variant_share` rows;
`experiments/conversion` emits `exposed`, `converted`, and `rate` per variant;
`experiments/funnel` is the funnel shape per variant; and `custom` either requires `metric`
(looked up in the store, 404 `metric_not_found` when absent) or the ad-hoc parameters
(`events`, `aggregation`, optional `property`, `denominatorEvents`,
`denominatorAggregation`; reject bad combinations with `invalid_metric`) and produces a
series shaped by the aggregation (sums for `sum`, means in `[1, 100]` for `average`, ratios
for `ratio`). When a request has one or two `groupBy` dimensions, each route produces four
to six deterministic group values per dimension drawn from a small vocabulary per namespace
(`source`: `web`, `backend`, `ios`; `prop:plan`: `free`, `pro`, `enterprise`, `""`, `null`
— keep the empty string and `null` so the UI's "(empty)" and "(missing)" labels can be
tested; `user:*` and `org:*`: three text values; `cohort:<uuid>`: `in`, `out`). The
generator computes the point count before emitting and answers `metric_result_too_large`
when it would exceed 10,000; it enforces the closed-day rule for `users`, `stickiness`,
`lifecycle`, and `retention` against the real current UTC date (this is the one place the
clock is consulted, and only to reject). Every metric response is serialized with
`JSON.stringify` over objects built in a fixed key order so repeated requests are
byte-identical.

**M3 — Cohorts, definitions, and the schema catalog.** `store.ts` holds two maps keyed by
UUID (generated with `crypto.randomUUID()`), each row `{id, definition, createdAt,
updatedAt}` with timestamps from the real clock (lists are current reads, not fixtures).
Cohort validation follows the guide: `name` (1..200 characters) unique within the store,
`kind` in `behavioural | static` and immutable on `PUT` (changing it is `invalid_cohort`),
behavioural `conditions` of one to four entries each with exactly one of `did` or `didNot`, a
`withinDays` in 1..365, optional non-negative `atLeast` and `atMost`, optional `filters`;
`traits` only `user:` dimensions. `PUT /cohorts/{id}/members` accepts `{"userIds": [...]}`
with at most 50,000 non-empty strings of at most 1024 characters, deduplicates, and
replaces; it is rejected with `invalid_cohort` on a behavioural cohort. `GET
/cohorts/{id}/members?from&to&first|after|last|before` lists member IDs (`Connection_Text`)
— for a static cohort the uploaded IDs sorted; for a behavioural cohort a deterministic list
of `user-<n>` IDs whose length comes from the seed. `GET /cohorts/{id}/size?from&to`
returns `{"size": n}` consistent with the member list. Definitions validate against the
`CustomDefinition` union: a simple definition (`name`, optional `description`, `eventNames`
1..100, `aggregation` in `count | unique_count | sum | average`, `aggregationProperty`
required for `sum`/`average`, `filters` as grammar strings, `groupBy` up to two, `timeGrain`
optional) or a ratio (`name`, `numerator`, `denominator` each a simple definition with empty
`groupBy` and no `timeGrain`); a duplicate name is `invalid_metric`; misses are
`metric_not_found`. Relay paging in `store.ts` sorts rows by UUID, encodes cursors as
`base64url("c:" + id)` for cohorts and `"d:" + id` for definitions, and rejects a cursor of
the other kind or an undecodable one with the `RelayPageError` body and code
`invalid_cursor`; `first` and `last` are 0..100 (default 20 when neither is given); combining
`first` with `last` or `before`, or `last` with `after`, is a `RelayPageError` naming the
offending `parameter`. `schemas.ts` reads `packages/testing/contracts/events.json` once and
serves it verbatim at `GET /v1/schemas` with `content-type: application/json;charset=utf-8`;
this route needs no token, as in kansoku. `scripts/refresh-contracts.ts` copies
`../kansoku/docs/contracts/events.json` into `packages/testing/contracts/` and writes
`SOURCE.md` with the kansoku commit (`git -C ../kansoku rev-parse HEAD`) and the date, so a
reviewer knows which catalog version the fake speaks.

**M4 — Fixtures and contract tests.** `scripts/fixtures.ts` starts a fake on an ephemeral
port, issues one canonical request per metric route with a fixed range (`from=2026-07-01`,
`to=2026-07-31`, the route's default grain, and for grouped variants `groupBy=source`), plus
one request per error code it can trigger, and writes the bodies to
`packages/testing/fixtures/<route>.json`, `<route>.grouped.json`, and `problems/<code>.json`;
it also creates one behavioural and one static cohort and one simple and one ratio definition
and saves their responses, so the fixtures directory is a complete catalog of kansoku's
shapes. `scripts/record.ts` performs the same requests against `KANSOKU_BASE_URL` with
`KANSOKU_SERVICE_TOKEN` when both are set (otherwise it exits 2 with a one-line
explanation), writes to the same files, and prefixes each file with nothing — the fixture
format is the raw body, and `fixtures/SOURCE.md` records whether the set was generated or
recorded and from where. `src/index.ts` exports `fixture(name)` which reads and parses a
fixture synchronously for use in vitest and in the chart gallery. The vitest suite
`src/fake/server.test.ts` starts a fake on an ephemeral port in `beforeAll`, exercises every
operation, and asserts: each success body parses with the matching wire schema from
`@kansoku-ui/api` (or `wire-local.ts` until that package exists), each error body parses as
`problemDetails` or `relayPageError` with the documented code, two identical requests return
identical bytes, two requests differing only in `filter` return different values, the
closed-day rule fires for `to` beyond today, the point cap fires for `timeGrain=hour` over a
year with two dimensions, and the request log shows `hasAuthorization: true` without the
token appearing anywhere in the log output.

**M5 — Playwright wiring.** EP-1 leaves `apps/web/playwright.config.ts` with a single
`webServer` entry for the application. This plan replaces it with two entries: the fake
(`bun run --filter @kansoku-ui/testing fake --port 8090`, readiness URL
`http://127.0.0.1:8090/health/live`) and the application (`bun run --filter
@kansoku-ui/web dev --port 3000`, readiness URL `http://localhost:3000`) with the
environment `KANSOKU_BASE_URL=http://127.0.0.1:8090` and `KANSOKU_SERVICE_TOKEN=ksk_s_fake`
on the application entry, `reuseExistingServer: !process.env.CI` on both. A spec
`apps/web/e2e/fake/smoke.spec.ts` loads `/`, asserts the page has a level-one heading, then
fetches `http://127.0.0.1:8090/__fake/requests` from the test and asserts that it contains at
least one entry (the health probe once EP-4 lands; until then the spec calls
`/health/live` itself through the fake and asserts the log grew) and that no entry's JSON
contains the string `ksk_s_fake`.


## Concrete Steps

All commands run from the repository root unless stated otherwise, inside `nix develop` (or
with bun 1.4.2 and Node 22 on the path).

Add the scripts to `packages/testing/package.json` (EP-1 created the manifest; keep its
`name`, `private`, `type`, and `exports` fields):

```json
{
  "scripts": {
    "fake": "bun src/fake/main.ts",
    "fixtures": "bun src/scripts/fixtures.ts",
    "record": "bun src/scripts/record.ts",
    "refresh-contracts": "bun src/scripts/refresh-contracts.ts",
    "typecheck": "tsc --noEmit",
    "test": "vitest run"
  }
}
```

and the root convenience script in `package.json`: `"fake": "bun run --filter
@kansoku-ui/testing fake"`, mirrored in the `justfile` as a `fake` recipe. The fake has no
runtime dependencies beyond bun; `zod` (pinned 4.6.7, the workspace pin) is a dependency for
validation, and `@kansoku-ui/api` is a `workspace:*` dependency once it exists.

Vendor the contract and start the server:

```bash
bun run --filter @kansoku-ui/testing refresh-contracts
bun run fake
```

Expected output:

```text
copied ../kansoku/docs/contracts/events.json (catalogVersion 4) at <commit>
fake kansoku listening on http://127.0.0.1:8090
GET /health/live auth=none
GET /metrics/events auth=bearer
```

Exercise it from a second terminal:

```bash
curl -sS -i 'http://127.0.0.1:8090/metrics/events?from=2026-07-01&to=2026-07-03' | head -3
curl -sS -H 'Authorization: Bearer ksk_w_writer' \
  'http://127.0.0.1:8090/metrics/events?from=2026-07-01&to=2026-07-03' | jq .code
curl -sS -H 'Authorization: Bearer ksk_s_x' \
  'http://127.0.0.1:8090/metrics/events?from=2026-07-01&to=2026-07-03&groupBy=source' \
  | jq -c '.points[0]'
curl -sS -H 'Authorization: Bearer ksk_s_x' \
  'http://127.0.0.1:8090/metrics/retention?from=2026-07-01&to=2026-07-10&days=1,7' \
  | jq -c '[.points[] | .group.offset] | unique'
```

Expected output:

```text
HTTP/1.1 401 Unauthorized
content-type: application/problem+json
"forbidden_credential"
{"bucket":"2026-07-01","group":{"source":"backend"},"value":412}
["0","1","7"]
```

Use the stable codes kansoku documents for the two authentication failures; read
`../kansoku/docs/guides/send-events.md` and `query-metrics.md` for their exact spelling and
copy it (the names above are illustrative until verified — record a friction entry if the
guides disagree with the server's OpenAPI document). Create a cohort and page through it:

```bash
curl -sS -X POST http://127.0.0.1:8090/cohorts -H 'Authorization: Bearer ksk_s_x' \
  -H 'content-type: application/json' -d '{"name":"q3_beta","kind":"static"}' | jq -c .
curl -sS 'http://127.0.0.1:8090/cohorts?first=1' -H 'Authorization: Bearer ksk_s_x' \
  | jq -c '.pageInfo'
curl -sS 'http://127.0.0.1:8090/cohorts?first=1&last=1' -H 'Authorization: Bearer ksk_s_x'
```

Expected output (UUID and timestamps vary):

```text
{"id":"…","definition":{"name":"q3_beta","kind":"static"},"createdAt":"…","updatedAt":"…"}
{"hasNextPage":false,"hasPreviousPage":false,"startCursor":"…","endCursor":"…"}
{"code":"invalid_cursor_arguments","message":"first cannot be combined with last","retryable":false,"parameter":"last"}
```

Generate the fixtures and run the tests:

```bash
bun run --filter @kansoku-ui/testing fixtures
ls packages/testing/fixtures | head
bun run --filter @kansoku-ui/testing test
```

Expected output:

```text
wrote 24 fixtures to packages/testing/fixtures (generated by fake)
acquisition.json  conversion.json  events.grouped.json  events.json  …
 ✓ src/fake/server.test.ts (41 tests)
```

Finally run the browser smoke, which starts both servers:

```bash
bun run --filter @kansoku-ui/web test:e2e -- --project fake
```

Expected output ends with `1 passed`.


## Validation and Acceptance

M1 is accepted when `bun run fake` prints the listening line, `curl` without a token on any
metrics route returns `401` with `content-type: application/problem+json` and a body whose
`code` is kansoku's unauthenticated code and whose `retryable` is `false`, a `ksk_w_` token
returns `403`, `/health/live` returns 200 without a token, `POST /__fake/health
{"ready":false}` turns `/health/ready` into a 503, `GET /__fake/requests` lists the calls
with `hasAuthorization` flags, and grepping the fake's stdout and the requests JSON for the
token string finds nothing.

M2 is accepted when all eighteen metric reads answer 200 for the canonical fixture request;
running the same `curl` twice yields identical bytes (`curl … | sha256sum` twice); each
documented error is reproducible — `to` before `from` → `invalid_date_range`, a 400-day range
→ `query_range_too_large`, `timeGrain=minute` → `invalid_query_parameter` or
`unsupported_query_parameter` as kansoku documents for that case, `groupBy=a,b,c` →
`invalid_query_parameter`, `filter=notjson` → `invalid_filter`, nine filters →
`invalid_filter`, `users?to=<tomorrow>` → `unclosed_observation_window`, `funnel` with 21
steps → `too_many_funnel_steps`, `retention?days=0` → `invalid_retention_days`,
`paths?top=50` → `invalid_path_options`, `metrics/events?timeGrain=hour&from=2025-01-01&to=2026-01-01&groupBy=source,prop:plan` → `metric_result_too_large`; and the retention answer
for a range ending today omits offsets that are not yet mature.

M3 is accepted when the cohort and definition transcripts above behave as shown, a `PUT`
changing a cohort's `kind` returns `invalid_cohort`, a `PUT` of 50,001 member IDs returns
`invalid_cohort`, `GET /cohorts/<unknown>` returns 404 `cohort_not_found`, `GET
/metric-definitions/<unknown>` returns 404 `metric_not_found`, `GET /metrics/custom?metric=<saved
name>&from&to` returns a result named after the saved definition, and `GET /v1/schemas`
returns the vendored catalog with `catalogVersion` equal to the kansoku file's.

M4 is accepted when `packages/testing/fixtures/` holds a success fixture for every metric
route, a grouped variant for the bucketed routes, one problem fixture per code the fake can
produce, and the cohort and definition fixtures; `fixtures/SOURCE.md` states the origin; and
`bun run --filter @kansoku-ui/testing test` passes with every response validated by a wire
schema. If `@kansoku-ui/api` already exports the wire schemas, the suite imports them and
`wire-local.ts` must not exist.

M5 is accepted when `bun run --filter @kansoku-ui/web test:e2e -- --project fake` starts
both servers unattended and passes, and `bun run test:e2e` from the root does the same for
every project that exists at the time.


## Idempotence and Recovery

Every step is repeatable. `refresh-contracts` overwrites the vendored file and `SOURCE.md`;
`fixtures` overwrites the fixtures directory wholesale (it deletes files it did not write so
stale fixtures cannot linger); `record` does the same against a real service and fails
without writing anything if any request fails. The fake holds all state in memory, so
restarting it or calling `POST /__fake/reset` is the universal reset. If port 8090 is taken,
pass `--port <n>` and set `KANSOKU_BASE_URL` accordingly; Playwright's configuration reads
`FAKE_PORT` (default 8090) so the two stay aligned. If a test leaves a fake running,
`lsof -i :8090` names the process. Nothing in this plan touches `../kansoku`; the refresh
script only reads from it.


## Interfaces and Dependencies

This plan requires the scaffolding plan
(`docs/plans/1-scaffold-the-workspace-design-system-and-application-skeleton.md`) to be
complete: the bun workspace, `packages/testing` with its manifest, `apps/web` with a
Playwright configuration and a `dev` script on port 3000, and the toolchain pins listed in
the MasterPlan's "Toolchain pins" paragraph (`vitest` 5.0.5, `@playwright/test` 1.64.1,
`zod` 4.6.7, `typescript` 7.0.2). It consumes, as a soft dependency, the data layer plan's
first milestone (`docs/plans/2-build-the-server-side-kansoku-connection-and-typed-api-layer.md`,
M1: wire schemas under `packages/api/src/wire/`, exported from `@kansoku-ui/api`); until it
lands, `packages/testing/src/fake/wire-local.ts` carries local zod schemas written from
`../kansoku/docs/api/openapi.json` and the test suite imports from there. Removing
`wire-local.ts` and switching the import is the reconciliation step, recorded in this plan's
Progress when done.

This plan provides, for every later plan: the `@kansoku-ui/testing` package exporting
`startFake(options)` and `fixture(name)` from `packages/testing/src/index.ts`; the `bun run
fake` and `bun run --filter @kansoku-ui/testing {fake, fixtures, record, refresh-contracts}`
scripts; the fixtures directory consumed by the chart library plan's gallery
(`docs/plans/5-build-the-chart-library-on-tanstack-charts.md`); the `/__fake/requests` and
`/__fake/reset` endpoints consumed by the data layer plan's credential boundary check and by
every Playwright suite's `beforeEach`; and the two-server `webServer` configuration in
`apps/web/playwright.config.ts` that the shell plan
(`docs/plans/4-build-the-application-shell-with-rail-right-sidebar-footer-sheet-and-tabs.md`)
and every screen plan assume. Libraries whose choice matters: bun's built-in `Bun.serve`
(no HTTP framework), `zod` for validation, `vitest` for the suite, and `@playwright/test` for
the smoke; the fake must not import anything from `apps/web` or `packages/ui`.
