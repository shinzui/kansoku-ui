---
id: 27
slug: integrate-the-recent-activity-api-through-the-server-boundary
title: "Integrate the recent activity API through the server boundary"
kind: exec-plan
created_at: 2026-11-09T13:27:02Z
intention: "intention_01m707rxfzep9s4n3jfjc1xa2v"
master_plan: "docs/masterplans/5-support-a-live-view-of-current-events-and-page-views.md"
provenance:
  created_by:
    model: "gpt-6-astra"
    harness: "codex-cli"
    at: 2026-11-09T13:27:02Z
  revisions:
    - model: "gpt-6-astra"
      harness: "codex-cli"
      at: 2026-11-09T13:40:14Z
      mode: "update"
      note: "Replace polling with WebSockets and link Kansoku IR-15; define relay and recovery ownership."
---

# Integrate the recent activity API through the server boundary


This ExecPlan is a living document. Maintain progress and evidence; record implementation friction using `agents/skills/exec-plan/FRICTION.md` and promote durable decisions through `agents/skills/exec-plan/ADR.md`.

## Purpose / Big Picture


Make current individual events and page views available over a same-origin browser WebSocket relayed through the UI server. Completion means an initial snapshot and later real events traverse both socket legs without exposing service credentials. This is the hard prerequisite for the Live screen.

## Progress


- [ ] M1: Upstream IR-15 is delivered and a real snapshot plus subsequent event/page-view frames are demonstrated.
- [ ] M2: Validated UI relay, deterministic socket fake and production upgrade/cleanup checks pass.

The upstream request has been filed; the endpoint remains an external prerequisite. Neither milestone is complete.

## Surprises & Discoveries


## Decision Log


On 2026-11-09, the user selected WebSockets. Replace the proposed HTTP client method, POST server function and query factory with a validated socket adapter and same-origin relay. [ADR-13](../adr/0013-live-activity-uses-server-relayed-websockets.md) requires WebSockets through a same-origin UI server relay, server-only credentials, bounded state and explicit recovery. It supersedes the initial polling proposal and extends ADR-1 for this transport only.

Revision note (2026-11-09): linked filed upstream IR-15 and made production runtime upgrade and recovery proof part of this child's acceptance.

## Outcomes & Retrospective


## Context and Orientation


`packages/api/src/client.ts` implements ordinary authenticated HTTP operations and is not a socket client. `apps/web/src/server/kansoku.server.ts` resolves server-side connection credentials; `apps/web/src/server/kansoku.ts` contains typed request/response server functions. `apps/web/vite.config.ts` selects Nitro's node-server preset and a custom production entry in `apps/web/server/entry.mjs`. These are the runtime integration surfaces to inspect before adding upgrade support. `packages/testing/src/fake/server.ts` owns the deterministic fake. Live needs a new streaming boundary; keep ordinary metric queries unchanged.

[ADR-1](../adr/0001-the-start-server-is-the-only-kansoku-caller.md) keeps tokens on the server; [ADR-5](../adr/0005-a-fake-kansoku-is-the-default-backend-and-a-real-one-gates-releases.md) requires fake and real-service evidence; [ADR-7](../adr/0007-what-the-ui-deliberately-does-not-do.md) assigns endpoint changes upstream. [ADR-13](../adr/0013-live-activity-uses-server-relayed-websockets.md) requires WebSockets through a same-origin UI server relay, server-only credentials, bounded state and explicit recovery. It supersedes the initial polling proposal and extends ADR-1 for this transport only.

Upstream `mori://shinzui/kansoku/okf/adrs/concepts/ADR-3` makes token identity authoritative for tenancy. `mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-15` requests the missing subscription. A snapshot is a bounded starting list; an update changes it without another HTTP read. Reset means continuity is no longer guaranteed and the client must replace its view with a new snapshot.

## Plan of Work


### M1: Accept the upstream WebSocket contract

Read `mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-15` and track its delivery rather than creating another request. Create `docs/integration/recent-activity-contract.md` recording the accepted endpoint, protocol version, authentication, schemas, close/error codes, heartbeat deadlines, size/queue limits, publication boundary and backend version. Its request covers a latest-100 rolling-30-minute snapshot, pushed events/page views, race-free snapshot/live handoff, stable IDs, late arrivals, truncation and scoped bounded resume or explicit reset. Require these semantics before building a production adapter; unresolved wire choices remain upstream ownership.

Use the owning repository's disposable acceptance fixture to receive an initial snapshot, ingest one ordinary event and one page view, and receive subsequent frames without HTTP polling. Prove two-account isolation, disconnect/reconnect and an explicit reset when continuity cannot be honored. Record sanitized evidence and exact reproducible commands. A filed IR or mock does not complete M1.

### M2: Implement and prove the server relay

Add `packages/api/src/wire/activity.ts` for validated protocol types and `apps/web/src/server/activity-stream.server.ts` for a credential-bearing upstream adapter and relay. Inspect the installed runtime and WebSocket library sources through Mori before selecting the upgrade handler module. Prove a minimal browser → UI Node server → real Kansoku connection in the production build before expanding variants; Vite-only success is insufficient. Configure supported upgrade routing in `apps/web/vite.config.ts` and the custom server entry as needed. Record the exact chosen files and configuration in this plan. If a new package is needed, verify its authoritative release and upstream tags before pinning.

Expose a same-origin `/api/live` upgrade endpoint accepting only a configured connection ID and validated selection. Resolve tokens exclusively on the server and send authentication on the upstream upgrade, never in browser URLs, frames or logs. Preserve the gateway's upgrade authentication; validate Origin against explicit trusted UI origins, using trusted proxy configuration rather than arbitrary forwarded headers. Reject absent/untrusted browser origins, unknown connections, unsupported versions and oversized input. Do not accept browser-selected base URLs or account IDs. Validate each upstream frame and normalize it into the browser protocol below, with safe errors and no arbitrary properties.

Bound handshake time, frame bytes, pending bytes and sockets; forward liveness and reset information. Close the other leg when either side closes, fails or exceeds its buffer limit. Server shutdown must close sockets and release upstream subscriptions. A slow browser must trigger an explicit resync or closure, not silently dropped frames or ingestion backpressure. Terminal auth failures stop access; upstream revocation behavior remains observable. Do not add independent reconnect loops in both relay and browser: the browser owns reconnection, and each relay session owns one upstream connection.

Extend `packages/testing/src/fake/server.ts` with a deterministic WebSocket endpoint and test-only reset/advance/disconnect controls. Cover initial empty/data snapshots, tied timestamps, late/duplicate frames, overflow, malformed frames, heartbeat loss, backend outage and terminal errors. Existing aggregate fixture behavior remains unchanged. Exercise actual upgrade and frame transport through the production UI server, including authorization/origin rejection and teardown.

## Concrete Steps


Run from the repository root. Discover upstream and runtime dependencies with Mori before implementing their APIs:

```bash
mori registry show shinzui/kansoku --full
mori registry docs shinzui/kansoku
mori path mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-15
mori registry search nitro
mori registry search srvx
```

After M1 delivers the operation, add focused tests at the paths below and run:

```bash
bun install --frozen-lockfile
bun run test -- packages/api/src/wire/activity.test.ts apps/web/src/server/activity-stream.test.ts packages/testing/src/fake/server.test.ts
bun run typecheck
bun run lint
bun run build
node --test apps/web/server/activity-stream.test.mjs
```

The new Node integration test must launch the production build and deterministic socket backend, perform actual upgrades, and close both processes after success/failure. Also record and run the real upstream fixture commands in the integration document once its protocol exists. Expected result: snapshot then live frames over one connection, validated origins/credentials, bounded queues and zero leaked subscriptions after closure.

## Validation and Acceptance


Demonstrate a real initial snapshot and later ordinary event/page-view frames through both WebSocket legs without polling. Page-view selection applies before row limits. Two-account tests prove isolation; invalid origins, unknown connections, bad credentials and write keys fail safely. Malformed/oversized frames cannot reach rendering. Equal timestamps preserve distinct IDs and duplicate frames do not manufacture rows. Reconnect either resumes within the accepted bound or explicitly resets; inject events across snapshot/live handoff to detect a silent gap.

Production-built tests must cover gateway-compatible upgrade routing, idle heartbeat, both-leg teardown, shutdown, auth revocation, slow consumers, error sanitization and bounded queued bytes. A second consumer remains healthy while a slow one is disconnected. Distinguish unsupported endpoint, terminal auth failure, transient outage and successful empty snapshot. The next child cannot start until the real transport and packaged relay are proven.

## Idempotence and Recovery


Socket subscriptions are read-only. Reset fake scenarios per test and close all sockets/timers on exit. Use a disposable upstream ingestion fixture; never write synthetic production data. Missing upstream delivery keeps M1 open. Unsupported runtime upgrade support requires a documented implementation adjustment, not a polling fallback or browser-held service token. No database migrations are planned in this checkout.

## Interfaces and Dependencies


Define `ActivitySubscription { kind: "events" | "page-views"; windowMinutes: 30; limit: 100 }` and `ActivityRow { id: string; occurredAt: string; eventName: string; isPageView: boolean; host: string | null; path: string | null }`. The versioned browser protocol has snapshot, update, heartbeat, reset and error frames with a subscription generation and server time. Snapshot carries window bounds, rows and truncation; update carries a bounded replacement view or explicit additions/removals with sequence semantics. Choose the exact representation from the accepted upstream contract, record it here, and prove the reducer against it before handoff. Explicit reset replaces prior state and reports discontinuity. The UI's internal generation also rejects frames from an older socket.

EP-27 owns frame schemas, adapter, relay, runtime upgrade configuration and deterministic fake. `docs/plans/28-build-the-live-events-and-page-views-screen.md` owns the browser connection lifecycle and consumes these exports. No `getRecentActivity` server function, `recentActivityQuery` factory or periodic HTTP reads are part of this design. The only hard external prerequisite is the delivered Kansoku IR-15 protocol and real acceptance fixture.
