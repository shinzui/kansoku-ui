---
type: Architecture Decision Record
title: Live activity uses server-relayed WebSockets
description: The Live screen uses a same-origin WebSocket relay that keeps Kansoku service credentials on the UI server and exposes bounded snapshots and updates with explicit recovery.
docId: ADR-13
status: Accepted
date: 2026-11-09
timestamp: "2026-11-09T13:37:41Z"
generated:
  by: process:codex
  at: "2026-11-09T13:37:41Z"
---

# Live activity uses server-relayed WebSockets

## Context

The user selected WebSockets for the live event/page-view initiative in [MasterPlan 5](../masterplans/5-support-a-live-view-of-current-events-and-page-views.md), superseding its initial five-second polling proposal. The upstream capability is requested in `mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-15`; it is not implemented by this decision.

## Decision

The browser connects to a same-origin WebSocket on the UI Node server. That server resolves the configured connection and opens an authenticated upstream WebSocket to Kansoku. Service tokens never appear in browser frames, URLs or bundles. The upgrade must pass the operator gateway's authentication boundary and the UI's explicit Origin validation; arbitrary backend URLs are never accepted from browser input. Unknown connections fail closed. This extends [ADR-1](0001-the-start-server-is-the-only-kansoku-caller.md)'s transport options for Live only: ordinary operations still use typed server functions, while the Start server remains the sole Kansoku caller.

A subscription starts with a bounded snapshot then receives pushed updates. Show at most 100 recent rows within a rolling 30-minute window. Stable IDs prevent duplicate rows; the accepted protocol must define snapshot/live ordering, late arrivals, expiry and truncation. Reconnect either resumes within an explicit bound or resets from a new snapshot with a visible continuity notice. The UI never claims a lossless audit log. No HTTP polling fallback is part of this feature.

Pause, hidden/offline state and route departure close the subscription and cancel retries. Resume starts a fresh bounded subscription; pause is not unlimited buffering. Connection/mode changes invalidate old frames immediately. Heartbeats determine transport liveness independently of event frequency. Both relay legs have bounded queues, validation and cleanup; slow consumers trigger explicit resync or closure.

Keep Live separate from Reports and retain [ADR-12](0012-only-health-reports-may-include-todays-unfinished-utc-day.md)'s date rules. Extend [ADR-5](0005-a-fake-kansoku-is-the-default-backend-and-a-real-one-gates-releases.md)'s deterministic fake with test-controlled socket sequences; existing aggregate fixtures remain deterministic. A real packaged server and production UI upgrade/relay roundtrip is required before acceptance.

## Consequences

The deployment path must support WebSocket upgrades, long-lived idle connections and gateway authorization on upgrades. Nitro/runtime support is an implementation proof gate, not an assumption based on development-server success. Wire paths, frame schema and heartbeat deadlines remain gated on the accepted upstream contract. Backend changes stay in Kansoku per [ADR-7](0007-what-the-ui-deliberately-does-not-do.md).
