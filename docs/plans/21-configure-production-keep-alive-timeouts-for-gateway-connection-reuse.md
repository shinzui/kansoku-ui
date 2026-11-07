---
id: 21
slug: configure-production-keep-alive-timeouts-for-gateway-connection-reuse
title: "Configure production keep-alive timeouts for gateway connection reuse"
kind: exec-plan
created_at: 2026-11-07T15:41:25Z
provenance:
  created_by:
    model: "gpt-6-astra"
    harness: "codex-cli"
    at: 2026-11-07T15:41:25Z
  revisions:
    - model: "gpt-6.1-sol"
      harness: "codex-cli"
      at: 2026-11-07T16:11:44Z
      mode: "implement"
      note: "Implement production listener timeouts, real socket regression tests, and deployment contract."
---

# Configure production keep-alive timeouts for gateway connection reuse

This ExecPlan is a living document. Keep Progress, Surprises & Discoveries, Decision Log, and Outcomes & Retrospective current during implementation. Follow `agents/skills/exec-plan/PLANS.md`, `ADR.md`, and `FRICTION.md` for plan maintenance, architecture records, and implementation friction.

## Purpose / Big Picture


A gateway pools connections to this application, reusing an existing TCP connection for another HTTP request. Today the production server closes an idle connection after roughly six seconds, allowing a gateway with a longer idle timeout to send a request during that close and return 502. After this change, operators can ensure the application keeps idle connections open longer than their gateway does. A production socket test will prove that the same connection survives an eight-second pause and serves another successful request.

This addresses [BUG-1](../bug-reports/1-the-server-closes-idle-keep-alive-connections-after-5-seconds-so-a-gateway-can-reuse-one-and-answer-502.md). It establishes a configurable timeout contract and deterministic regression coverage; it does not claim to eliminate every possible cause of 502 or to verify an intranet rollout.

## Progress


- [x] Milestone 1 (2026-11-07): The bundled entry serves `/healthz` with `Keep-Alive: timeout=95` by default and `timeout=120` in a fresh process with `120000`, without rebuilding. The parser suite passes all 23 cases.
- [x] Milestone 2 (2026-11-07): All nine built-server tests pass: same socket and `reusedSocket` after eight seconds, 120-second runtime override, server-initiated idle expiry at the short override, five invalid startup cases, graceful SIGTERM within ten seconds with a pooled socket, and isolated-copy checks. The same regression fails against the original entry (`timeout=5`), then passes against the custom entry.
- [x] Milestone 3 (2026-11-07): The final `just smoke-production` passes all 23 parser tests, nine socket tests (including the isolated output copy), and seven existing browser/bundle tests. `bun run check`, all 680 existing tests across 40 files, `just docs-check`, and `git diff --check` pass. The deployment guide and ADR-4 describe the timeout contract; BUG-1 records local verification without changing its observed deployment evidence.

## Surprises & Discoveries


2026-11-07: The template’s `#nitro/runtime/*` imports are package-private imports in Nitro’s `package.json`, not global build aliases. An application-owned entry failed to resolve `#nitro/runtime/error/hooks`. A production-only alias resolves the installed package’s `dist/runtime/internal` directory; the rebuilt artifact passes the initial header checks. This integration detour is FRIC-5 in `docs/friction-log/`. Nitro defaults enable neither WebSockets nor tasks (`features` and `experimental` are empty), so neither conditional template branch is needed.

## Decision Log


2026-11-07: Resolve Nitro’s package-private runtime imports through an explicit production-build alias to the installed package. This preserves the pinned runtime’s close and error hooks without copying their implementation.

2026-11-07: Configure the listening server in a custom Nitro bundler entry, retaining the `node-server` preset and existing output command. A wrapper-only preload would leave direct `.output/server/index.mjs` launches with different behavior. The installed Nitro entry does not forward Node options; srvx does. Keep this integration narrow and test the actual bundled output before expanding tests.

2026-11-07: Default keep-alive to 95,000 milliseconds and derive headers timeout as keep-alive plus 5,000 milliseconds. Expose one runtime environment variable, `KANSOKU_UI_KEEP_ALIVE_TIMEOUT_MS`. The default accommodates a gateway timeout of 90 seconds, but that value is an operator assumption, not a verified Knative setting. Require operators to check their actual gateway timeout and retain a margin below the configured server timeout.

## Outcomes & Retrospective


Completed 2026-11-07 on Node 22.23.3. Every production launch still uses `.output/server/index.mjs`, now with a bundled startup parser and listener configuration. The default advertises 95 seconds and retains the same HTTP connection past the former cutoff; the 120-second override takes effect in a fresh process without rebuilding. Short-timeout expiry, invalid startup, idle-connection shutdown, and an isolated artifact copy are covered by deterministic tests. The regression fails against the original entry’s five-second header.

Final acceptance commands pass: `bun run check`; `bun run test` (40 files, 680 tests); `just smoke-production` (23 parser, nine socket, seven browser/bundle tests); `just docs-check`; and `git diff --check`. Existing unrelated lint warnings remain non-failing. Regenerating `bun-deps.nix` through `nix develop --no-write-lock-file -c bun2nix --lock-file bun.lock --output-file bun-deps.nix` produced no content change, since srvx 1.0.8 was already in the resolved package graph. Inspection confirmed `nix/app-source.nix` includes `apps/web/server/` and `nix/app.nix` packages and launches the same output; no wrapper change was necessary. No optional Nix package build was run.

ADR-4 now retains the durable custom-entry, package-private-alias, timeout-range, and gateway-ordering decisions. FRIC-5 is accepted: the explicit production alias is a narrow workaround for the pinned Nitro package’s private imports, covered by isolated artifact checks and to be revisited on Nitro upgrades. No implementation work remains. The immediate gateway timeout and intranet rollout still require operator verification; local tests make no claim about deployed Knative behavior or elimination of every 502 cause.

## Context and Orientation


`apps/web/vite.config.ts` builds TanStack Start with `nitro({ preset: "node-server" })` and bundles server dependencies with `ssr.noExternal`. `apps/web/package.json` starts `node .output/server/index.mjs`; `nix/app.nix` copies the same output into the package and launches its server entry. `apps/web/playwright.production.config.ts` also starts that entry, with a fake kansoku service. Keep these launch paths equivalent.

The installed versions are Nitro `3.0.260903-beta` and transitive srvx `1.0.8`. Mori registry discovery found no registered Node or srvx project and no matching Nitro v3 source project. The installed dependency source was therefore inspected: `apps/web/node_modules/nitro/dist/presets/node/runtime/node-server.mjs` calls `serve()` with port, hostname, TLS configuration, fetch handler, and tracing plugins. Its `entry` bundler option is declared in `apps/web/node_modules/nitro/dist/types/index.d.mts`; `serverEntry` is a request-handler option and is not the option to replace the listening server. The installed srvx adapter at `node_modules/.bun/srvx@1.0.8/node_modules/srvx/dist/adapters/node.mjs` spreads `options.node` into the options passed to Node's `createServer`. These paths describe this checkout's dependency layout, not durable cross-repository artifact references.

The npm registry's `srvx/latest` endpoint returned `1.0.8` during planning, and upstream tag `v1.0.8` resolved to commit `a961c164138ee8eec64831110dfc398808482859`. Adding a direct dependency at that already-resolved version makes the custom entry's import explicit; no Nitro upgrade is required. Repeat registry and tag verification before changing that choice. Upstream Nitro main already differs from the installed entry, so do not copy main's API into this pinned application.

HTTP keep-alive is the idle period between requests on an open connection. It differs from TCP keepalive probes and from the time allowed to upload a request. Node's `keepAliveTimeout` controls that idle period; `headersTimeout` bounds receiving a complete request header, and `requestTimeout` bounds receiving the entire request. The [Node HTTP reference](https://nodejs.org/api/http.html#serverkeepalivetimeout) documents a 5,000 ms keep-alive default and an additional close buffer in recent releases. Preserve the runtime's buffer rather than relying on it to compensate for a mismatched gateway timeout. The gateway's upstream idle timeout must be below the server's configured keep-alive timeout.

[ADR-4](../adr/0004-a-node-server-package-and-nix2container-image-built-from-the-frozen-bun-lockfile.md) requires a self-contained Node 22 artifact, an explicit Node preset, frozen Bun dependencies, runtime configuration, and gateway-owned TLS and authentication. [ADR-5](../adr/0005-a-fake-kansoku-is-the-default-backend-and-a-real-one-gates-releases.md) makes the deterministic fake the automated-test backend. No new real-service session is needed for this transport-only fix. `docs/user/deployment.md` documents configuration and production smoke. `justfile` defines `smoke-production` and `docs-check`. The ADR bundle is profiled by `docs/adr/profile.dhall`, as declared in `mori.dhall`; preserve its metadata and validate edits through `just docs-check`.

## Plan of Work


### Milestone 1: Configure the production listener


Create `apps/web/server/timeouts.mjs` with a pure `readServerTimeouts(env)` function and `apps/web/server/entry.mjs` as the production bundler entry. Keep these Node-only modules outside browser source. Add srvx `1.0.8` as an exact direct dependency of `apps/web/package.json`, update `bun.lock`, and regenerate `bun-deps.nix`.

The parser defaults only when `KANSOKU_UI_KEEP_ALIVE_TIMEOUT_MS` is absent. Accept decimal digits representing an integer from 1,000 through 295,000 ms, inclusive. Reject empty or whitespace-only strings, signs, fractional values, suffixes, zero, and out-of-range values. Return `{ keepAliveTimeout, headersTimeout }`, with headers timeout 5,000 ms higher. The upper bound keeps it at or below Node's existing 300,000 ms request timeout without expanding upload limits. Invalid configuration must terminate startup nonzero with a diagnostic naming only this setting and its valid range, before opening a listener. Do not print connection credentials or silently fall back.

Set Nitro's `entry` to an absolute path resolved from `import.meta.url` in `apps/web/vite.config.ts`, for production builds only; preserve its preset and SSR bundling settings. Use the installed node-server entry as the template. Keep `#nitro/virtual/polyfills`, `useNitroApp().fetch`, NITRO_PORT/PORT and NITRO_HOST/HOST precedence, TLS variables, tracing plugins, Nitro error handling, and close hooks. Add a production-only `#nitro/runtime` alias to the installed Nitro package’s `dist/runtime/internal` directory, resolved through `import.meta.resolve("nitro/package.json")`, because its package-private imports do not resolve from the application entry. Nitro resolves its virtual modules during bundling. Pass the parser's result as `node` options to `serve()` from `srvx/node`. Attach a rejection handler to `server.ready()` so bind failures terminate clearly. Preserve srvx's graceful shutdown and Nitro's close-hook integration. No WebSocket or task feature is enabled by the current configuration; do not add either as part of this change. Review the template's conditional branches before removing code and retain any behavior found enabled in the actual build.

First build this minimal path and GET `/healthz` with a dummy connection configuration. Accept this milestone only when the resulting entry advertises `Keep-Alive: timeout=95` and a fresh process with the override `120000` advertises `timeout=120`. If Nitro aliases or entry selection do not work, resolve that integration before building a broader test suite; do not patch generated output or introduce a second launch command.

### Milestone 2: Exercise real sockets and startup failures


Create `apps/web/server/timeouts.test.mjs` using Node's built-in test runner to cover the parser's default, accepted boundaries, derived headers timeout, and rejected inputs. Create `apps/web/server/production-timeouts.test.mjs` to spawn the built entry with Node, select an unused local port with retry on bind collision, and poll readiness with a deadline. Use `KANSOKU_BASE_URL=http://127.0.0.1:9` and `KANSOKU_SERVICE_TOKEN=x`; health requests do not contact that backend. Remove inherited timeout and connection settings from each child's environment so the tests are deterministic.

Use `node:http` and an `Agent({ keepAlive: true, maxSockets: 1 })`. Consume the entire first `/healthz` response, record its socket, wait eight seconds, and issue a second request. Assert both return status 200 and body `{"status":"ok"}`, the header advertises 95 seconds, the first socket did not close while idle, and the second request uses the same socket with `reusedSocket` true. An agent that silently opens a replacement socket must fail this regression. This test should fail against the old entry even when no intermittent 502 happens.

Restart with `120000` and assert the 120-second header. In a separate child use `1000` and observe a server-initiated idle close within a generous ten-second deadline; this proves the setting controls a real socket, beyond the advertised header. Test representative invalid values with nonzero process exit, named diagnostic, and no listening endpoint. Give each child a total deadline and capture bounded diagnostics. Destroy agents and terminate children in `finally`; test SIGTERM exits within ten seconds even with an idle pooled connection, escalating cleanup only for a child owned by the test. Add root scripts `test:server-timeouts` for parser tests and `test:production-timeouts` for the built-server tests. Integrate the latter into `just smoke-production` after the build. Keep these tests out of the jsdom Vitest project, whose include pattern covers only `src/**/*.test.{ts,tsx}`.

### Milestone 3: Verify distribution and document operation


Extend the production test harness to copy `.output` into a temporary directory outside the workspace and run its entry with that directory as the working directory. Run the default and override cases against that copy as well, proving the fix travels with the artifact and needs neither workspace imports nor a preload. Preserve existing browser smoke and bundle-isolation checks. Inspect `nix/app-source.nix` and `nix/app.nix` to confirm the new server source is included and the same built entry is packaged. No wrapper or container command change is expected.

Update `docs/user/deployment.md` with the variable, default, range, startup-only parsing, derived headers timeout, and the requirement to set the gateway's idle timeout lower with a safety margin (for example gateway 90 seconds, server 95 seconds). Explain that larger gateway timeouts require a matching supported override or a lower gateway timeout. Document the new socket smoke and restart requirement. Update ADR-4 to describe the custom entry while retaining the Node preset and existing self-contained artifact contract. Preserve `docId: ADR-4`, follow its profile and bundle log conventions, and run strict validation. Keep BUG-1's observed deployment evidence intact; record local verification without claiming a rollout occurred. At completion, distill decisions into ADR-4 and triage any implementation friction recorded under this plan.

## Concrete Steps


Run commands from the repository root. Enter the existing development shell if tools are missing. Never search or read `/nix/store`; dependency source inspection stays in the checkout or Mori-discovered corpus.

```bash
nix develop
bun install --frozen-lockfile
bun run build
```

After adding the direct srvx dependency and server modules, regenerate and validate dependencies:

```bash
bun install
bun2nix --lock-file bun.lock --output-file bun-deps.nix
bun run test:server-timeouts
bun run build
bun run test:production-timeouts
```

Expected results are passing Node test summaries, including default socket reuse, override, idle expiry, invalid startup, and shutdown cases. The production test script must explain that a build is required if `.output` is absent. For the early manual check, run this in one terminal from the repository root:

```bash
PORT=38431 KANSOKU_BASE_URL=http://127.0.0.1:9 KANSOKU_SERVICE_TOKEN=x node apps/web/.output/server/index.mjs
```

From another terminal:

```bash
curl --http1.1 -sS -D - -o /dev/null -H 'Connection: keep-alive' http://127.0.0.1:38431/healthz
```

Expect HTTP 200 and a `Keep-Alive` header containing `timeout=95`. Stop the process, repeat with `KANSOKU_UI_KEEP_ALIVE_TIMEOUT_MS=120000` added to its environment, and expect `timeout=120`.

At the final implementation boundary:

```bash
bun run check
bun run test
just smoke-production
just docs-check
git diff --check
```

These commands must exit zero; retain concise evidence and distinguish pre-existing unrelated failures. If a Nix package build is also run, first ensure the new application source files are tracked because flake source filtering omits untracked files. Building is optional supplementary evidence here; do not traverse its store output. The isolated `.output` test is required distribution evidence.

## Validation and Acceptance


Acceptance requires the production entry's real HTTP behavior, not just unit-tested constants. With no override, the same socket must answer health requests separated by eight seconds and advertise 95 seconds. A runtime override must affect a fresh process without rebuilding. A short supported override must close an idle connection within a bounded observation period. Malformed input must fail startup clearly. The temporary isolated artifact must pass the same default and override checks. Shutdown must remain bounded, and existing browser production smoke must pass.

The intranet proxy's exact timeout and deployed Knative version have not been established here. Before rollout, the operator must verify the immediate proxy's upstream idle timeout and configure the ordering above. The report's 90-second assumption and the original intermittent 502 are not deterministic acceptance tests. Repeated successful browser requests alone cannot prove socket reuse or absence of this race.

## Idempotence and Recovery


Builds overwrite generated `.output`; never edit that directory as the fix. Tests must use disposable directories and owned child processes, close sockets, and clean their own temporary artifacts on failure. Re-run after correcting a failed build or startup. No database migration or application-data change is required. Reverting the source entry, configuration, dependency declaration, and generated lock metadata together restores previous behavior, including the original timeout defect. Preserve unrelated workspace changes.

## Interfaces and Dependencies


`readServerTimeouts(env)` takes a string-to-string-or-undefined environment map and returns numeric Node HTTP server options. `KANSOKU_UI_KEEP_ALIVE_TIMEOUT_MS` is the sole new public setting; its unit is milliseconds and changes require a process restart. Keep Node 22, the existing Nitro pin, and the `.output/server/index.mjs` launch interface. srvx becomes a direct exact dependency at the already-installed and registry-verified `1.0.8`. Do not upgrade dependencies incidentally. Recheck relevant local source through Mori before assuming a changed API; verify registry releases and upstream tags before any new version selection.

Revision (2026-11-07): Corrected the runtime-alias assumption after the early integration build failed; the listener design and acceptance criteria remain the same.
