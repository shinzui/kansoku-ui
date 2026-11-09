---
id: 5
slug: support-a-live-view-of-current-events-and-page-views
title: "Support a live view of current events and page views"
kind: master-plan
created_at: 2026-11-09T13:26:53Z
intention: "intention_01m707rxfzep9s4n3jfjc1xa2v"
provenance:
  created_by:
    model: "gpt-6-astra"
    harness: "codex-cli"
    at: 2026-11-09T13:26:53Z
  revisions:
    - model: "gpt-6-astra"
      harness: "codex-cli"
      at: 2026-11-09T13:40:14Z
      mode: "update"
      note: "Replace polling with WebSockets and link Kansoku IR-15; define relay and recovery ownership."
---

# Support a live view of current events and page views


This MasterPlan is a living coordination document. Keep its registry and integration gates current; child plans own milestone evidence.

## Vision & Scope


Provide a dedicated `/live` screen for the selected connection that automatically shows recent individual events and a page-view-only mode. The planning assumption is a recent activity feed, not just refreshing aggregate charts. Start with a rolling 30-minute window, newest first, at most 100 displayed rows, initialized by a snapshot and updated over WebSockets while visible and unpaused. Show event time, event name, and available host/path, with explicit loading, empty, paused, stale, error and unsupported-server states. Label the list as the latest available activity, not an exhaustive audit log or a count of active visitors. Data is visible at the backend's documented publication boundary; WebSocket delivery is not an ingestion-latency guarantee.

Include pause/resume, manual retry, connection isolation, bounded request load and accessible controls. Exclude replay, raw sensitive payload inspection, historical export, visitor tracking, aggregate dashboards, and unlimited offline catch-up. A missing backend capability is an explicit external prerequisite, never simulated in production.

## Decomposition Strategy


Use two independently verifiable streams: a real recent-activity API consumer with deterministic tests, then the interactive live screen. Separating these preserves a concrete contract handoff while giving the relay/protocol boundary one owner and the browser lifecycle another. A separate testing plan would defer essential proof; each child owns its own tests.

[ADR-1](../adr/0001-the-start-server-is-the-only-kansoku-caller.md) requires server-only credentials and connection-scoped caches. [ADR-5](../adr/0005-a-fake-kansoku-is-the-default-backend-and-a-real-one-gates-releases.md) requires a deterministic fake and a real-service release gate. [ADR-7](../adr/0007-what-the-ui-deliberately-does-not-do.md) assigns endpoint changes to Kansoku rather than this UI. [ADR-12](../adr/0012-only-health-reports-may-include-todays-unfinished-utc-day.md) limits partial-day Reports and does not supply a live feed. This initiative introduces a separate route, leaving Reports semantics intact.

The upstream account boundary is documented by `mori://shinzui/kansoku/okf/adrs/concepts/ADR-3`: service-token identity selects the account, never a browser-supplied account. It was discovered via Mori and read locally. [ADR-13](../adr/0013-live-activity-uses-server-relayed-websockets.md) requires WebSockets through a same-origin UI server relay, server-only credentials, bounded state and explicit recovery. It supersedes the initial polling proposal and extends ADR-1 for this transport only. Upstream protocol details remain a proposal until IR-15 is delivered.

## Exec-Plan Registry


| # | Title | Path | Hard Deps | Soft Deps | Status |
|---|---|---|---|---|---|
| 27 | Integrate the recent activity API through the server boundary | [ExecPlan 27](../plans/27-integrate-the-recent-activity-api-through-the-server-boundary.md) | External WebSocket IR-15, detailed below | None | Not Started |
| 28 | Build the live events and page views screen | [ExecPlan 28](../plans/28-build-the-live-events-and-page-views-screen.md) | EP-27 complete | None | Not Started |

## Dependency Graph


The sequence is upstream WebSocket delivery → EP-27 → EP-28. EP-27 M1 requires the endpoint and its real producer/consumer proof; EP-27 M2 proves the UI relay in development and the packaged production runtime. EP-28 requires the whole of EP-27. No milestone interleaving is required.

External gate: `mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-15` requests an authenticated account-scoped WebSocket subscription with an initial bounded snapshot, pushed updates, stable identity, canonical page-view selection, heartbeat, explicit reset/reconnect semantics and bounded slow-consumer behavior. The request is filed in Kansoku; delivery remains outstanding. A filed request or fake-only stream does not satisfy the gate.

## Integration Points


EP-27 owns `packages/api/src/wire/activity.ts` frame schemas and a server-only upstream adapter, `apps/web/src/server/activity-stream.server.ts`, plus the same-origin upgrade endpoint proposed as `/api/live`. It owns runtime upgrade integration in `apps/web/vite.config.ts` and, where required, `apps/web/server/entry.mjs`. Verify supported runtime APIs using Mori before choosing the precise route module. Ordinary Start server functions are not a WebSocket transport. The browser sends only a configured connection ID and a bounded subscription selection, never credentials or an arbitrary upstream URL.

EP-27 defines a validated browser protocol for initial snapshot, update, heartbeat, reset and error frames, with version and subscription generation. It normalizes the accepted upstream protocol into this boundary and owns both-leg limits and cleanup. EP-28 consumes it via `apps/web/src/features/live/use-live-activity.ts`, owning reconnect, pause/resume, rendering and navigation; it does not use `recentActivityQuery` or a telemetry polling timer.

EP-27 owns deterministic fake WebSocket scenarios and first real event/page-view delivery through the relay. EP-28 adds browser scenarios using those controls and owns final real-browser evidence, both themes, and `apps/web/playwright.config.ts`. Gateway upgrade authorization, allowed Origin validation, frame limits, idle liveness and slow-consumer cleanup must be tested on the production-built Node server, not only Vite. [ADR-13](../adr/0013-live-activity-uses-server-relayed-websockets.md) requires WebSockets through a same-origin UI server relay, server-only credentials, bounded state and explicit recovery. It supersedes the initial polling proposal and extends ADR-1 for this transport only.

## Progress


Planning updated for WebSockets; neither child has begun implementation. Upstream `mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-15` is filed and awaiting delivery. EP-28 awaits completion of EP-27. Final acceptance requires pushed real events through the production-built UI relay and visual inspection.

## Surprises & Discoveries


The inspected Kansoku API exposes ingest, metrics, metric definitions, cohorts and the schema catalog, with no individual recent-event read route. Evidence: `mori://shinzui/kansoku/packages/kansoku-api`, module `Kansoku.Api`; the UI's `packages/api/src/client.ts` mirrors those aggregate/resource operations. Polling `/metrics/events` cannot yield individual feed rows. Health Today is also a date-bounded aggregate view without telemetry polling.

## Decision Log


On 2026-11-09, the user explicitly selected WebSockets, superseding the initial five-second HTTP polling proposal. Use an initial bounded snapshot followed by pushed updates, with a same-origin credential-preserving server relay. ADR-13 records this decision.

Keep API/relay integration separate from the complete screen, with a hard upstream delivery gate. Snapshot, update, recovery and limits form one cohesive upstream IR rather than separate requests with conflicting protocol ownership.

Revision note (2026-11-09): filed Kansoku IR-15, replaced polling/query integration with WebSocket protocol/relay ownership, and added production upgrade, liveness and reconnect acceptance.

## Outcomes & Retrospective
