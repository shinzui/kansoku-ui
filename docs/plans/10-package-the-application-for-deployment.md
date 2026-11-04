---
id: 10
slug: package-the-application-for-deployment
title: "Package the application for deployment"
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
    - model: "claude-fable-5-1"
      harness: "claude-code"
      at: 2026-11-04T15:22:46Z
      mode: "update"
      note: "Container images built with nix2container; seihou nix.bun2nix option enabled on the scaffold"
    - model: "claude-opus-5-5"
      harness: "claude-code"
      at: 2026-11-04T18:10:31Z
      mode: "implement"
      note: "Implemented M1-M4: production smoke, Nix package, container image, deployment guide, ADR-4"
---

# Package the application for deployment

This ExecPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.
Record friction met while implementing in the friction-log bundle as it occurs (see FRICTION.md).


## Purpose / Big Picture

Until this plan, the kansoku UI runs only as a development server. After it, an operator can
build the application once and run it anywhere Node 22 runs: `bun run build` produces a
self-contained server under `.output/`, `bun run start` serves it on a port, and the only
runtime configuration is the set of kansoku connections (base URL and service token) given
through environment variables that the server reads per request. The same application is
available as a Nix package (`nix build .#kansoku-ui`) built from the frozen `bun.lock`, and
as a Linux container image built with nix2container (`nix build .#dockerImage`, then loaded into a
daemon or pushed to a registry with its `copyTo*` helpers) that runs the server as a non-root
user. A production smoke test starts the built server against the fake kansoku and proves the
shell renders, a metric query answers, the health dot reports, and the service token never
appears in any response or browser request. A deployment guide at `docs/user/deployment.md`
tells an operator how to run it.

This is the MasterPlan's last plan and its final gate: when the smoke passes over the complete
application, the initiative is done.


## Progress

- [x] M1 — Production build, start, and smoke: `bun run build` emits
  `.output/server/index.mjs` and `.output/public/`; `bun run start` serves on `PORT`; the
  footer shows the real version and commit; connections come only from the environment at
  request time; `bun run test:e2e:production` passes against the fake kansoku and proves no
  token leaks.
  (`bun run build` then `bun run test:e2e:production`: 5 passed against `node .output/server/index.mjs` and the fake. curl: unconfigured answers 503 naming KANSOKU_CONNECTIONS; a foreign Origin on a server function gets 403 by default and with KANSOKU_UI_PUBLIC_ORIGIN, and only the configured origin is let through when it is set.)
- [x] M2 — Nix package: `nix build .#kansoku-ui` builds the server from the frozen lockfile
  offline with the seihou module's `packages.bun2nix` helpers, `nix run .#kansoku-ui` starts it, and `nix flake check` verifies the generated
  dependency expression matches `bun.lock`.
  (`nix build .#kansoku-ui` builds, and `--offline` reruns. `./result/bin/kansoku-ui` passes the 6 production checks against the fake; `nix run .#kansoku-ui` answers 503 unconfigured; `checks.bun-deps` passes and fails with a diff when a line of bun-deps.nix is removed.)
- [x] M3 — Container image: on Linux, `nix build .#dockerImage` produces a nix2container image (a
  `nodejs_22` runtime layer plus an application layer) and `nix run .#dockerImage.copyToDockerDaemon`
  loads it; the container runs `node /app/server/index.mjs` as user `65532`, listens on 3000,
  and passes the production smoke when started with `KANSOKU_BASE_URL` pointing at the fake.
  (On macOS through the x86_64-linux remote builder: the image builds, its config has user 65532:65532 and port 3000/tcp. An OCI archive exported on the builder loaded into Apple container and ran under Rosetta at uid 65532, and the production smoke passed against it with PLAYWRIGHT_BASE_URL. `copyToDockerDaemon` itself was not run, because it is a Linux program and no Docker daemon was running here.)
- [x] M4 — Deployment guide and final gate: `docs/user/deployment.md` documents build, run,
  environment, image, health, and the CSRF origin setting; `just build`, `just start`, `just
  package`, `just image`, `just image-load`, and `just smoke-production` work; the MasterPlan's "Production
  smoke" gate is checked off.
  (`docs/user/deployment.md` written. `just build`, `start`, `package`, and `smoke-production` run here. `just image` and `image-load` are Linux-only and were not run; on macOS the guide gives the remote-builder path that was. ADR-4 validates, and `nix flake check` passes.)


## Surprises & Discoveries

- `ssr: { noExternal: true }` broke the dev server (`module is not defined` from React's CommonJS entry in Vite's module runner), which only the full `bun run test:e2e` showed. The setting is now applied only when `command === "build"`.
- Port 8080 and 8081 here belong to another project's containers, so nothing that assumes them can run alongside; the real-kansoku session in EP-9 uses other ports.

- The acceptance step's first leak test passed when it should have failed, because the injected `listConnections` is not called on any page the smoke walks. Injected into the connection state every page renders, the token fails the smoke on the server-rendered HTML, as it should. The check covers what the smoke visits; the unit-level boundary tests from EP-2 cover the rest.

- The first `nix build` found two source files that had never been committed. The seihou-managed `.gitignore` ignores `result-*` in every directory, which swallowed `packages/charts/src/result-table.tsx` and `apps/web/src/features/explore/result-panel.tsx`, so `git add -A` skipped them silently since EP-6 and every commit since then would not build from a clean clone. `.gitignore` now carries `!**/src/**/result-*`, which the additive-only file allows, and both files are committed. Recorded as FRIC-1.
- Nitro infers its preset from the process running the build. In the Nix sandbox that is bun, so the server output started with `Bun is not defined` under Node. The preset is now pinned to `node-server` in `vite.config.ts`.
- The server output was not self-contained, which the local smoke could not show. The `use-sync-external-store` shim is CommonJS, and its `require("react")` survived the SSR stage as a runtime call that Nitro cannot trace; run from the repository, it found a second React through `node_modules`, and run from the store it failed with `Cannot find module 'react'`. `ssr: { noExternal: true }` bundles everything, and a new check fails on any such require that is not a Node built-in.

`/healthz` also answers 503 on an unconfigured server, because the configuration check is the first request middleware for every path. That is what a readiness probe should see, so it stays and the deployment guide says so.

- The CSRF evidence under M1 holds only for requests without `Sec-Fetch-Site`, which is what curl sent. The middleware checks that header first, so a same-origin browser request passes whatever `Origin` or `KANSOKU_UI_PUBLIC_ORIGIN` says. The deployment guide first claimed that a missing setting would make every server function answer 403, and that once set only that origin is accepted; it is corrected. Confirmed with simulated gateway headers after the mori://tan/tan-ng-labs/plans/15-deploy-kansoku-ui-to-the-intranet-as-a-login-protected-app review found it in the code.


## Decision Log

- Decision: The deployable is a Node server (TanStack Start with the `nitro/vite` plugin,
  Node preset), not a static bundle, and SPA mode is not enabled.
  Rationale: The MasterPlan's first decision makes the Start server the only caller of
  kansoku: service tokens live in server-side configuration and server functions resolve
  them per request. A static bundle has no server to hold them, and Start's SPA mode would
  still require the same server for its server functions while giving up server rendering of
  the overview. This diverges deliberately from `mori://shinzui/keiro-ui/okf/adrs/concepts/ADR-9`
  (a static bundle in front of surfaces) and reuses only the Nix mechanics of
  `mori://shinzui/keiro-ui/okf/adrs/concepts/ADR-14`.
  Date: 2026-11-04

- Decision: Runtime configuration is exclusively `KANSOKU_CONNECTIONS`,
  `KANSOKU_CONNECTIONS_FILE`, or the pair `KANSOKU_BASE_URL` + `KANSOKU_SERVICE_TOKEN`, read
  inside request handlers; the Nix package and image bake no connection, token, or hostname.
  Rationale: Start's environment guidance requires per-request reads (module-scope reads can
  inline a value into a bundle or evaluate before the environment exists), and a package that
  contained a credential could not be shared between deployments or published to a cache.
  Date: 2026-11-04

- Decision: The container runtime layer is `nodejs_22` and the image runs the built server
  directly; there is no reverse proxy inside the image.
  Rationale: keiro-ui's image serves static files with Caddy; this image has a real server.
  TLS termination, authentication, and public hostnames belong to the operator's gateway, as
  the MasterPlan's exclusions state.
  Date: 2026-11-04

- Decision: Container images are built with nix2container, pinned to the revision kansoku
  and keiro-ui share (`github:nlewo/nix2container/e503eb81630a0c5d7ec244e08e0733650235d8f1`, v1.1.0) and declared by the seihou
  `nix-bun-flake` module from version 0.6.0 (released and adopted 2026-11-04 at this
  initiative's request) as an always-locked input with a Linux-guarded `dockerImage`
  example; the Nix build helpers come from the module's `nix.bun2nix` option
  (`packages.bun2nix`, enabled 2026-11-04), not from a hand-copied patch; `pkgs.dockerTools`
  is not used.
  Rationale: User directive on 2026-11-04 ("we'll use nix2container to create a container").
  The module gained the input the same day, mirroring nix-haskell-flake 0.37.0, so no project
  adds it by hand (a hand-added input collides with the module's on update), and keiro-ui's
  ADR-14 measured nix2container as the better
  image path for this family. nix2container writes store paths straight into layers, so a
  stable `nodejs_22` layer is shared across releases and no tarball is built.
  Date: 2026-11-04

- Decision: The deployment guide is plain Markdown under `docs/user/`, without an OKF profile.
  Rationale: Adopting the shared user-documentation profile is separate work (the
  `adopt-user-documentation` blueprint in `mori://shinzui/okf-profiles`); the guide must exist
  now and must not invent frontmatter the profile would later contradict.
  Date: 2026-11-04

- Decision: The configuration check runs in production only.
  Rationale: In development the root route keeps its guidance page, which is more useful than a plain 503; in production no page is rendered that could not work.
  Date: 2026-11-04

- Decision: `app-source.nix` uses keiro-ui's `builtins.path` filter rather than `lib.fileset`.
  Rationale: `lib.fileset` has no simple way to exclude directories by name at any depth, and this is the proven recipe. The Plan of Work named `nix/bun2nix.nix` too, but the seihou module now owns that patch as `nix/bun2nix-package.nix`, as the plan's later text anticipates.
  Date: 2026-11-04

- Decision: On macOS, verify the image by exporting an OCI archive on the Linux builder and loading it into Apple container.
  Rationale: nix2container's copy helpers are Linux executables, and `oci-archive:` fails in the sandbox for lack of `/var/tmp`, so the export writes an `oci:` layout and tars it. Rosetta runs the x86_64 image. The steps are in the deployment guide.
  Date: 2026-11-04


## Outcomes & Retrospective

The application now ships as a self-contained Node server, a Nix package, and a nix2container image, and every form was run, not just built.

```text
just smoke-production                  6 passed
PLAYWRIGHT_BASE_URL (nix package)      6 passed
PLAYWRIGHT_BASE_URL (Linux container)  3 passed, uid 65532, port 3000
nix flake check                        pass; checks.bun-deps fails when bun-deps.nix is stale
```

Packaging paid for itself by finding three defects that no local test could: two source files the module's `result-*` ignore rule had kept out of git since EP-6 (FRIC-1), an inferred Nitro preset, and a server output that only ran inside this repository. The acceptance's leak injection also showed the first choice of function was a no-op, and the second failed the smoke as it should.

Not verified: `nix run .#dockerImage.copyToDockerDaemon` and the aarch64-linux image, for lack of a Docker daemon and an aarch64 Linux builder here. FRIC-1 is logged; anchoring the rule in `mori://shinzui/seihou-modules` would fix it at the source, and that change is the module owner's to make.


## Context and Orientation

This repository is a bun workspace. The application is `apps/web` (`@kansoku-ui/web`), a
**TanStack Start** application: Start is a full-stack framework over TanStack Router whose
Vite plugin (`@tanstack/react-start/plugin/vite`) builds a browser bundle and a server that
renders pages and answers **server functions** (server-only functions the browser calls over
HTTP). The server functions in `apps/web/src/server/kansoku.ts` (from
`docs/plans/2-build-the-server-side-kansoku-connection-and-typed-api-layer.md`) are the only
code that talks to kansoku, and they resolve a **connection** — a named kansoku account
`{id, name, baseUrl, token}` — through `loadConnections()` in `@kansoku-ui/api/server`,
which reads the environment on every call. The browser only ever sees `{id, name, host}`.

**Nitro** is the server toolkit TanStack Start uses to produce a deployable server. With the
`nitro` package's Vite plugin (`import { nitro } from "nitro/vite"`) added after
`tanstackStart()` in `apps/web/vite.config.ts`, `vite build` writes `.output/server/index.mjs`
(the Node server entry) and `.output/public/` (hashed browser assets), and `node
.output/server/index.mjs` serves both; the port comes from `PORT` (default 3000). Start's
hosting guide (local corpus:
`/Users/shinzui/Keikaku/hub/react/tanstack-router-project/router/docs/start/framework/react/guide/hosting.md`,
sections "Nitro" and "Node.js / Docker") is the reference; Start's own `start-basic` example
pins `nitro` from the `3.0.x` prerelease line (`^3.0.260311-beta`), and EP-1 chose the exact
pin. Start's production checklist (`guide/production-checklist.md` in the same corpus) asks
for two checks this plan automates: build with a harmless unique test secret and search every
emitted client file and response body for it, and start the production server with the same
variable names the host will use so missing configuration fails before serving.

Start protects server functions against cross-site calls with a CSRF middleware that compares
`Origin`/`Referer`/`Sec-Fetch-Site` against the request URL's origin. Behind a gateway that
terminates TLS or rewrites `Host`, the public origin may differ from the origin the Node
process sees; `createCsrfMiddleware({ origin: "https://analytics.example.com", filter: (ctx)
=> ctx.handlerType === "serverFn" })` in `apps/web/src/start.ts` fixes it. This plan
creates `apps/web/src/start.ts` — no earlier plan defines one, and Start installs the CSRF
middleware automatically only while no `start.ts` exists, so creating it means adding that
middleware explicitly — and exposes the origin as the environment variable
`KANSOKU_UI_PUBLIC_ORIGIN`, read inside the `createStart` callback.

Version display: the shell footer (EP-4) reads two Vite defines, `__APP_VERSION__` and
`__GIT_COMMIT__`, which are placeholders until this plan gives them real values in
`apps/web/vite.config.ts`: the version from `apps/web/package.json`, the commit from `git
rev-parse --short HEAD` or, when `KANSOKU_UI_GIT_COMMIT` is set (a Nix build has no `.git`),
from that variable — exactly the pattern in keiro-ui's `apps/console/vite.config.ts`.

Nix: `flake.nix` is seihou-managed and already declares `bun2nix` (a tool that converts
`bun.lock` into a Nix expression of fetchable packages) as an input; `nix/bun.nix` defines the
dev shell and the `bunProject.extraDevPackages` option; project additions go in
`flake.module.nix`, which `flake.nix` imports when present (`flake.module.nix.example` shows
the shape). The proven bun-to-Nix recipe is keiro-ui's (`/Users/shinzui/Keikaku/bokuno/keiro-ui/nix/`):
its `bun2nix.nix` patches bun2nix 2.1.2 to accept Bun's lockfile version 2 — in this
repository that same patch is the seihou module's `nix/bun2nix-package.nix`, enabled through
the module's `nix.bun2nix` option (`nix/bun2nix-module.nix` exposes it as `packages.bun2nix`
and adds it to the dev shell), so nothing is copied by hand; `console-deps.nix`
imports the generated `bun-deps.nix`, removes the workspace packages' own entries (bun2nix
emits lazy local entries for them), and calls `bun2nix.fetchBunDeps`; `console.nix` is a
`stdenvNoCC.mkDerivation` with `nativeBuildInputs = [ bun nodejs_22 bun2nix.hook ]`,
`bunInstallFlags = [ "--frozen-lockfile" "--linker=isolated" ]` (plus `--backend=symlink` on
Darwin), lifecycle scripts, patching, and checks disabled, and `bun run build` as the build
phase; a flake check regenerates `bun-deps.nix` and diffs it. `mori://shinzui/keiro-ui/okf/adrs/concepts/ADR-14`
records why: a hash-verified registry cache, a named filtered source, an explicit Git
revision as a real input, and `unknown` as the honest fallback for path flakes. Two
differences here: the artifact is `.output/` (a server plus assets), and the package's
runtime dependency is `nodejs_22`, so the package ships a wrapper `bin/kansoku-ui` that runs
`node $out/share/kansoku-ui/server/index.mjs`.

Images: this plan builds Linux images with **nix2container** (the user's directive of
2026-11-04), as keiro-ui and kansoku do, pinned to the revision both pin
(`github:nlewo/nix2container/e503eb81630a0c5d7ec244e08e0733650235d8f1`, v1.1.0). The `nix-bun-flake`
module declares that input from version 0.6.0, always locked and following the module's
nixpkgs, exactly as `nix-haskell-flake` 0.37.0 does, and its regenerated
`flake.module.nix.example` carries a commented, Linux-guarded `buildImage` block (output
`dockerImage`, a `nodejs_22` runtime layer, an application layer wrapping `packages.default`,
`User = "65532:65532"`, entrypoint `${app}/server/index.mjs`, no `copyToRoot`); 0.6.0 was released on 2026-11-04 at this initiative's request and this repository adopted it
the same day (`seihou update nix-bun-flake --json`, the first run through the module's
remote-fetch path: three managed files updated, no conflicts), so `flake.nix` already declares
the input and `flake.lock` carries its node. This plan keeps the example's `dockerImage` name so
the family's flakes agree. One pitfall the module's author reproduced binds this plan: a
project that hand-adds `nix2container` to `flake.nix` and then runs `seihou update` ends up
with the input declared twice (no conflict marker) and Nix fails with `attribute
'nix2container.inputs.nixpkgs.follows' already defined`, so the input is never added by hand; a newer module release is adopted through `seihou
update nix-bun-flake` only. nix2container builds an image description from Nix store
paths without producing a tarball: `buildLayer` makes one stable runtime layer from
`nodejs_22`, `buildImage` adds the application layer, and the result's `copyToDockerDaemon`,
`copyToPodman`, `copyToRegistry`, and `copyTo` apps (backed by its `skopeo-nix2container`)
move the image where it is needed. `pkgs.dockerTools` is not used. Images build only on
Linux; on macOS they are built inside a Linux builder (a remote builder or an Apple container)
and exported with `copyTo oci-archive:…`, as keiro-ui's ADR-14 describes. The worked example
is `/Users/shinzui/Keikaku/bokuno/keiro-ui/nix/container.nix`; the module's option state is
recorded in `.seihou/manifest.json` (`nix.bun2nix` is `true` since 2026-11-04).

Testing: Playwright specs live under `apps/web/e2e/<section>/`; Playwright's `webServer`
array (EP-1 and EP-3) starts the fake kansoku and the dev server. This plan adds a second
configuration, `apps/web/playwright.production.config.ts`, whose `webServer` entries start
the fake and `node .output/server/index.mjs`. The fake (`bun run fake`, `127.0.0.1:8090`)
accepts any token and logs the `Authorization` header it receives.

ADR context. EP-2 writes this repository's first ADR under `docs/adr/` (the credential
boundary); this plan adds one on packaging (see Plan of Work, M4). Cross-repository:
`mori://shinzui/kansoku/okf/adrs/concepts/ADR-3` (the token is an account credential and the
sole source of tenancy, which is why leaking it is the smoke's primary check),
`mori://shinzui/keiro-ui/okf/adrs/concepts/ADR-9` and `mori://shinzui/keiro-ui/okf/adrs/concepts/ADR-14`
as described above.


## Plan of Work

**M1 — Production build, start, and smoke.** In `apps/web/vite.config.ts`, add `nitro()` from
`nitro/vite` after `tanstackStart()` and before `viteReact()`, and the two defines with the
`gitCommit()` helper (environment override first, `git rev-parse` second, `"unknown"` last).
Add `apps/web/package.json` scripts `build: "vite build"` and `start: "node
.output/server/index.mjs"`, and root scripts `build` and `start` that filter to
`@kansoku-ui/web`. Confirm `.output/server/index.mjs` and `.output/public/assets/*` exist
after a build and that `.output/` is in `.gitignore`. Create `apps/web/src/start.ts` with `createStart` whose
`requestMiddleware` holds `createCsrfMiddleware({ filter: (ctx) => ctx.handlerType ===
"serverFn", origin })`, reading `process.env.KANSOKU_UI_PUBLIC_ORIGIN` inside the callback
and passing it as `origin` only when set. Add a startup self-check in
`apps/web/src/server/startup.ts`, invoked from the server entry's first request middleware:
call `loadConnections()` and, when it returns no connection or a malformed one, respond 503
with a plain text body naming the missing variable rather than serving a page that fails
later (per the production checklist's first item; the check runs once and caches its verdict
for the process). Write the production smoke `apps/web/e2e/production/smoke.spec.ts` with
`apps/web/playwright.production.config.ts`: `webServer` starts `bun run fake` and `node
apps/web/.output/server/index.mjs` with `PORT=3100`, `KANSOKU_BASE_URL=http://127.0.0.1:8090`,
and `KANSOKU_SERVICE_TOKEN=ksk_s_smoke_7f3a9c1e2b` (a harmless unique marker). The spec: loads
`/` and asserts the rail, the footer with version text matching `apps/web/package.json`'s
version, and the health dot in its "ready" state; opens `/explore`, creates a metric tab,
runs `events` for the last 7 days and asserts points render; records every request and
response through `page.on("request")`/`page.on("response")` and asserts that the token marker
appears in no URL, header, or response body; and `grep`s `.output/public/` for the marker in
a Node test step (`apps/web/e2e/production/no-secret-in-bundle.spec.ts`). Add the root script
`test:e2e:production`.

**M2 — Nix package.** Create `nix/bun2nix.nix` (the lockfile-version patch, copied from
keiro-ui with its comment), `nix/app-deps.nix` (workspace-entry removal and `fetchBunDeps`),
`nix/app-source.nix` (a `lib.fileset` source containing `package.json`, `bun.lock`,
`bunfig.toml` if present, `tsconfig.base.json`, `apps/web`, `packages/*`, and nothing from
`docs/`, `nix/`, or `.seihou/`), and `nix/app.nix`: a `stdenvNoCC.mkDerivation` named
`kansoku-ui` with version from `apps/web/package.json`, the bun2nix hook, `KANSOKU_UI_GIT_COMMIT
= gitCommit`, build phase `bun run build`, and an install phase that copies
`apps/web/.output` to `$out/share/kansoku-ui` and writes `$out/bin/kansoku-ui` as a shell
script running `exec ${nodejs_22}/bin/node $out/share/kansoku-ui/server/index.mjs "$@"`.
Generate `bun-deps.nix` at the repository root with `bun2nix --lock-file bun.lock
--output-file bun-deps.nix` and commit it. Extend `flake.module.nix` (EP-1 created it with `nodejs_22` in `bunProject.extraDevPackages`;
`packages.bun2nix` is already in the dev shell through `nix/bun2nix-module.nix`): bind
`bun2nix = config.packages.bun2nix` in `perSystem`, define `packages.kansoku-ui` (also
`default`), `apps.kansoku-ui`, and `checks.bun-deps` (regenerate and `diff`). If
`nix/bun2nix-module.nix` is missing, enable the option first with `seihou run nix-bun-flake
--var nix.bun2nix=true` after `--dry-run --diff` shows no conflicts. The
`gitCommit` input is `inputs.self.rev or inputs.self.dirtyRev or "unknown"`.

**M3 — Container image.** The module update to 0.6.0 was applied on 2026-11-04, so
`flake.nix` already declares the `nix2container` input, `flake.lock` has its node, and
`flake.module.nix.example` carries the commented image block; confirm with `grep -n
nix2container flake.nix flake.lock`. Never add the input by hand (see Context for the
duplicate-declaration failure); if `seihou outdated` offers a newer module, adopt it with
`seihou update nix-bun-flake` (`--dry-run` first; pass `--json` when running
non-interactively, because the interactive confirmation cancels without a terminal). Copy the
example's commented block
into `flake.module.nix` and adapt it: wrap `config.packages.kansoku-ui` instead of
`packages.default`, point the entrypoint at `${app}/share/kansoku-ui/server/index.mjs`
(where M2's package installs `.output`), keep `runtimeLayer = nix2container.buildLayer {
deps = [ nodejs_22 ]; }` and `User = "65532:65532"`, and add `ExposedPorts."3000/tcp" = {
}` and `Env = [ "PORT=3000" "NODE_ENV=production" ]`. The example has no `copyToRoot` and
none is needed by default: Node ships its own CA roots and the server writes nothing; add a
root only for a private CA (`NODE_EXTRA_CA_CERTS`) or a writable `/tmp` if a dependency turns
out to need one. Move the block into `nix/container.nix` (called from `flake.module.nix` with
`nix2container = inputs.nix2container.packages.${system}.nix2container`) if it grows past a
screen; keep `packages.dockerImage` under `lib.optionalAttrs pkgs.stdenv.hostPlatform.isLinux`. nix2container
produces a JSON image description, not a tarball, so loading is `nix run
.#dockerImage.copyToDockerDaemon` (or `.copyToPodman`, `.copyToRegistry docker://…`, or `.copyTo
oci-archive:kansoku-ui.tar` for an archive), followed by `docker run -e KANSOKU_BASE_URL=...
-e KANSOKU_SERVICE_TOKEN=... -p 3000:3000 kansoku-ui:dev`. Run the production smoke against
the container
by pointing `playwright.production.config.ts` at an already-running server through
`PLAYWRIGHT_BASE_URL` (the config skips its own `webServer` for the app when the variable is
set; the fake must then be reachable from the container, so run the fake on `0.0.0.0` and
pass the host address as `KANSOKU_BASE_URL`).

**M4 — Deployment guide, recipes, and the final gate.** Write `docs/user/deployment.md`:
what the application is and what it needs (Node 22 or the image; network access to
kansoku's base URL; one service token per connection), how to build and run from source, the
environment variables with examples (a `KANSOKU_CONNECTIONS` JSON array with two
connections; `KANSOKU_CONNECTIONS_FILE`; the single-connection pair; `PORT`;
`KANSOKU_UI_PUBLIC_ORIGIN`), the health endpoints an orchestrator can probe (the Start server
answers `/` with 200 once configured and 503 with a reason when connections are missing; add a
plain server route `apps/web/src/routes/healthz.ts` returning `{"status":"ok"}` so probes
need no HTML), the Nix package and image commands, what the smoke proves, and the explicit
statement that the application performs no authentication and must sit behind the operator's
gateway. Add justfile recipes `build`, `start`, `package` (`nix build .#kansoku-ui`), `image` (`nix build .#dockerImage`), `image-load` (`nix run .#dockerImage.copyToDockerDaemon`), and
`smoke-production` (`bun run build && bun run
test:e2e:production`). Write the packaging ADR in `docs/adr/` with `okf id next` (title: "A Node server package and nix2container image built from the frozen Bun lockfile",
covering the Decision Log entries above), and validate the bundle as `agents/skills/exec-plan/ADR.md` requires. Run the
smoke over the complete application, paste the summary into Outcomes & Retrospective, check
off the MasterPlan's "Production smoke" gate, and set this plan's registry status to Complete.


## Concrete Steps

All commands run from the repository root inside `nix develop` unless stated.

Build and start (M1):

```bash
bun run build
ls apps/web/.output/server/index.mjs apps/web/.output/public
```

```text
apps/web/.output/server/index.mjs
apps/web/.output/public:
assets  favicon.ico
```

```bash
PORT=3100 KANSOKU_BASE_URL=http://127.0.0.1:8090 KANSOKU_SERVICE_TOKEN=ksk_s_smoke_7f3a9c1e2b bun run start
```

```text
Listening on http://[::]:3100
```

Missing configuration must fail loudly:

```bash
PORT=3101 bun run start &
sleep 1 && curl -s -o /dev/null -w '%{http_code}\n' http://localhost:3101/
```

```text
503
```

Production smoke (M1), with nothing else listening on 8090 or 3100:

```bash
bun run test:e2e:production
```

```text
Running 3 tests using 1 worker
  ✓ production/smoke.spec.ts shell, footer version, health dot
  ✓ production/smoke.spec.ts metric tab renders points, no token in traffic
  ✓ production/no-secret-in-bundle.spec.ts marker absent from .output/public
  3 passed
```

Nix package (M2):

```bash
bun2nix --lock-file bun.lock --output-file bun-deps.nix
nix build .#kansoku-ui
ls result/bin result/share/kansoku-ui
nix flake check
```

```text
kansoku-ui
public  server
```

```bash
PORT=3100 KANSOKU_BASE_URL=http://127.0.0.1:8090 KANSOKU_SERVICE_TOKEN=ksk_s_smoke_7f3a9c1e2b ./result/bin/kansoku-ui
```

The footer shows the version from `apps/web/package.json` and the flake's commit (or
`unknown` for a dirty path flake, which is expected).

Container image (M3, Linux):

```bash
nix build .#dockerImage
nix run .#dockerImage.copyToDockerDaemon
docker run --rm -p 3000:3000 \
  -e KANSOKU_BASE_URL=http://host.docker.internal:8090 \
  -e KANSOKU_SERVICE_TOKEN=ksk_s_smoke_7f3a9c1e2b kansoku-ui:dev
```

```text
Listening on http://[::]:3000
```

```bash
docker run --rm kansoku-ui:dev id
```

```text
uid=65532 gid=65532
```

Then, with the fake running on `0.0.0.0:8090`:

```bash
PLAYWRIGHT_BASE_URL=http://localhost:3000 bun run test:e2e:production
```

ADR and recipes (M4):

```bash
okf id next docs/adr --profile docs/adr/profile.dhall ADR
okf validate docs/adr --strict --profile docs/adr/profile.dhall --profile-enforce --log-enforce
just --list
```

```text
ADR-2
...
    build              # Production build (.output)
        image              # Linux container image via nix2container
    image-load         # Load the image into the local Docker daemon
    package            # Nix package
    smoke-production   # Build and run the production Playwright smoke
    start              # Run the built server
```

(The ADR number printed depends on how many records exist by then; use what `okf id next`
prints.)


## Validation and Acceptance

**M1.** After `bun run build`, `.output/server/index.mjs` and `.output/public/` exist and
`git status` shows them ignored. `PORT=3100 bun run start` with the fake's connection serves
`/` with HTTP 200 whose HTML contains the shell and the version string from
`apps/web/package.json`; without any connection variable it answers 503 with a body naming
`KANSOKU_CONNECTIONS`. `bun run test:e2e:production` passes its three tests; deliberately
adding `console.log(process.env.KANSOKU_SERVICE_TOKEN)` to a server function's return value
makes the "no token in traffic" test fail (do this once, observe, revert). With
`KANSOKU_UI_PUBLIC_ORIGIN=https://example.test` set, a server-function request whose `Origin`
is `http://localhost:3100` is rejected and one whose `Origin` is `https://example.test` is
accepted (`curl` with `-H Origin:`).

**M2.** `nix build .#kansoku-ui` succeeds offline after the first fetch (`--offline` on a
second run); `./result/bin/kansoku-ui` behaves exactly like `bun run start`; `nix flake
check` passes and fails when `bun-deps.nix` is stale (edit a version in `bun.lock`'s copy
under a scratch directory to prove it, or simply delete one line of `bun-deps.nix`, run the
check, observe the diff, restore).

**M3.** On Linux, `nix build .#dockerImage` succeeds and `nix run .#dockerImage.copyToDockerDaemon`
loads `kansoku-ui:dev`; the container runs as uid 65532,
listens on 3000, and the production smoke passes against it with `PLAYWRIGHT_BASE_URL`.
On macOS, record in Surprises & Discoveries how the Linux build was obtained (remote builder
or Apple container) and that the smoke ran against the loaded image.

**M4.** `docs/user/deployment.md` exists and an operator following it from a fresh clone
reaches a running server with the fake connection in under ten minutes; the five justfile
recipes run; `curl -s http://localhost:3100/healthz` returns `{"status":"ok"}`; the ADR
validates strictly; the MasterPlan's "Production smoke" gate is checked and this plan's
registry row is Complete. Required acceptance for the gate is the smoke over the complete
application: all screen plans (EP-6 to EP-9) are Complete and the smoke's explorer step runs
against their real components, not placeholders.

Proposed, not required: a size budget check on `.output/public/assets` and a Lighthouse run
against the production server.


## Idempotence and Recovery

Builds are repeatable; `rm -rf apps/web/.output` resets them. `bun-deps.nix` is a generated
file: regenerate it whenever `bun.lock` changes, and let `nix flake check` catch drift. If
`nix build` fails fetching a package, the cause is almost always a stale `bun-deps.nix` or a
lockfile entry bun2nix cannot decode; compare against keiro-ui's `nix/bun2nix.nix` patch and
record the failure in the friction log. If the production server starts but every page is
503, the connection variables are missing or malformed; the body names the variable. If the
smoke's traffic check fails, search the failing response for the marker to find which server
function or loader serialized it; the fix is to return a `ConnectionSummary`, never a
connection. The container runs read-only; the server writes nothing, so no volume is needed.


## Interfaces and Dependencies

Parent-declared prerequisites: EP-1
(`docs/plans/1-scaffold-the-workspace-design-system-and-application-skeleton.md`) Complete
for the workspace, Vite configuration, Playwright wiring, and the Nix dev shell; EP-4
(`docs/plans/4-build-the-application-shell-with-rail-right-sidebar-footer-sheet-and-tabs.md`)
Complete for the shell and footer the smoke asserts. Soft dependencies: EP-6, EP-7, EP-8, and
EP-9; the smoke's explorer step requires EP-6, and the final gate requires all four Complete.
EP-2's `loadConnections()` in `@kansoku-ui/api/server` is consumed, not changed;
`apps/web/src/start.ts` is created by this plan.

Interfaces this plan fixes for operators: the environment variables `KANSOKU_CONNECTIONS`,
`KANSOKU_CONNECTIONS_FILE`, `KANSOKU_BASE_URL`, `KANSOKU_SERVICE_TOKEN`, `PORT`,
`KANSOKU_UI_PUBLIC_ORIGIN`, and `KANSOKU_UI_GIT_COMMIT` (build-time only); the route
`/healthz`; the package output layout `share/kansoku-ui/{server,public}` and `bin/kansoku-ui`;
the image's user, port, and entrypoint.

Libraries and tools whose choice matters: `nitro` (the `3.0.x` prerelease line pinned by
EP-1) and its `nitro/vite` plugin; `@tanstack/react-start` 1.169.4; the seihou module's `packages.bun2nix` (bun2nix 2.1.2 with the
lockfile-version-2 patch); `nodejs_22` from nixpkgs; `nix2container` at revision
`e503eb81630a0c5d7ec244e08e0733650235d8f1` (v1.1.0), declared by `nix-bun-flake` 0.6.0 or
later, with its `skopeo-nix2container` for copying; `@playwright/test` 1.64.1 for the smoke;
`okf` for the ADR bundle.
