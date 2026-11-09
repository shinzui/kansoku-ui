---
id: 28
slug: build-the-live-events-and-page-views-screen
title: "Build the live events and page views screen"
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

# Build the live events and page views screen


This ExecPlan is a living document. Maintain progress and evidence, log implementation friction through `agents/skills/exec-plan/FRICTION.md`, and distill durable decisions through `agents/skills/exec-plan/ADR.md`.

## Purpose / Big Picture


A user opens `/live` for the selected connection and watches recent individual events arrive automatically, switches to page views, and pauses to read stable rows. The screen clearly distinguishes an empty feed from a failed or stale read. Acceptance includes real events displayed through the production-built UI.

## Progress


- [ ] M1: `/live` displays an accepted activity snapshot and supports event/page-view navigation.
- [ ] M2: WebSocket connection, pause, recovery and connection changes behave correctly under deterministic tests.
- [ ] M3: Real-service browser and visual acceptance demonstrate arriving events and page views.

Do not begin implementation until `docs/plans/27-integrate-the-recent-activity-api-through-the-server-boundary.md` is Complete, including its real API proof.

## Surprises & Discoveries


## Decision Log


On 2026-11-09, the user selected WebSockets. Keep Live outside Reports; consume pushed frames through the server relay and close subscriptions when inactive. [ADR-13](../adr/0013-live-activity-uses-server-relayed-websockets.md) requires WebSockets through a same-origin UI server relay, server-only credentials, bounded state and explicit recovery. It supersedes the initial polling proposal and extends ADR-1 for this transport only.

Revision note (2026-11-09): replaced polling with browser WebSocket lifecycle, heartbeat-based freshness, reconnect/reset handling and bounded frame reduction.

## Outcomes & Retrospective


## Context and Orientation


The application is TanStack Start with file routes in `apps/web/src/routes/_shell`, navigation in `apps/web/src/shell/navigation.ts`, connection state in `apps/web/src/lib/connection.tsx`, and shared query factories in `apps/web/src/lib/queries.ts`. `apps/web/src/server/kansoku.ts` exposes server-only backend calls. The Events route is a schema catalog, not an event feed. Preserve it and introduce a separate Live rail entry. Use components from `packages/ui`; do not hand-edit generated route output.

[ADR-1](../adr/0001-the-start-server-is-the-only-kansoku-caller.md) requires server-only credentials and connection-scoped caches. [ADR-5](../adr/0005-a-fake-kansoku-is-the-default-backend-and-a-real-one-gates-releases.md) requires a deterministic fake and a real-service release gate. [ADR-7](../adr/0007-what-the-ui-deliberately-does-not-do.md) assigns endpoint changes to Kansoku rather than this UI. [ADR-12](../adr/0012-only-health-reports-may-include-todays-unfinished-utc-day.md) limits partial-day Reports and does not supply a live feed. This initiative introduces a separate route, leaving Reports semantics intact.

The completed prerequisite supplies a same-origin `/api/live` WebSocket relay, validated snapshot/update/heartbeat/reset/error frames and deterministic socket scenarios. A bounded snapshot contains server time, window bounds, truncation and rows with stable ID, occurrence time, event name, page-view classification and nullable host/path. Events mode includes page views; page-view mode filters on the backend before limiting. Read `docs/integration/recent-activity-contract.md` for the accepted version, frame schema, timing and reset rules. The browser never receives Kansoku credentials. [ADR-13](../adr/0013-live-activity-uses-server-relayed-websockets.md) requires WebSockets through a same-origin UI server relay, server-only credentials, bounded state and explicit recovery. It supersedes the initial polling proposal and extends ADR-1 for this transport only.

## Plan of Work


### M1: Deliver the visible activity surface


Create `apps/web/src/routes/_shell/live.tsx` and `apps/web/src/features/live/live-page.tsx`. Add Live to `SectionId` and `sections` in `apps/web/src/shell/navigation.ts`. Validate a URL search field `kind` with values `events` and `page-views`, defaulting to events; reloads and back/forward preserve it. Keep pause transient to the current screen, not a saved URL setting. Present the connection, rolling 30-minute window, event/page-view mode, newest-first rows, last successful update and truncation notice. Display up to 100 rows using stable identity and truthful absent-value labels. Show absolute timestamps with a clear timezone and optionally relative age. Render host/path as text; do not navigate arbitrary event-supplied URLs or render supplied markup. Do not expose raw payloads or invent page titles, HTTP status or active-user totals.

Use explicit loading and empty states. A truncated snapshot says it shows the latest 100 matching rows and does not represent the complete event history. Provide accessible mode controls, Pause/Resume and Retry. Preserve focus while rows update and avoid announcing each incoming row to screen readers. Verify a real accepted snapshot in the rendered page before expanding failure cases.

### M2: Implement the WebSocket lifecycle


Add `apps/web/src/features/live/use-live-activity.ts`, a pure bounded frame reducer and focused tests. Open one same-origin WebSocket per active connection/mode using EP-27's accepted protocol. Apply an initial snapshot before updates, deduplicate rows by stable ID, preserve deterministic ordering and at most 100 rows, and remove rows as the 30-minute window advances even when the feed is quiet. Follow server window/sequence semantics rather than inventing ordering from client arrival times. A reset discards prior continuity and visibly explains the fresh view. Truncation/overflow cannot look like a complete event history.

Pause freezes the display and closes the socket. Hidden, offline or unmounted views close it and cancel reconnect timers. Resume or becoming visible/online opens a new subscription with a fresh snapshot; do not promise catch-up across an intentional pause. Connection/mode changes clear the display immediately, invalidate the old generation, close the old socket and open a new one if unpaused. If paused, stay paused until resumed. Ignore every callback from obsolete sockets, including delayed close/error events.

For unexpected disconnects retain last good rows as stale and retry with jittered exponential delay starting at one second and capped at 30 seconds. Reset backoff only after a healthy initialized session, not merely an open event. Use at most one retry timer and no relay-level retry loop. Honor accepted retry guidance; terminal auth/unsupported-version failures stop retries and offer guidance. Reconnect may use the protocol's bounded resume position only when its scope matches; otherwise request a fresh snapshot and show the continuity notice. Never silently switch to HTTP polling.

Use the accepted application heartbeat and deadline to show connecting, live, reconnecting, paused, offline, stale and terminal-error states. Last event time is separate from last successful heartbeat: a quiet stream can be healthy. Browser-visible liveness must not depend on access to transport ping/pong APIs. Render untrusted event text inertly and bound state even under rapid messages; if reduction cannot keep up, close/reset explicitly instead of silently dropping updates.

### M3: Exercise production behavior and distill the decision


Add `apps/web/e2e/live/live.spec.ts` and a `live` project in `apps/web/playwright.config.ts`. Use the prerequisite's resettable, fixed-clock activity scenarios to drive actual WebSocket upgrades and frames through the UI relay. Add `apps/web/e2e/real/live.spec.ts` to the existing real-service configuration, documenting setup in `docs/integration/recent-activity-contract.md`. Run against a disposable service and production UI build. Emit one ordinary event and one canonical page view using the upstream documented fixture procedure; after each reaches the documented backend publication boundary it must arrive in a pushed frame and render without another HTTP read. Inspect screenshots in light/dark themes and a narrow viewport. Record measured ingestion visibility separately from socket delivery/render latency. Update/create an ADR for the accepted Live lifecycle and boundary, following the local profile and log contract; do not broaden Reports partial-day rules.

## Concrete Steps


Run from the repository root after the prerequisite is complete:

```bash
bun install --frozen-lockfile
bun run test -- apps/web/src/features/live
bun run typecheck
bun run lint
bun run test:e2e -- --project=live
bun run build
```

For manual testing, start `bun run fake` in one terminal and `bun run dev` in another with the existing fake connection configuration; visit `http://localhost:3000/live`. Use documented fake controls for advancing snapshots. For release acceptance start the production build with a disposable real-service connection and run:

```bash
cd apps/web
PLAYWRIGHT_BASE_URL=http://localhost:3100 bun run test:e2e:real -- live.spec.ts
```

The real Playwright config starts no services. Record the exact production startup and fixture setup commands in the integration document using the accepted backend contract. Keep service tokens in environment/configuration, out of committed evidence.

## Validation and Acceptance


A deterministic socket sequence first shows a snapshot, then a pushed page view without an HTTP refresh. Page-view mode excludes other events even when they fill the unfiltered limit. Equal timestamps preserve distinct IDs; repeated frames never duplicate rows. Late events, removals and window expiry produce the correct newest 100 rows. Reset and truncation are visible. Missing or out-of-order sequence data follows the accepted resync protocol rather than inventing continuity.

Pausing closes the socket and freezes the view even when an old frame arrives. Resume starts a new snapshot; hidden/offline/unmounted views hold no active subscriptions or retry timers. Fake-clock tests cover heartbeat expiry separately from event age, reconnect backoff, terminal failures, buffer bounds and cleanup. Switch accounts with old frames and callbacks pending: none may mutate the new view. Test mode changes, malformed frames, unsupported servers, empty recovery, keyboard navigation and browser history.

Browser WebSockets connect only to the UI origin and no handshake URL, frame or browser bundle contains `ksk_s_`. Test actual production upgrades through the UI server, plus Origin rejection and gateway deployment requirements from the prerequisite. A production real-browser run receives both event types by push and survives one disconnect with explicit resume/reset behavior. Inspect screenshots in both themes and a narrow layout. A fake-only pass does not complete M3; preserve Reports semantics with relevant existing regression tests when shared shell code changes.

## Idempotence and Recovery


Reset fake scenarios and close sockets/retry timers before each test. All subscriptions are reads; ingestion fixtures belong on a disposable backend. A missing endpoint displays unsupported guidance. Resume replaces bounded state when continuity is unavailable. Keep M3 unfinished until real production-runtime evidence is recorded; no polling fallback or browser service token is permitted.

## Interfaces and Dependencies


Hard dependency: all of `docs/plans/27-integrate-the-recent-activity-api-through-the-server-boundary.md`, including validated frame types, the same-origin relay, production upgrade proof and real upstream delivery. Consume its protocol unchanged. This plan owns Live routing/search, the browser socket hook/reducer, navigation and browser tests. It may extend fake scenarios but cannot redefine upstream classification or recovery semantics. Inspect dependency source/docs through Mori before using unfamiliar APIs; verify authoritative releases before adding any dependency pin or workaround.
