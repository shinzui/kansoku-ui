---
type: Architecture Decision Record
title: The Start server is the only kansoku caller
description: Browsers never call kansoku; the TanStack Start server holds every service token as configuration and reaches kansoku on the browser's behalf through typed server functions, so the deployable is a Node server rather than a static bundle.
docId: ADR-1
status: Accepted
date: 2026-11-04
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-11-04T16:30:00Z
---

# The Start server is the only kansoku caller

## Context

Kansoku serves account-scoped analytics over HTTP, and two of its decisions shape every client.
`mori://shinzui/kansoku/okf/adrs/concepts/ADR-1` scopes CORS to `/v1/*`, so a page served from
another origin cannot read the metrics routes at all. `mori://shinzui/kansoku/okf/adrs/concepts/ADR-3`
makes a service token (`ksk_s_…`) the sole source of tenancy, so whoever holds one can read the whole
account. A browser must therefore never hold a token, and could not use one anyway.

The sibling console took the opposite shape for a different backend:
`mori://shinzui/keiro-ui/okf/adrs/concepts/ADR-5` (no backend-for-frontend) and
`mori://shinzui/keiro-ui/okf/adrs/concepts/ADR-9` (a static bundle in front of its surfaces). Those
decisions do not transfer, because kansoku's CORS posture and credential model require a server. A
static bundle behind a reverse proxy that injects the token would also work, but it would move the
credential boundary out of this repository and out of the type system.

## Decision

The TanStack Start server is the only caller of the kansoku API.

- A **connection** is a named kansoku account, `{id, name, baseUrl, token}`, held in server
  configuration in one of three forms: `KANSOKU_CONNECTIONS` (a JSON array),
  `KANSOKU_CONNECTIONS_FILE` (a path to a JSON file of the same shape), or `KANSOKU_BASE_URL` with
  `KANSOKU_SERVICE_TOKEN` (a single connection with the id `default`). They are read per request inside
  server handlers, never at module scope.
- The browser sees only `ConnectionSummary {id, name, host}`. A token is never serialized, logged, or
  placed in a URL. The module that meets a token, `apps/web/src/server/kansoku.server.ts`, carries the
  `.server.ts` suffix so the client build refuses to bundle it.
- Every server function takes a `connectionId` and resolves the token itself. It returns the result
  union `{ok: true, data} | {ok: false, error}`, where `error` is a serialized `KansokuError`, because
  Start serializes a thrown `Error` as its message only and would lose `code`, `status`, and `retryable`.
- Every TanStack Query key starts with `["kansoku", connectionId]`, so caches never mix accounts.
- `@kansoku-ui/api` hand-writes a thin typed client over zod wire schemas. Its query model,
  `MetricQuery`, is a domain type; `toWireParams` is the only place it becomes URL parameters.

## Consequences

The deployable is a Node server (`apps/web/.output/server/index.mjs`), not a static bundle, and running
the UI always requires configuration on that server. With none, the root route renders guidance rather
than failing.

Automated tests need a backend that speaks the contract, which is what the fake kansoku in
`packages/testing` is for. `apps/web/e2e/fake/smoke.spec.ts` keeps the boundary executable: it asserts
that the browser only talks to its own origin, that nothing it sends or receives contains `ksk_s_`, and
that the fake saw the server's Bearer header.

Adding a kansoku operation means adding, in order, a wire schema, a client method, a server function,
and a query option.

Metric queries are read-only but use POST server functions, because up to 16 KiB of filter JSON encoded
into a URL would not fit a server's request-line limit.
