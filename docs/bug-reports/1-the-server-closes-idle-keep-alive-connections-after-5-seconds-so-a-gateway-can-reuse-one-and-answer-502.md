---
type: Bug Report
title: The server closes idle keep-alive connections after 5 seconds, so a gateway can reuse one and answer 502
description: The production server keeps Node's default 5-second keep-alive timeout, shorter than the idle timeout of the reverse proxy in front of it, so the proxy occasionally sends a request on a connection the server has just closed and the browser gets a 502.
generated:
  by: process:claude-code
  at: "2026-11-07T15:40:00Z"
bugId: BUG-1
status: reported
severity: degraded
workaround: >-
  None in configuration: neither Nitro's node-server entry nor this repository exposes the
  timeout. A failed read recovers on its own, because `shouldRetry` in apps/web/src/lib/queries.ts
  retries any error that is not a non-retryable KansokuError; a failed write (a cohort or
  definition save) has to be repeated by hand. Reloading the page also recovers.
origin: mori://tan/tan-ng-labs/plans/15-deploy-kansoku-ui-to-the-intranet-as-a-login-protected-app
affects: mori://shinzui/kansoku-ui/packages/@kansoku-ui/web
affectedVersion: unreleased
timestamp: 2026-11-07T16:15:44Z
environment: >-
  Observed on the Nagare intranet at b9a2dd9232679764043b7a940af0e6191cb1ffdf (image
  git-b9a2dd923267, Knative revision kansoku-ui-00003), where Knative's queue-proxy sidecar
  forwards to the server on 127.0.0.1:3000 over keep-alive connections. The 5-second timeout
  was measured on a local build of 6e428852d0a5b043fbdf31ea336bf57a957a7aac with Node 22.23.3;
  nix/app.nix, apps/web/vite.config.ts's Nitro preset and the Nitro runtime are the same at
  both commits for this purpose (the only vite.config.ts change between them is the dev
  server's overlay).
observed: >-
  On 2026-11-06, one of 53 requests recorded over the Reports and Overview pages was a
  server-function call answered 502. Knative's queue-proxy logged `read tcp
  127.0.0.1:33808->127.0.0.1:3000: read: connection reset by peer` for it, 45 seconds after the
  pod started. Locally, the built server answers `Connection: keep-alive` with `Keep-Alive:
  timeout=5`, and a keep-alive client sees the server close the idle connection about 6 seconds
  after its response (Node's 5-second keepAliveTimeout plus its 1-second grace).
  apps/web/.output/server/index.mjs is Nitro's node-server runtime, which calls srvx `serve()`
  with only port, hostname, TLS, fetch and plugins, so Node's defaults apply.
expected: >-
  The deployment guide (docs/user/deployment.md) and ADR-4 put this server behind the operator's
  gateway, which terminates TLS and owns the hostname. Behind such a proxy, a request should
  never fail because of connection reuse. Node's documentation for
  `server.keepAliveTimeout` and the usual guidance for Node behind a load balancer say the
  server's keep-alive timeout must be longer than the upstream proxy's idle timeout, with
  `headersTimeout` longer than `keepAliveTimeout`. The proxy then always closes an idle
  connection first, and never writes to one the server is closing.
reproduction:
  - "Build the app: `bun run build` in apps/web."
  - "Start it: `PORT=38431 KANSOKU_BASE_URL=http://127.0.0.1:9 KANSOKU_SERVICE_TOKEN=x node .output/server/index.mjs` in apps/web."
  - "Run `curl -sI http://127.0.0.1:38431/healthz` and observe `Keep-Alive: timeout=5`."
  - "With a keep-alive client (Node's `http.Agent({ keepAlive: true })`), GET /healthz once and watch the pooled socket; observe it close about 6 seconds after the response."
  - "Put any reverse proxy with a longer idle timeout in front (Knative's queue-proxy on the intranet), send requests a few seconds more than 5 seconds apart, and observe an occasional 502 when a request is written to a connection the server is closing. The race is timing-dependent, so it shows up as a rare failure under light traffic rather than on every request."
reviews:
  - kind: model
    reviewer: process:claude-code
    reviewed_at: "2026-11-07T15:40:00Z"
    document_timestamp: "2026-11-07T15:40:00Z"
    scope: content-and-metadata
    outcome: commented
    provider: anthropic
    model: claude-opus-5-5
    effort: unspecified
    context: >-
      Author review. The 502 and the queue-proxy log come from the tan-ng-labs redeploy check on
      2026-11-06 (plan 15's Milestone 5 progress note); the 5-second close was measured locally on
      2026-11-07. Knative's queue-proxy idle timeout was not read from source; see Analysis. No
      independent verification is claimed.
---

# The server closes idle keep-alive connections after 5 seconds, so a gateway can reuse one and answer 502

**Reported by:** a `claude-code` session deploying kansoku-ui on the Nagare intranet,
`mori://tan/tan-ng-labs/plans/15-deploy-kansoku-ui-to-the-intranet-as-a-login-protected-app`, at
`b9a2dd9232679764043b7a940af0e6191cb1ffdf`.

## What happens

The production server is Nitro's `node-server` preset (`nitro({ preset: "node-server" })` in
`apps/web/vite.config.ts`), started by `nix/app.nix` as `node .output/server/index.mjs`. Nitro's
runtime calls srvx `serve()` without any Node server options, so the `http.Server` keeps Node's
defaults: `keepAliveTimeout` 5 seconds. The server advertises it (`Keep-Alive: timeout=5`) and closes
a connection that has been idle that long.

A reverse proxy that pools connections with a longer idle timeout can pick such a connection for a
new request at the moment the server closes it. The server resets the connection, and the proxy
answers the browser with a 502. On the intranet, Knative's queue-proxy did exactly that:

```text
read tcp 127.0.0.1:33808->127.0.0.1:3000: read: connection reset by peer
```

That was 1 of 53 recorded requests, on a server function, 45 seconds after the pod started.

## Why it matters

- Every deployment the guide describes puts a proxy in front of the server, so any of them can
  hit this. It is rare and timing-dependent, so it looks like flakiness.
- Reads recover through TanStack Query's retry. Writes are not retried, so a cohort or definition
  save can fail with a 502 and has to be repeated.

## Analysis

- Knative's queue-proxy forwards to the container through a Go `http.Transport`. As far as the
  reporter knows, Knative builds it from `http.DefaultTransport`, whose idle-connection timeout is
  90 seconds. This was not checked against Knative's source. Whatever the exact value, it is longer
  than 5 seconds, which is all the race needs.
- The server cannot be configured from the environment today. Nitro's node-server entry reads
  `NITRO_PORT`/`PORT`, `NITRO_HOST`/`HOST` and the TLS variables only.

## Suggested fixes, for the owner to decide

1. Set `server.keepAliveTimeout` above any common proxy idle timeout, for example 95 seconds or
   more, and `headersTimeout` a little above that. The options are a custom Nitro server entry
   that sets them on `server.node.server`, srvx's `node` serve options if Nitro forwards them, or a
   small preload passed through `node --import` in `nix/app.nix`.
2. Optionally read the value from an environment variable, so an operator whose gateway has a
   longer idle timeout can raise it. A production smoke can then assert the `Keep-Alive` header.

## Workaround

None in configuration. Reads retry on their own, and a failed save or a page that shows an error
recovers on retry or reload.

## Local implementation verification (2026-11-07)

[Plan 21](../plans/21-configure-production-keep-alive-timeouts-for-gateway-connection-reuse.md)
replaces the production listener entry with one that defaults to 95 seconds and accepts the
validated runtime setting `KANSOKU_UI_KEEP_ALIVE_TIMEOUT_MS`. Node 22.23.3 socket tests confirm
the same connection serves two successful health requests eight seconds apart, a fresh process
advertises 120 seconds with `120000`, a short override closes an idle socket, malformed settings
fail before listening, and SIGTERM exits within ten seconds with an idle pooled connection.
The default and override checks also pass from an isolated copy of the production artifact.
The regression fails against the original entry, which advertises five seconds.

These are local results. The deployment evidence above remains the original observation; no
intranet rollout or elimination of its intermittent 502 has been verified here. Before rollout,
verify the immediate gateway's upstream idle timeout and keep it below the configured server
timeout with a safety margin, as described in the [deployment guide](../user/deployment.md).
