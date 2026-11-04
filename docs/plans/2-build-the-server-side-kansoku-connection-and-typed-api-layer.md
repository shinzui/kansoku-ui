---
id: 2
slug: build-the-server-side-kansoku-connection-and-typed-api-layer
title: "Build the server-side kansoku connection and typed API layer"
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

# Build the server-side kansoku connection and typed API layer

This ExecPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.
Record friction met while implementing in the friction-log bundle as it occurs (see FRICTION.md).


## Purpose / Big Picture

Kansoku answers analytics questions over HTTP, but only to a caller that presents a
**service token** (an account credential of the form `ksk_s_…`), and its metrics routes are
not CORS-enabled, so a browser page served from another origin cannot call them at all.
This plan builds the one layer in the repository that talks to kansoku: a typed client that
runs on the TanStack Start server, a registry of named **connections** (a kansoku base URL
plus its service token, configured in the server's environment), and the **server
functions** (functions that the browser calls like ordinary async functions but that execute
on the server) through which every screen asks for data. The token never leaves the server.

After this plan, a developer can configure `KANSOKU_BASE_URL` and `KANSOKU_SERVICE_TOKEN`
(or a JSON list of connections), start the application, open the development-only page
`http://localhost:3000/dev/api`, and see the configured connections by name, kansoku's
health, and the answer to "how many events in the last seven days" fetched through a server
function, with the browser's network log showing requests only to `localhost:3000` and no
token anywhere. Every later screen builds on the same pieces: the `MetricQuery` type that
describes a question, the `queryOptions` factories that fetch its answer through TanStack
Query, the `KansokuError` that renders kansoku's problem documents verbatim, and the
connection switcher's cookie. This plan also writes the repository's first architecture
decision record, because the server-side credential boundary is the decision every other
plan depends on.


## Progress

- [x] M1 — Wire schemas and the query model: `packages/api/src/wire/*.ts` zod schemas for
  every kansoku response shape, `packages/api/src/limits.ts`,
  `packages/api/src/errors.ts`, and `packages/api/src/query/*` (`MetricQuery`, dimensions,
  filters, `toWireParams`, `metricQuerySearchSchema`, `validateBounds`, presets) exist and
  `bun run test` passes parsing tests against the examples copied from kansoku's
  `query-metrics.md` and `events.json`. This is the milestone the MasterPlan names "EP-2
  M1"; EP-3 and EP-5 may start once it is accepted.
  (2026-11-04: 44 wire and query tests pass, including the guide's revenue and paths examples.)
- [x] M2 — Typed client: `createKansokuClient` in `packages/api/src/client.ts` covers all
  thirty-five operations plus the two health probes; vitest tests with a stubbed `fetch`
  prove success parsing, `application/problem+json` and Relay page errors becoming
  `KansokuError`, `;charset=utf-8` media acceptance, and 401/403 handling.
  (2026-11-04: `client.test.ts` passes, including `;charset=utf-8` media, problem and Relay errors, and 401/403.)
- [x] M3 — Connection registry: `@kansoku-ui/api/server` exports `loadConnections`,
  `resolveConnection`, and `toConnectionSummary`; the three configuration forms parse, a
  malformed entry fails loudly, and a summary never contains the token (tested).
  (2026-11-04: `connections.test.ts` passes; a malformed entry fails without echoing its token.)
- [x] M4 — Server functions and query options: `apps/web/src/server/kansoku.ts`,
  `apps/web/src/lib/queries.ts`, `apps/web/src/lib/connection.tsx`, the
  `kansoku-ui.connection` cookie, and the `/dev/api` page work against a running kansoku or
  the fake; the production client bundle contains no connection-loading code.
  (2026-11-04: `/dev/api` shows the connection, `live: ok, ready: ok`, and a point count; the built `.output/public` holds no `KANSOKU_CONNECTIONS`, `KANSOKU_SERVICE_TOKEN`, or `loadConnections`.)
- [x] M5 — Credential boundary check, first ADR, and improvement request: the `/dev/api`
  page exercised in a browser against the fake server shows no token in the network log and
  the fake's request log shows the Bearer header; `docs/adr/0001-…` is written and validates;
  the `kansoku-ts-client` issue is filed and its URL recorded here.
  (2026-11-04: `apps/web/e2e/fake/smoke.spec.ts` passes against the fake; ADR-1 validates; issue filed at https://github.com/shinzui/kansoku-ts-client/issues/1.)


## Surprises & Discoveries

- A funnel's `exclude` repeats (`exclude=a&exclude=b`), while paths' `exclude` is a single CSV value:
  kansoku's served API declares them differently and the guide says "only `filter` and funnel `exclude`
  may repeat". `toWireParams` follows that, rather than this plan's "joined with commas" for both.
- `PUT /cohorts/{id}/members` answers `CohortSize` and `DELETE` answers a JSON boolean, per the OpenAPI
  document. `cohorts.replaceMembers` returns the new size.
- `MetricPoint.bucket` is optional in the OpenAPI document, so `metricPoint` defaults an absent bucket to
  null: consumers only ever see `string | null`.
- Hour buckets from kansoku are `toString(toStartOfHour(...))`, so `2026-07-01 13:00:00` (space, no zone,
  UTC), not ISO. Week buckets are Mondays and may precede `from`. EP-5's bucket parsing must accept these.
- Keys of `MetricQueryOf<Route>` cannot use `Extract`, because several routes share a union variant;
  it narrows `route` as well.


## Decision Log

- Decision: The TanStack Start server is the only caller of the kansoku API; service tokens
  are server-side configuration and never reach the browser. This plan records the decision
  as this repository's first ADR.
  Rationale: Fixed by the MasterPlan: kansoku's metrics routes are not CORS-enabled
  (`mori://shinzui/kansoku/okf/adrs/concepts/ADR-1`) and a service token is an account
  credential (`mori://shinzui/kansoku/okf/adrs/concepts/ADR-3`). It diverges deliberately
  from `mori://shinzui/keiro-ui/okf/adrs/concepts/ADR-5` (no backend-for-frontend).
  Date: 2026-11-04

- Decision: `packages/api` hand-writes the client over zod wire schemas instead of consuming
  `mori://shinzui/kansoku-ts-client`; an improvement request is filed there.
  Rationale: Fixed by the MasterPlan: that client's Orval pipeline accepts only
  `application/json` responses, while kansoku answers errors as `application/problem+json`
  and success as `application/json;charset=utf-8`; the surface is thirty-five uniform
  operations.
  Date: 2026-11-04

- Decision: Server functions return a result union `{ ok: true, data } | { ok: false, error
  }` where `error` is a serialized `KansokuError`; `queries.ts` unwraps it and throws a
  `KansokuError` on the client.
  Rationale: Start serializes a thrown `Error` as its message only, which would lose the
  problem document's `code`, `status`, and `retryable`. A data-shaped result crosses the
  boundary intact and keeps the server function's return type honest.
  Date: 2026-11-04

- Decision: Requests always send filters in kansoku's JSON form (one object per AND group,
  `{"or": [...]}` for alternatives); the shorthand grammar (`dimension:op:value|…`) is
  supported only for reading and writing saved definitions, which store grammar strings.
  Rationale: The JSON form preserves arbitrary text (a literal `|` is ambiguous in
  shorthand) and is what kansoku documents for typed clients; saved `MetricDefinition.filters`
  are grammar strings by contract, so EP-8's editor needs both directions.
  Date: 2026-11-04

- Decision: `Dimension` is a template-literal union (`"source" | \`prop:${string}\` | …`) rather than a
  branded string.
  Rationale: literals type-check as written, `"sorce"` does not, and no plan needs a cast; `parseDimension`
  still validates text from elsewhere, including the cohort UUID the type cannot express.
  Date: 2026-11-04

- Decision: `runMetric` is a POST server function although it only reads, and the package also exports
  `./query` and `./wire` entries beside the root and `./server`.
  Rationale: 16 KiB of filter JSON, encoded again into a URL, exceeds a server's request-line limit; EP-7
  imports `@kansoku-ui/api/query`. `getConnectionState` joins the planned functions so a deployment with no
  configuration renders guidance from the root route instead of crashing it.
  Date: 2026-11-04


## Outcomes & Retrospective

Complete on 2026-11-04. The browser reaches kansoku only through typed server functions; the credential
boundary is executable as `apps/web/e2e/fake/smoke.spec.ts`. The real-kansoku repetition of the boundary
check is deferred to the Phase 3 release gate, where a local instance is required anyway. No friction
entries were recorded under this plan.


## Context and Orientation

**Where things are.** The workspace from
`docs/plans/1-scaffold-the-workspace-design-system-and-application-skeleton.md` has an empty
`packages/api` (`@kansoku-ui/api`, exports `.` → `src/index.ts` and `./server` →
`src/server/index.ts`) and the Start application `apps/web` (`@kansoku-ui/web`) whose
`src/router.tsx` creates one `QueryClient` per router and whose `src/routes/__root.tsx`
already runs a loader (for the theme cookie). Kansoku's source of truth is the sibling
checkout `../kansoku` (`mori://shinzui/kansoku`): the OpenAPI document
`../kansoku/docs/api/openapi.json` (OpenAPI 3.1, title "Kansoku Analytics API", 35
operations, 48 component schemas), the reference `../kansoku/docs/guides/query-metrics.md`
(the query contract, limits, codes, and every route's semantics),
`../kansoku/docs/guides/web-enrichment.md` (the enrichment dimensions),
`../kansoku/docs/guides/operations.md` (health bodies), and the registered event catalog
`../kansoku/docs/contracts/events.json`. Read `query-metrics.md` in full before M1; the
summary below is a map, not a substitute.

**The kansoku contract in brief.** Every metric route is `GET /metrics/<name>` and requires
`from` and `to` as `YYYY-MM-DD`; the range is half-open in UTC (`from` inclusive, `to`
exclusive) and at most 366 days. Most routes accept `timeGrain` (`hour`, `day`, `week`,
`month`; default `day`), `groupBy` (one or two comma-separated dimension names), and a
repeatable `filter` whose value is a URL-encoded JSON object `{dimension, op, value}` with
`op` in `eq`, `neq`, `in`, `contains`, `gt`, `lt`, `set`, `unset` (`set`/`unset` omit
`value`), or `{"or": [term, …]}` with at most eight terms; at most eight `filter`
parameters (AND), 100 values per `in`, 1024 UTF-8 bytes per string, 16 KiB of decoded filter
JSON per request. Dimensions are the builtins `event_name`, `source`, `source_service`,
`host`, `route`, `organization`; the enrichment and session names `channel`,
`browser_family`, `os_family`, `device_class`, `country_code`, `is_bot`, `utm_source`,
`utm_medium`, `utm_campaign`, `utm_content`, `utm_term`, `referrer_host`, `entry_page`,
`exit_page`; and the namespaces `prop:<property>`, `user:<trait>`, `org:<trait>`, and
`cohort:<uuid>` (grouping labels `in`/`out`), with the dimension `cohort` and `eq`/`neq`
plus a UUID for filtering. Route-specific parameters, from the OpenAPI document:

```text
events, revenue                 groupBy timeGrain filter
page-views, stickiness,         groupBy timeGrain filter includeBots
  lifecycle
acquisition                     groupBy timeGrain filter measure=sessions|users includeBots
sessions                        groupBy timeGrain filter measure=count|bounce_rate|average_duration_seconds includeBots
users                           groupBy timeGrain filter window=calendar|rolling7|rolling30 includeBots
                                aggregate=users|organizations attribution=event|user_organization
feature-adoption, conversion,   groupBy timeGrain filter aggregate attribution
  organizations
retention                       groupBy timeGrain filter days mode=on|on_or_after cohort=window|lifetime
                                includeBots aggregate attribution
funnel                          steps* window mode=sequential|strict|any_order measure=count|time_to_convert
                                counting=uniques|totals attribution exclude groupBy filter aggregate
paths                           start|end by=event|route steps top window events exclude filter
experiments                     experiment timeGrain measure=exposures|diagnostics groupBy filter
experiments/conversion          experiment* event* groupBy filter
experiments/funnel              experiment* steps* + the funnel options
custom                          groupBy timeGrain filter metric | events aggregation property
                                denominatorEvents denominatorAggregation
```

Every successful metric answer is a `MetricResult`:

```json
{
  "metric": "events",
  "points": [
    { "bucket": "2026-07-20", "group": { "source": "web" }, "value": 42 }
  ]
}
```

`bucket` is `null` for an unbucketed answer; `group` is always an object whose values are
strings or `null` (`null`, `""`, and the literal `other` are distinct); at most 10,000
points come back, else the request fails. Every failure is RFC 9457 `application/problem+json`
(`mori://shinzui/kansoku/okf/adrs/concepts/ADR-8`), for example:

```json
{
  "type": "about:blank",
  "title": "Bad Request",
  "status": 400,
  "detail": "narrow the query range or grouping to at most 10000 metric points",
  "code": "metric_result_too_large",
  "retryable": false
}
```

Stable codes this layer must know by name: `invalid_date_range`, `query_range_too_large`,
`invalid_path_options`, `too_many_funnel_steps`, `invalid_retention_days`,
`too_many_retention_days`, `metric_result_too_large`, `query_resource_limit`,
`unclosed_observation_window`, `unsupported_query_parameter`, `invalid_query_parameter`,
`invalid_filter`, `invalid_metric`, `metric_not_found`, `cohort_not_found`,
`invalid_cohort`, `malformed_request`; 401 for an unknown or revoked token, 403 for a write
key on a metrics route, retryable 503 for storage or key-store outages
(`mori://shinzui/kansoku/okf/adrs/concepts/ADR-9` fixes the bounds and the
complete-or-error rule). Users, stickiness, lifecycle, and retention observe complete UTC
days: `to` must be no later than today's UTC date or the server returns
`unclosed_observation_window`.

The resource routes are `GET/POST /cohorts`, `GET/PUT/DELETE /cohorts/{id}`,
`GET/PUT /cohorts/{id}/members`, `GET /cohorts/{id}/size`, and `GET/POST
/metric-definitions`, `GET/PUT/DELETE /metric-definitions/{id}`. Lists are Relay connections
(`{edges: [{node, cursor}], pageInfo: {hasNextPage, hasPreviousPage, startCursor?,
endCursor?}}`, `first`/`after` or `last`/`before`, default 20, maximum 100) whose pagination
faults are a 400 JSON body `{code, message, retryable, parameter?}` rather than a problem
document. A cohort is `{id, definition: {name, kind: "behavioural" | "static", conditions?,
traits?}, createdAt, updatedAt}` with conditions `{did | didNot, withinDays, atLeast?,
atMost?, filters?}`; members are `{userIds: string[]}` (at most 50,000); size is `{size}`.
A saved metric is `{id, definition, createdAt, updatedAt}` where `definition` is either a
simple `MetricDefinition` (`{name, description?, eventNames, aggregation: count |
unique_count | sum | average, aggregationProperty?, filters: string[], groupBy: string[],
timeGrain?}`) or a `RatioMetric` (`{name, description?, numerator, denominator}`). The
catalog `GET /v1/schemas` returns `{catalogVersion, service, identifierKinds, events:
{<name>: {versions: [{version, note, properties: [{name, type, required, description?,
minLength?, minimum?, multipleOf?, pattern?}]}]}}}` and needs no credential; the twelve
registered events today are `alias`, `experiment_viewed`, `feature_used`, `group`,
`identify`, `identify_once`, `page_leave`, `page_view`, `payment_completed`,
`session_start`, `subscription_started`, `user_registered`. Health is `GET /health/live` and
`GET /health/ready`, not in the OpenAPI document, answering `{"status":"ok","check":"all",
"failingSince":null}` when healthy and HTTP 503 with the failing `check` and a
`failingSince` timestamp otherwise. Authentication is `Authorization: Bearer <token>`
(`X-Api-Key` is also accepted; this layer uses Bearer).

**TanStack Start facts this plan relies on.** A server function is `createServerFn({
method: "GET" | "POST" }).validator(schema).handler(async ({ data }) => …)` from
`@tanstack/react-start`; `.validator` accepts a zod schema directly (the older
`.inputValidator` name is deprecated in the pinned line — check
`node_modules/@tanstack/start-client-core/dist/esm/createServerFn.d.ts` if the compiler
disagrees). Inputs and outputs must be serializable. Cookies are read and written with
`getCookie` and `setCookie` from `@tanstack/react-start/server`, which import protection
refuses to bundle for the browser, so those imports live only in files under
`apps/web/src/server/`. Environment variables are read **inside** handlers, never at module
scope (Start's environment guide). Server functions are same-origin RPC endpoints protected
by Start's CSRF middleware automatically as long as no `apps/web/src/start.ts` exists; if a
later plan adds one it must add `createCsrfMiddleware({ filter: (ctx) => ctx.handlerType ===
"serverFn" })`. Files named `*.server.ts` inside `apps/web/src` are denied in the client
build, which is the safety net this plan uses for the module that holds tokens. The
documentation is at
`/Users/shinzui/Keikaku/hub/react/tanstack-router-project/router/docs/start/framework/react/guide/`
(`server-functions.md`, `middleware.md`, `environment-variables.md`, `import-protection.md`,
`tanstack-query.md`).

**ADR context.** This repository has no local ADRs yet; this plan writes the first one
(M5). The cross-repository decisions that bind it are kansoku's ADR-1 (CORS only on
`/v1/*`), ADR-3 (service tokens and account scoping), ADR-8 (problem details), ADR-9
(bounded complete responses), ADR-11 (group-key semantics: namespaces kept, `null` distinct
from `""`), ADR-19 (cohorts), ADR-20 (custom definitions and OR filters), and ADR-21
(organization aggregation), all under `mori://shinzui/kansoku/okf/adrs/concepts/`; and
keiro-ui's ADR-5 and ADR-9 under `mori://shinzui/keiro-ui/okf/adrs/concepts/`, which this
initiative deliberately does not inherit. The ADR workflow is in
`agents/skills/exec-plan/ADR.md`; a complete record of the shared profile's shape is
`/Users/shinzui/Keikaku/bokuno/keiro-ui/docs/adr/0008-shadcn-ui-on-the-react-aria-base-is-the-console-component-library.md`
(frontmatter `type`, `title`, `description`, `docId`, `status`, `date`, `generated: {by,
at}`; sections Context, Decision, Consequences).


## Plan of Work

### Milestone 1 — Wire schemas and the query model

Under `packages/api/src/wire/`, write one file per shape with a zod schema and an inferred
type: `metric-result.ts` (`metricPoint`, `metricResult`), `problem.ts` (`problemDetails`,
`relayPageError`), `cohort.ts` (`metricFilter` as a union of a term object and `{or:
term[]}`, `cohortCondition`, `cohortDefinition`, `cohort`, `cohortMembers`, `cohortSize`),
`definition.ts` (`aggregation`, `metricDefinition`, `ratioMetric`, `customDefinition`,
`savedMetric`), `relay.ts` (`pageInfo`, `connectionOf(nodeSchema)`), `catalog.ts`
(`contractProperty`, `versionedEventSchema`, `schemaCatalog`), and `health.ts`; `index.ts`
re-exports them. Schemas are `strict` where the OpenAPI component is closed and permissive
where it is open (`group` is `z.record(z.string(), z.string().nullable())`). Copy the
documented examples into `packages/api/src/wire/__fixtures__/` (the `MetricResult` and
problem documents above, the `power_users` cohort and `paid_revenue` definition from
`query-metrics.md`, a Relay page, and `../kansoku/docs/contracts/events.json` as
`schema-catalog.json`) and write `wire.test.ts` parsing each fixture and rejecting a
mutated copy (a `value` that is a string, a problem missing `code`).

`packages/api/src/limits.ts` exports the named bounds: `MAX_RANGE_DAYS = 366`,
`MAX_POINTS = 10_000`, `MAX_FILTER_GROUPS = 8`, `MAX_OR_TERMS = 8`, `MAX_IN_VALUES = 100`,
`MAX_FILTER_STRING_BYTES = 1024`, `MAX_FILTER_JSON_BYTES = 16_384`, `MAX_FUNNEL_STEPS = 20`,
`MAX_FUNNEL_WINDOW_SECONDS = 7_776_000`, `MAX_RETENTION_OFFSETS = 32`, `MAX_RETENTION_DAY =
365`, `MAX_PATH_STEPS = 10`, `MAX_PATH_TOP = 20`, `MAX_STATIC_MEMBERS = 50_000`,
`MAX_RELAY_PAGE = 100`, `DEFAULT_RELAY_PAGE = 20`. `packages/api/src/errors.ts` exports
`class KansokuError extends Error` with `status`, `code`, `title`, `detail`, `retryable`,
optional `parameter`, a static `fromProblem(problem)`, `fromRelayError(status, body)`,
`unparseable(status, text)`, and `toJSON()`/`fromJSON()` for the serialized form `{kind:
"kansoku", status, code, title, detail, retryable, parameter?}`.

Under `packages/api/src/query/`: `dimensions.ts` (the builtin and enrichment name lists
above as `as const` arrays, the `Dimension` branded type, `parseDimension(text)` returning
`{kind: "builtin" | "prop" | "user" | "org" | "cohort", name}` or an error, and
`formatDimension`); `filters.ts` (`FilterTerm`, `FilterGroup = {terms: FilterTerm[]}`,
`filterGroupToJson(group)` producing the single-term object or `{or: [...]}`,
`filterGroupToGrammar(group)` producing `dimension:op:value|…` with JSON-quoted operands,
falling back to the JSON `{or: [...]}` form when a shorthand operand contains `|` (kansoku
documents a literal pipe as ambiguous in shorthand), and `parseFilterGrammar(text)`
accepting both shorthand and JSON terms, as saved definitions may hold either); `model.ts`
(the `MetricQuery` discriminated union on `route` with the common part `{from, to,
timeGrain?, groupBy?, filters}` and the route options listed in Context, using
`CalendarDate` from `@internationalized/date` for dates; plus `normalizeQuery(query)` that
sorts keys and drops defaults so two equal questions serialize identically for query keys);
`wire.ts` (`toWireParams(query): URLSearchParams` — dates as `YYYY-MM-DD`, `groupBy` joined
with commas, one `filter` entry per group in JSON form, route options only when set,
`steps`/`exclude`/`events` joined with commas, `days` joined with commas); `search.ts`
(`metricQuerySearchSchema`, a zod schema for the URL search-parameter mirror that EP-4's tab
route and EP-6 use: dates as strings, `groupBy` as an array, `filters` as the JSON groups,
route options flattened, with `toSearch(query)` and `fromSearch(search)`); `bounds.ts`
(`validateBounds(query, today)` returning `{ok: true} | {ok: false, problems: {field,
message}[]}` for every limit and the closed-day rule); and `presets.ts` (`rangePresets`:
"Last 7 days", "Last 14 days", "Last 30 days", "Last 90 days", "This month", "Last month",
"Year to date", each a function of `today: CalendarDate` and `closedDay: boolean` returning
`{from, to}`, with the closed-day variants ending at `today` instead of `today + 1`).
Tests in `query.test.ts` reproduce the documented `curl` examples: revenue grouped by
`source_service,prop:plan` with the two filters from the guide must serialize to exactly
`from=2026-07-01&to=2026-08-01&groupBy=source_service%2Cprop%3Aplan&filter=…&filter=…`; the
paths example to `start=signup_completed&steps=4&top=5&exclude=page_view%2Cpage_leave`; a
367-day range fails `validateBounds`; `users` with `to` after today fails it; a grammar
round trip `parseFilterGrammar(filterGroupToGrammar(g))` equals `g` for the
`prop:plan:eq:pro|prop:plan:eq:enterprise` example.

Acceptance: `bun run test` reports the `api` project passing with the fixture and query
tests; `bun run check` is clean. Announce M1 in the MasterPlan's Progress when it is
accepted, because EP-3 and EP-5 wait on it.

### Milestone 2 — Typed client

`packages/api/src/client.ts` exports `createKansokuClient({ baseUrl, token, fetch =
globalThis.fetch })` returning an object grouped by resource: `metrics.<route>(query)` for
every route (one method per `MetricQuery` route, each calling a shared `getMetric(path,
query)`), `metrics.run(query)` dispatching on `query.route`, `cohorts.list(page)`,
`cohorts.create(definition)`, `cohorts.get(id)`, `cohorts.update(id, definition)`,
`cohorts.delete(id)`, `cohorts.members(id, {from, to, ...page})`,
`cohorts.replaceMembers(id, userIds)`, `cohorts.size(id, {from, to})`, `definitions.list`,
`definitions.create`, `definitions.get`, `definitions.update`, `definitions.delete`,
`schemas.catalog()`, `health.live()`, `health.ready()`. Every request sends `Authorization:
Bearer <token>` (except the catalog and health, which need none but tolerate it) and
`Accept: application/json, application/problem+json`; mutations send `Content-Type:
application/json`. The response handler reads the body as text, chooses the parser by status
and media type (`application/json` with or without `;charset=utf-8` for success,
`application/problem+json` for problems, the Relay error shape for a 400 on a list route),
validates with the wire schema, and throws `KansokuError` for anything else, including
network failures (`code: "network_error"`, `retryable: true`). `packages/api/src/index.ts`
exports the client, errors, limits, wire schemas, and the query model; nothing under
`src/server/` is exported from the root entry.

Tests in `client.test.ts` use a hand-written `fetch` stub recording requests: a metric
success with `content-type: application/json;charset=utf-8` parses; a 400 problem becomes a
`KansokuError` with `code: "metric_result_too_large"` and `retryable: false`; a Relay 400
becomes `code: "invalid_cursor"` with `parameter`; a 401 with a problem body becomes
`status: 401`; an HTML 502 body becomes `code: "unparseable_response"`; the recorded request
for `cohorts.list({first: 20})` is `GET <base>/cohorts?first=20` with the Bearer header.

Acceptance: `bun run test` passes the client tests; `bun run check` is clean.

### Milestone 3 — Connection registry

`packages/api/src/server/connections.ts` (exported through `@kansoku-ui/api/server`)
defines `Connection = {id, name, baseUrl, token}` and `ConnectionSummary = {id, name,
host}`, and `loadConnections(env = process.env)`: if `KANSOKU_CONNECTIONS` is set, parse it
as a JSON array with zod (`id` matching `^[a-z0-9][a-z0-9-]{0,63}$`, `name` non-empty,
`baseUrl` an `http`/`https` URL without a trailing path, `token` non-empty); else if
`KANSOKU_CONNECTIONS_FILE` is set, read that file and parse the same shape; else if
`KANSOKU_BASE_URL` and `KANSOKU_SERVICE_TOKEN` are set, return the single connection
`{id: "default", name: "Default", …}`; else throw a descriptive error naming the three
forms. Duplicate ids throw. `resolveConnection(connections, id)` returns the connection or
throws `KansokuError`-compatible `{code: "unknown_connection", status: 404}`.
`toConnectionSummary(connection)` returns `{id, name, host: new URL(baseUrl).host}`. The
module reads nothing at import time; callers invoke `loadConnections()` per request (cheap:
a JSON parse) so edge runtimes and tests work. Tests cover the three forms, a malformed
entry's error message, duplicate ids, and that `JSON.stringify(toConnectionSummary(c))`
does not contain the token.

Acceptance: `bun run test` passes `connections.test.ts`.

### Milestone 4 — Server functions, query options, and the connection cookie

`apps/web/src/server/kansoku.server.ts` (the `.server.ts` suffix makes Start refuse to
bundle it for the browser) exports `clientFor(connectionId)`: loads connections from the
environment, resolves the id, and returns `createKansokuClient`. `apps/web/src/server/
kansoku.ts` defines the server functions, each `createServerFn` with `.validator(zodSchema)`
and a handler that calls `clientFor` and returns the result union from the Decision Log:
`runMetric({connectionId, query})` (the query validated with `metricQuerySearchSchema` and
converted with `fromSearch`, because `CalendarDate` instances are not serializable),
`listCohorts({connectionId, page})`, `getCohort`, `createCohort`, `updateCohort`,
`deleteCohort`, `listCohortMembers`, `replaceCohortMembers`, `getCohortSize`,
`listDefinitions`, `getDefinition`, `createDefinition`, `updateDefinition`,
`deleteDefinition`, `getSchemaCatalog({connectionId})`, `getHealth({connectionId})`
(returns `{live, ready}` with each probe's status and `failingSince`), `listConnections()`
(summaries only), `getActiveConnectionId()` (reads the cookie `kansoku-ui.connection` and
falls back to the first configured connection), and `setActiveConnection({connectionId})`
(`POST`; validates the id exists and `setCookie("kansoku-ui.connection", id, { path: "/",
maxAge: 31_536_000, sameSite: "lax" })`). Mutating functions use `method: "POST"`.

`apps/web/src/lib/queries.ts` exports `queryOptions` factories with the key prefix
`["kansoku", connectionId]`: `metricQuery(connectionId, query)` (key `[..., "metric",
normalizeQuery(query)]`, `staleTime` 60 s), `cohortsQuery(connectionId, page)`,
`cohortQuery(connectionId, id)`, `cohortMembersQuery`, `cohortSizeQuery`,
`definitionsQuery`, `definitionQuery`, `schemaCatalogQuery(connectionId)` (`staleTime` 5
min), `healthQuery(connectionId)` (`staleTime` 0, `refetchInterval` 30 s),
`connectionsQuery()`; each `queryFn` calls the server function and, on `{ok: false}`, throws
`KansokuError.fromJSON(error)`. Mutation helpers `useCreateCohort`, `useUpdateCohort`,
`useDeleteCohort`, `useReplaceCohortMembers`, `useCreateDefinition`, `useUpdateDefinition`,
`useDeleteDefinition` invalidate `["kansoku", connectionId, "cohorts"]` or `[..., 
"definitions"]`. `invalidateConnection(queryClient, connectionId)` invalidates the whole
prefix (the footer's refresh-all button in EP-4 calls it).

`apps/web/src/lib/connection.tsx` exports `ConnectionProvider` and `useConnection()`
returning `{active: ConnectionSummary, all: ConnectionSummary[], switchTo(id)}`; `switchTo`
calls `setActiveConnection`, then `router.invalidate()` so the root loader re-reads the
cookie. Extend the root route loader in `apps/web/src/routes/__root.tsx` (created by EP-1
for the theme) to also call `listConnections` and `getActiveConnectionId` and provide them to
`ConnectionProvider` inside `RootDocument`; EP-4's footer consumes `useConnection()`. If EP-4 has landed first, replace the body of its
`apps/web/src/shell/connection-stub.ts` with re-exports (`useConnection` and
`ConnectionProvider` from `@/lib/connection`, `listConnections` and `setActiveConnection`
from `@/server/kansoku`, `healthQuery` from `@/lib/queries`) so no consumer import changes.

Add the development page `apps/web/src/routes/dev/api.tsx` at `/dev/api`: its `beforeLoad`
throws `notFound()` unless `import.meta.env.DEV` (so the route exists but is unreachable in a
production build; EP-5 follows the same convention for `/dev/charts`), and
its component shows the connection list with the active one marked, the health probes, and
the result of `metricQuery(active.id, { route: "events", from: today − 7, to: today, timeGrain:
"day", filters: [] })` as a point count and a `<pre>` of the first points, or the
`KansokuError`'s `code` and `detail` when it fails. Run it against a local kansoku or the
fake server from EP-3 (`bun run fake` on port 8090; until EP-3 lands, a twenty-line Bun
script `packages/api/scripts/stub-kansoku.ts` answering `/health/*` and `/metrics/events`
with the fixture is an acceptable stand-in, deleted when the fake exists).

Acceptance: with `KANSOKU_BASE_URL=http://127.0.0.1:8090 KANSOKU_SERVICE_TOKEN=ksk_s_fake
bun run dev`, `http://localhost:3000/dev/api` shows the connection `Default (127.0.0.1:8090)`,
health `ok`/`ok`, and a point count; switching the active connection (with two connections
configured through `KANSOKU_CONNECTIONS`) sets the cookie and re-renders; `bun run build`
succeeds and `grep -rl "KANSOKU_CONNECTIONS\|loadConnections" apps/web/.output/public` finds
nothing; `bun run test` passes `queries.test.ts` (the unwrap-and-throw behaviour with a
stubbed server function).

### Milestone 5 — Credential boundary check, the first ADR, and the improvement request

Open `http://localhost:3000/dev/api` in a browser with the developer tools' network panel
recording, against the fake from EP-3 started with request logging. Observe that every
request goes to `localhost:3000` (`/_serverFn/…` or the page itself), that no request header
or body contains `ksk_s_`, and that the fake's log shows `GET /metrics/events … Authorization:
Bearer ksk_s_fake`. Repeat against a local kansoku when one is available: in `../kansoku`,
`nix develop`, `just up` (terminal 1), `just migrate` and the ClickHouse initialization
runbook, `just issue-key service dev "kansoku-ui"` (prints the token once), `just run`
(terminal 2, `http://localhost:8080`), then here `KANSOKU_BASE_URL=http://localhost:8080
KANSOKU_SERVICE_TOKEN=<token> bun run dev`; with no events ingested the page shows a count
of 0 and health `ok`. Record both observations in Outcomes & Retrospective and tick the
MasterPlan's "Credential boundary check" gate.

Write the ADR. Allocate the handle (`okf id next docs/adr --profile docs/adr/profile.dhall
ADR` prints `ADR-1`), create
`docs/adr/0001-the-start-server-is-the-only-kansoku-caller.md` with frontmatter `type:
Architecture Decision Record`, `title`, a one-sentence `description`, `docId: ADR-1`,
`status: Accepted`, `date: <today>`, `generated: { by: claude-code/<your model id>, at: <UTC
timestamp> }`, and sections Context (kansoku ADR-1's CORS scope, ADR-3's credential model,
keiro-ui ADR-5 and ADR-9 as the diverged-from precedent), Decision (the Start server is the
only caller; connections are server configuration in the three forms; summaries never carry
tokens; every server function takes `connectionId`; the result-union error contract; query
keys start with the connection id), and Consequences (a Node server deployable; the fake
server is the test backend; adding a kansoku operation means adding a wire schema, a client
method, a server function, and a query option, in that order). Append `okf log add docs/adr
--kind Addition -m "Add ADR-1: the Start server is the only kansoku caller"` and validate
strictly.

File the improvement request against `kansoku-ts-client`: that repository has no
improvement-requests bundle, so open a GitHub issue with `gh issue create --repo
shinzui/kansoku-ts-client` titled "Accept application/problem+json and parameterized JSON
media in generated clients", describing that kansoku's OpenAPI document declares error
responses as `application/problem+json` and success as `application/json;charset=utf-8`,
that the README's supported subset rejects "other media", and that this UI therefore
hand-writes its client in `mori://shinzui/kansoku-ui` `packages/api`; link the ADR. Record the
issue URL in this plan's Decision Log entry about the hand-written client.

Acceptance: the network observation is recorded; `okf validate docs/adr --strict --profile
docs/adr/profile.dhall --profile-enforce --log-enforce` passes with ADR-1 present; the issue
URL is in this file.


## Concrete Steps

All commands run from `/Users/shinzui/Keikaku/bokuno/kansoku-project/kansoku-ui` inside
`nix develop`.

```bash
cd packages/api && bun add zod@4.6.7 @internationalized/date@3.12.4 && cd ../..
bun run --filter @kansoku-ui/api test
bun run check
```

Expected after M1 and M2: vitest prints the `api` project with `wire.test.ts`,
`query.test.ts`, and `client.test.ts` passing; `bun run check` is clean.

```bash
KANSOKU_BASE_URL=http://127.0.0.1:8090 KANSOKU_SERVICE_TOKEN=ksk_s_fake bun run dev
```

Then open `http://localhost:3000/dev/api`. Expected: a card "Connections" listing `Default
— 127.0.0.1:8090 (active)`, a card "Health" with `live: ok`, `ready: ok`, and a card
"Events, last 7 days" with `N points` and the first rows. Against a kansoku that is down,
the Health card shows `live: unreachable` and the events card shows `network_error`.

```bash
bun run build
grep -rl "KANSOKU_CONNECTIONS" apps/web/.output/public && echo "LEAK" || echo "client bundle clean"
```

Expected: `client bundle clean`.

```bash
okf id next docs/adr --profile docs/adr/profile.dhall ADR
# write docs/adr/0001-the-start-server-is-the-only-kansoku-caller.md
okf log add docs/adr --kind Addition -m "Add ADR-1: the Start server is the only kansoku caller"
okf validate docs/adr --strict --profile docs/adr/profile.dhall --profile-enforce --log-enforce
gh issue create --repo shinzui/kansoku-ts-client \
  --title "Accept application/problem+json and parameterized JSON media in generated clients" \
  --body-file /tmp/kansoku-ts-client-issue.md
```

Expected: `ADR-1`; the validation reports no errors; `gh` prints the issue URL.

Commit at milestone boundaries with trailers:

```text
feat(api): add kansoku wire schemas and the metric query model

MasterPlan: docs/masterplans/1-build-the-kansoku-analytics-ui.md
ExecPlan: docs/plans/2-build-the-server-side-kansoku-connection-and-typed-api-layer.md
Intention: intention_01m6kfkc2ze57b93nqz2cw1zv1
```


## Validation and Acceptance

The plan is accepted when: `bun run test` passes the `api` and `web` projects including the
wire, query, client, connections, and queries tests; `bun run check` is clean; the `/dev/api`
page renders connections, health, and a seven-day events count against the fake server (or
a local kansoku) with every browser request going to the application's own origin and no
token visible in the browser; the production client bundle contains no connection-loading
code; `docs/adr/0001-…` exists and the bundle validates strictly; and the improvement
request URL is recorded. The required early integration check is the `/dev/api` page
against the fake, because it exercises the full path browser → server function → client →
kansoku and is the first time two independently built pieces (this layer and EP-3's fake)
meet. Running the same page against a real kansoku is required once before the MasterPlan's
Phase 3 release gate and may be done here when a local instance is at hand.


## Idempotence and Recovery

Every step is additive. Schemas and tests can be rerun freely; `bun add` is idempotent.
`okf id next` only prints; if an ADR file was created but validation fails, fix the
frontmatter rather than renumbering (the handle is allocated once). If `setCookie` is not
exported from `@tanstack/react-start/server` under the pinned version, use
`setResponseHeader("Set-Cookie", …)` from the same module and note it in Surprises &
Discoveries. If import protection reports a `.server.ts` import reaching the client build,
the offending import sits outside a server function handler; move it. If `gh issue create`
fails for lack of permissions, record the prepared body under
this plan's Outcomes & Retrospective and ask the owner to file it.


## Interfaces and Dependencies

Prerequisite: EP-1 (`docs/plans/1-scaffold-the-workspace-design-system-and-application-
skeleton.md`) Complete — the workspace, `packages/api` manifest with the `./server` entry,
`apps/web` with `src/router.tsx` and the root loader. M5 additionally needs EP-3's fake
server (`docs/plans/3-provide-a-fake-kansoku-server-and-recorded-fixtures-for-development-and-tests.md`)
or a local kansoku; until one exists M5 stays open and the plan is handed off at M4.

This plan fixes, for every later plan: `@kansoku-ui/api` (`MetricQuery`, `Dimension`,
`FilterGroup`, `FilterTerm`, `toWireParams`, `metricQuerySearchSchema`, `toSearch`,
`fromSearch`, `validateBounds`, `rangePresets`, `normalizeQuery`, `KansokuError`, the wire
schemas and types, the limits); `@kansoku-ui/api/server` (`loadConnections`,
`resolveConnection`, `toConnectionSummary`, `Connection`, `ConnectionSummary`);
`apps/web/src/server/kansoku.ts` (the server functions and their result union);
`apps/web/src/lib/queries.ts` (the `queryOptions` factories, mutation hooks,
`invalidateConnection`); `apps/web/src/lib/connection.tsx` (`ConnectionProvider`,
`useConnection`); the cookie `kansoku-ui.connection`; the `/dev/*` development-route
convention; and `docs/adr/0001-…` (ADR-1). Libraries whose choice matters: `zod` 4 for
every boundary, `@internationalized/date` for calendar dates, `@tanstack/react-query` with
`@tanstack/react-router-ssr-query` for caching, and `@tanstack/react-start`'s
`createServerFn`, `getCookie`, and `setCookie`.
