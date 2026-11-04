---
id: 1
slug: build-the-kansoku-analytics-ui
title: "Build the kansoku analytics UI"
kind: master-plan
created_at: 2026-11-04T14:37:41Z
intention: "intention_01m6kfkc2ze57b93nqz2cw1zv1"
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
      at: 2026-11-04T16:22:27Z
      mode: "implement"
      note: "Implemented through EP-3: API layer, fake kansoku, credential boundary check"
---

# Build the kansoku analytics UI

This MasterPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.


## Vision & Scope

**Kansoku** (観測, "observation") is a first-party, self-hosted, ClickHouse-native analytics
service that lives in the sibling repository `mori://shinzui/kansoku` (checked out at
`../kansoku` relative to this repository). It accepts browser and backend events, stores them
in ClickHouse, and serves account-scoped analytics through a typed HTTP API: sixteen builtin
metric routes under `GET /metrics/*` (events, page views, acquisition, sessions, users,
stickiness, lifecycle, retention, funnel, paths, feature adoption, signup conversion, revenue,
organizations, and three experiment routes), ad-hoc and saved **custom metric definitions**
(`/metrics/custom`, `/metric-definitions`), saved **cohorts** with behavioural or static
membership (`/cohorts`), a versioned **event schema catalog** (`GET /v1/schemas`), health
probes, and an OpenAPI document (`../kansoku/docs/api/openapi.json`). Every metric route takes
the same query contract (a half-open UTC date range, an optional time grain, up to two
`groupBy` dimensions, repeatable JSON filters) and returns the same shape: a complete list of
`{bucket, group, value}` points, capped at 10,000, or an RFC 9457 problem document. Kansoku's
own README states that "a built-in dashboard UI … remain[s] outside the shipped surface".
This initiative builds that UI, in this repository, as a separate deployable.

When this MasterPlan is complete, this repository holds a bun workspace with a React 19 +
TypeScript application built on **TanStack Start** (the full-stack framework over TanStack
Router) at `apps/web`, a repository-owned component package `packages/ui` generated from
**shadcn/ui's React Aria base**, a chart package `packages/charts` built on **TanStack
Charts**, a typed API package `packages/api`, and a test-support package `packages/testing`
that includes a **fake kansoku server**. A developer runs `bun run dev` and gets the
application at `http://localhost:3000` talking either to a local kansoku (port 8080) or to
the fake (port 8090); an operator deploys the production build as a Node server — directly or as a Linux container
image built with nix2container — whose environment holds one or more named kansoku
**connections** (base URL plus service token).
In the browser, an analyst gets:

- An **application shell** with a narrow left **rail** (one icon per section), a
  **collapsible right sidebar** that holds the active page's configuration panel (the query
  builder and chart options of an exploration, in the manner of Hex's chart editor), a
  **sticky bottom footer** showing the active connection, kansoku health, the last refresh
  time with a refresh control, the theme toggle, and the application version, and a
  **right sheet** — an overlay panel any page can open to inspect a detail (a data point, a
  cohort, a saved definition, an error) without leaving the page, with the open sheet
  recorded in the URL.
- A **tab workspace**: every analysis opens in a tab; tabs persist across reloads, can be
  renamed, reordered, duplicated, and closed, and two tabs can be shown side by side, so an
  analyst can look at several charts at once. The active tab's full state is mirrored into
  the URL so a copied address reproduces it.
- A **metric explorer** for the time-series and grouped routes: pick a metric, a date range
  and grain, one or two grouping dimensions (builtin, event property, user trait, organization
  trait, or cohort membership), typed filters (AND groups of OR terms, as kansoku defines
  them), and route-specific options; see the answer as a chart or a table; switch chart
  kinds; brush a time range to narrow the query; toggle series; compare with the previous
  period; open any point in the sheet and turn it into a filter; export CSV, SVG, or PNG.
- **Behavioural analyses** with their own builders and chart forms: funnels (sequential,
  strict, any-order; uniques or totals; time to convert), retention (cohort-by-offset matrix
  and curves), paths and page flows (a flow diagram), and experiments (exposures over time,
  conversion per variant, post-exposure funnels).
- **Saved resources**: list, create, edit, and delete cohorts (behavioural conditions and
  static member uploads) and custom metric definitions (simple and ratio), preview cohort
  size and members, and use them from the explorer.
- An **overview** page with headline numbers and sparklines for the active connection, and an
  **event catalog** browser over the schema registry that also feeds every event and property
  picker.

The user's directives fixing the technology are: **shadcn/ui on the React Aria base**
(shadcn's official `aria` base, built on `react-aria-components`), **TanStack Start**,
**TanStack Charts**, **TanStack Table**, **TanStack Form** where a form is non-trivial,
**Paper Mono** as the typeface, the shell layout above, and tabs. The stack mirrors the
sibling console `mori://shinzui/keiro-ui` wherever the two agree, so the family's frontends
stay on one toolchain. The chart catalog takes its inspiration from Hex's exploratory
analysis (column and bar, grouped, stacked and 100 % stacked; line and area; histogram;
scatter; pie; faceting; brush selection; click-to-filter; top-N with an "other" bucket;
reference lines; data labels) restricted to what kansoku's aggregate API can answer.

Explicitly excluded from this initiative: user authentication and authorization inside the
UI (the application is deployed behind the operator's authenticated gateway, and kansoku
credentials are deployment configuration, never user input); persisted dashboards or saved
charts beyond the browser (kansoku has no saved-chart API — a candidate improvement request
to `mori://shinzui/kansoku`, filed from EP-6 if the need is confirmed, never worked around
with a second store); every administrative operation (credential issuance, erasure,
retention, replay, and ingest diagnostics belong to kansoku's administrative executable);
statistical significance for experiments (kansoku deliberately does not compute it); any
SQL, ClickHouse, or lakehouse access (kansoku's `docs/masterplans/6-…` DuckLake work is a
separate consumer path); chart kinds the aggregate API cannot feed (histograms and box plots
of raw observations, scatter plots of two metrics, maps); a command palette (not requested;
the shell leaves room for one); and changing or adding any kansoku endpoint — gaps become
improvement requests in kansoku's `docs/improvement-requests` bundle, filed from the child
plan that found them.


## Decomposition Strategy

The decomposition groups work by functional concern and follows the dependency shape the
technology imposes: a workspace and component package every screen uses, a data layer that
is the only thing that ever talks to kansoku, a fake server so screens can be built and
tested without ClickHouse, a shell and a chart library that every analysis composes, then
the analyses themselves, then packaging.

**Phase 1 — foundation (EP-1, EP-2, EP-3).** The workspace, `packages/ui`, the Start
application skeleton, and the repository's knowledge bundles (`docs/adr`, `docs/friction-log`, and the packages and bundles in the owner's `mori.dhall`)
are built once (EP-1). The API layer (EP-2) is the one
place where kansoku's wire contract becomes TypeScript: zod schemas for every response, a
typed client, the metric query model that the explorer and the behavioural analyses both
serialize, the server-side connection registry, and the Start server functions through which
the browser asks for data. Kansoku's metrics routes are not CORS-enabled (kansoku ADR-1
scopes CORS to `/v1/*` only) and a service token must never reach a browser, so the Start
server is the only caller of kansoku; this is the initiative's central architectural
decision and EP-2 owns it. The fake kansoku server and recorded fixtures (EP-3) are a
separate plan because they are mostly a contract exercise (speaking kansoku's API from
synthetic data) and because every later test suite consumes them; running real kansoku needs
PostgreSQL, ClickHouse 26.8.28.14 on arm64 macOS, and a migration ceremony, which no CI job
will do.

**Phase 2 — shell and charts (EP-4, EP-5).** The shell (EP-4) owns the layout the user
specified, the route tree conventions, the tab workspace with its kind registry, the right
sidebar and right sheet contracts, the footer, link builders, and formatting helpers, so that
each analysis plan drops components into a finished frame. The chart library (EP-5) owns the
mapping from kansoku's `MetricResult` to TanStack Charts definitions for every chart kind,
the theme bridge from shadcn's tokens to TanStack Charts' palette variables, interactions
(tooltip, legend toggling, brushing, point selection, facets), export, and the empty, error,
and limit states. The two are independent and can proceed in parallel once EP-1 and EP-2's
first milestone (wire types) exist.

**Phase 3 — analyses (EP-6, EP-7, EP-8, EP-9).** Screens are grouped by the question an
analyst asks, not by endpoint. The metric explorer (EP-6) covers every route that returns a
bucketed or grouped series with the common query contract, and owns the shared query
controls (date range, dimension picker, filter editor, event picker) that the other screen
plans reuse. The behavioural analyses (EP-7) have distinct builders and chart forms —
funnel steps, retention matrices, flow diagrams, variant comparisons — and depend on EP-6
for the shared controls. Saved resources (EP-8) are the only mutating screens and own the
TanStack Form editors. The overview and event catalog (EP-9) compose headline queries from
EP-2 and charts from EP-5 and is the natural integration gate for the read-only product.
Completing Phase 3 against the fake server and once against a real kansoku is the
**release gate** for a usable product.

**Phase 4 — packaging (EP-10).** The production Node server build, runtime configuration of
connections, the Nix package, a container image built with nix2container, and the production
smoke test have their own observable acceptance and come last.

Alternatives considered and rejected: calling kansoku directly from the browser (impossible
for metrics without CORS and unacceptable for tokens; a static bundle behind a reverse proxy
that injects the token would move the credential boundary out of the repository, whereas
Start's server functions keep it in-repo and typed); generating the client with the sibling
`mori://shinzui/kansoku-ts-client` (it is still a seeded template around a `Widgets`
example, and its Orval pipeline accepts only `application/json` responses — kansoku's errors
are `application/problem+json` and its success media carries `;charset=utf-8` — so the
spec fails generation; EP-2 hand-writes a thin typed client over a surface of thirty-five
uniform operations and records an improvement request against `kansoku-ts-client`); one plan
per chart kind or per metric route (a dozen plans whose boundaries are the API's route list,
not analyst outcomes); merging the fake server into EP-2 (EP-2 would then own both sides of
the contract it is supposed to prove, and the fake has value to other kansoku consumers);
and a left sidebar beside the rail as in keiro-ui (not requested — the rail navigates, the
right sidebar configures; see the Decision Log).

**ADR context.** This repository has no `docs/adr/` yet; EP-1 bootstraps the bundle with
the shared `documentation.architectureDecisions` profile, and the first records are written
by EP-2 (credential boundary), EP-4 (shell and tab contracts), and EP-5 (chart contract).
Relevant cross-repository decisions, cited by their canonical Mori handles:

- `mori://shinzui/kansoku/okf/adrs/concepts/ADR-1` — SDK-grade ingest contract boundaries:
  CORS applies to `/v1/*` only; the metrics surface is not CORS-opened. This forces the
  server-side data layer.
- `mori://shinzui/kansoku/okf/adrs/concepts/ADR-3` — API-key authentication and
  account-scoped analytics: service tokens (`ksk_s_…`) read metrics via `Authorization:
  Bearer` or `X-Api-Key`; write keys get 403 on metrics; the credential is the sole source
  of tenancy. The UI's connection is therefore an account.
- `mori://shinzui/kansoku/okf/adrs/concepts/ADR-8` — RFC 9457 problem details: every
  failure is `application/problem+json` with `type`, `title`, `status`, `detail`, `code`,
  `retryable`. EP-2 normalizes exactly this shape.
- `mori://shinzui/kansoku/okf/adrs/concepts/ADR-9` — bounded complete aggregate responses:
  at most 366 days, 10,000 points, complete-or-error; permanent 400s carry stable codes such
  as `metric_result_too_large` and `query_resource_limit`. The explorer must pre-validate
  bounds and render these codes as guidance, never as retries.
- `mori://shinzui/kansoku/okf/adrs/concepts/ADR-11` — initial release analytics contracts:
  group keys keep dimension namespaces and nullable values; missing is distinct from empty
  string; immature retention offsets are omitted, not zero. Chart transforms must preserve
  these distinctions.
- `mori://shinzui/kansoku/okf/adrs/concepts/ADR-19` — saved query-time cohorts and static
  membership; `mori://shinzui/kansoku/okf/adrs/concepts/ADR-20` — custom metric definitions
  and bounded OR filters; `mori://shinzui/kansoku/okf/adrs/concepts/ADR-21` — organization
  aggregation. These fix the editors' shapes in EP-8 and the filter grammar in EP-6.
- `mori://shinzui/keiro-ui/okf/adrs/concepts/ADR-8` — shadcn/ui on the React Aria base is
  the sibling console's component library, with Paper Mono as the single typeface. This
  initiative adopts the same choice and the same `aria-nova` style; keiro-ui's `packages/ui`
  (at `/Users/shinzui/Keikaku/bokuno/keiro-ui/packages/ui`) is the worked example.
- `mori://shinzui/keiro-ui/okf/adrs/concepts/ADR-5` (no backend-for-frontend) and
  `mori://shinzui/keiro-ui/okf/adrs/concepts/ADR-9` (a static bundle in front of surfaces)
  are decisions this initiative deliberately does **not** inherit: kansoku's CORS posture
  and credential model require a server, so the Start server is the backend-for-frontend
  and the deployable is a Node process, not a static bundle. Record the divergence in this
  repository's first ADR (EP-2).


## Exec-Plan Registry

| # | Title | Path | Hard Deps | Soft Deps | Status |
|---|-------|------|-----------|-----------|--------|
| 1 | Scaffold the workspace, design system, and application skeleton | docs/plans/1-scaffold-the-workspace-design-system-and-application-skeleton.md | None | None | Complete |
| 2 | Build the server-side kansoku connection and typed API layer | docs/plans/2-build-the-server-side-kansoku-connection-and-typed-api-layer.md | EP-1 | EP-3 | Complete |
| 3 | Provide a fake kansoku server and recorded fixtures for development and tests | docs/plans/3-provide-a-fake-kansoku-server-and-recorded-fixtures-for-development-and-tests.md | EP-1 | EP-2 M1 | Complete |
| 4 | Build the application shell with rail, right sidebar, footer, sheet, and tabs | docs/plans/4-build-the-application-shell-with-rail-right-sidebar-footer-sheet-and-tabs.md | EP-1 | EP-2 | Complete |
| 5 | Build the chart library on TanStack Charts | docs/plans/5-build-the-chart-library-on-tanstack-charts.md | EP-1, EP-2 M1 | EP-3 | Complete |
| 6 | Build the metric explorer for time-series and grouped metrics | docs/plans/6-build-the-metric-explorer-for-time-series-and-grouped-metrics.md | EP-2, EP-3, EP-4, EP-5 | EP-8 | Complete |
| 7 | Build the behavioural analyses: funnels, retention, paths, and experiments | docs/plans/7-build-the-behavioural-analyses-funnels-retention-paths-and-experiments.md | EP-6 | None | Complete |
| 8 | Manage saved cohorts and custom metric definitions | docs/plans/8-manage-saved-cohorts-and-custom-metric-definitions.md | EP-6 | None | Complete |
| 9 | Build the overview page and event catalog | docs/plans/9-build-the-overview-page-and-event-catalog.md | EP-2, EP-3, EP-4, EP-5 | EP-6 | Complete |
| 10 | Package the application for deployment | docs/plans/10-package-the-application-for-deployment.md | EP-1, EP-4 | EP-6, EP-7, EP-8, EP-9 | Complete |

Status values: Not Started, In Progress, Complete, Cancelled.
Hard Deps and Soft Deps reference other rows by their # prefix (e.g., EP-1, EP-3).
A whole-child hard dependency requires that child to be Complete. **EP-2 M1** is EP-2's
first milestone: the wire schemas and types under `packages/api/src/wire/` and the
`MetricQuery` model under `packages/api/src/query/` (including `filterGroupToGrammar` and
`parseFilterGrammar` in `packages/api/src/query/filters.ts`), accepted when `bun run test` passes
their parsing tests against the documented examples. EP-3 and EP-5 need only those types,
not EP-2's server functions.


## Dependency Graph

EP-1 comes first and alone: it creates the workspace, the package manifests every other plan
adds code to, `packages/ui`, the Start application skeleton, and the knowledge bundles. No
other plan creates configuration.

EP-2, EP-3, EP-4, and EP-5 can then proceed in parallel. EP-2 needs EP-1's `packages/api`
manifest and the Start application in which to define server functions. EP-3 needs EP-1's
`packages/testing` manifest; it benefits from EP-2 M1's wire schemas to validate its own
output, but can start from kansoku's `openapi.json` and reconcile. EP-4 needs EP-1's
`packages/ui` components and `apps/web` skeleton; its footer's connection switcher and
health dot consume EP-2's `listConnections` and `getHealth` server functions, and EP-4 stubs
them locally until EP-2 lands, exactly as keiro-ui's shell plan did for its client core. EP-5
needs EP-1's theme tokens and EP-2 M1's `MetricResult` type; it renders EP-3's fixtures when
they exist and hand-written fixtures otherwise.

EP-6 is the first screen and requires EP-2 (server functions and the query model), EP-3
(the fake server its Playwright suite runs against), EP-4 (the shell, the tab workspace, the
right sidebar), and EP-5 (charts). It owns the shared query controls, so EP-7 and EP-8 are
hard-dependent on it and may then proceed in parallel; EP-8's cohort picker is used by EP-6's
filter editor, but EP-6 consumes cohorts through EP-2's list query and does not need EP-8's
screens (soft dependency). EP-9 needs the same foundation as EP-6 and can proceed in parallel
with it; it links into the explorer when EP-6 exists (soft dependency).

EP-10 needs EP-1's build setup and EP-4's shell for a meaningful production smoke; the smoke
grows to cover each screen plan as it lands (soft dependencies), and the initiative's final
gate is the production smoke over the complete application.

A simple child-by-child order that respects every hard dependency: EP-1, EP-2, EP-3, EP-4,
EP-5, EP-6, EP-9, EP-7, EP-8, EP-10. Two cross-plan checks are scheduled early rather than
at the end (see Integration Points): the credential boundary check between EP-2 and EP-3,
and the result-to-chart contract check between EP-3 and EP-5.


## Integration Points

**Workspace layout and package names** (owner EP-1; consumers: all). The bun workspace
(root `package.json` `workspaces: ["apps/*", "packages/*"]`, `bun.lock`) has these members
and published names: `apps/web` (`@kansoku-ui/web`, the TanStack Start application),
`packages/ui` (`@kansoku-ui/ui`: the shadcn-generated React Aria components, Paper Mono,
theme tokens, `globals.css`), `packages/api` (`@kansoku-ui/api`: wire schemas, typed client,
query model, errors, limits; its server-only entry `@kansoku-ui/api/server` holds the
connection registry), `packages/charts` (`@kansoku-ui/charts`, owner EP-5), and
`packages/testing` (`@kansoku-ui/testing`: fixtures and the fake kansoku server, owner
EP-3). EP-1 creates every directory with a package manifest so later plans add code, not
configuration. Root scripts are `bun run dev` (Start dev server on port 3000), `bun run
build`, `bun run start` (the built Node server), `bun run check` (typecheck + lint +
format check), `bun run test` (vitest — always through `bun run`, since a bare `bun test`
starts bun's own runner), `bun run test:e2e` (Playwright, which starts the fake server and
the app itself), and `bun run fake` (the fake kansoku on port 8090); the `justfile` mirrors
them. Tooling: TypeScript 7, oxlint, oxfmt, Vite 8, React 19, Tailwind 4, Playwright, bun
1.4.2 as package manager and script runner; vitest and Playwright execute on Node 22, which
the Nix dev shell provides beside bun (EP-1 adds `nodejs_22` through
`bunProject.extraDevPackages` in `flake.module.nix`, the unmanaged hook the seihou module
reserves). The seihou `nix-bun-flake` module's `nix.bun2nix` option is enabled (2026-11-04), so
`nix/bun2nix-module.nix` exposes the lockfile-v2-patched `packages.bun2nix` in the dev shell for
EP-10's Nix package; `nix-bun-flake` 0.6.0 (released 2026-11-04 at this initiative's request and adopted the same
day) declares `nix2container` as an always-locked input (`github:nlewo/nix2container/e503eb81630a0c5d7ec244e08e0733650235d8f1`,
v1.1.0, the revision kansoku and keiro-ui share) with a Linux-guarded `dockerImage` example in
`flake.module.nix.example`; `flake.nix` already carries the input, and EP-10 never adds it by hand, because a module
update would then declare it twice. TanStack Start's documentation warns that `verbatimModuleSyntax` can leak server
code into client bundles; the seihou-managed root `tsconfig.json` enables it, so EP-1 moves
the shared options into `tsconfig.base.json`, keeps `verbatimModuleSyntax` on for packages,
and turns it off in `apps/web/tsconfig.json`.

**Toolchain pins** (fixed by EP-1; every plan uses the same versions). The user's global
`~/.bunfig.toml` sets `minimumReleaseAge = 604800`, so `bun install` refuses any release
younger than seven days. Pins are therefore the newest release at least seven days old on the
day EP-1 runs; as of 2026-11-04 those are `@tanstack/react-start` 1.169.4,
`@tanstack/react-router` 1.170.46, `@tanstack/react-router-ssr-query` 1.167.3,
`@tanstack/react-router-devtools` 1.167.2, `@tanstack/react-query` 5.105.0,
`@tanstack/charts` 1.1.0 (1.2.1 was published 2026-11-02 and clears the gate on
2026-11-09; EP-5 pins the newest 1.x that clears the gate on its day and reads the
release-source docs at that tag), `@tanstack/react-table` 9.3.1, `@tanstack/react-form`
1.33.5 (the registry also carries an unrelated ancient `4.0.2` from 2023; never pin it),
`react` and `react-dom` 19.3.1, `react-aria-components` 1.22.1, `@internationalized/date`
3.12.4, `shadcn` 4.23.0 (the CLI; invoked as `bunx shadcn@4.23.0` because `@latest` may be
younger than the gate), `tailwindcss` and `@tailwindcss/vite` 4.3.3, `tw-animate-css` 1.4.0,
`vite` 8.3.5, `@vitejs/plugin-react` 6.1.2, `vitest` 5.0.5, `jsdom` 30.1.3,
`@testing-library/react` 16.3.3, `@playwright/test` 1.64.1, `typescript` 7.0.2, `oxlint`
1.90.0, `oxfmt` 0.75.0, `lucide-react` 1.63.0, `zod` 4.6.7, `cn` 0.5.0,
`class-variance-authority` 0.7.1, `sonner` 2.0.8, `react-resizable-panels` 4.15.1, `msw`
3.0.3. `nitro` comes from the 3.0 prerelease line Start's own examples use (`^3.0.260311-beta`
in the corpus's `examples/react/start-basic`); EP-1 pins the newest such prerelease that
clears the gate and verifies that `bun run build` emits `.output/server/index.mjs`.
`@types/node` matches the dev shell's Node major. Where the local Mori corpora lag these
versions (TanStack Router at 1.170.41, Start at 1.168.60, Charts at 1.2.0, shadcn at
2026-10-08), read the local docs for API shape and the registry for the exact pin.

**The UI import boundary** (owner EP-1; consumers: EP-4..EP-9). Screens, the shell, and
`packages/charts` import UI primitives only from `@kansoku-ui/ui/components/<name>`;
`react-aria-components` is a dependency of `packages/ui` alone. A plan that needs a primitive
not yet present runs `bunx shadcn@4.23.0 add <name>` inside `packages/ui` (its
`components.json` selects the `aria-nova` style and the `neutral` base colour) and commits
the generated source. The aria base registry in the local shadcn corpus
(`/Users/shinzui/Keikaku/hub/ui-libraries/shadcn-ui-project/ui/apps/v4/registry/bases/aria/ui`)
ships, among others: `sidebar`, `sheet`, `tabs`, `resizable`, `table`, `command`, `calendar`,
`combobox`, `select`, `field`, `input-group`, `kbd`, `tooltip`, `popover`, `dialog`,
`alert-dialog`, `sonner`, `skeleton`, `empty`, `badge`, `toggle-group`, `scroll-area`,
`breadcrumb`, `pagination`, `slider`, `progress`, `spinner`. It has no `data-table` item
(lists are composed per shadcn's data-table recipe over `@tanstack/react-table`) and its
`chart` item wraps Recharts, which this initiative does not use — EP-5 is the chart layer.
Facts keiro-ui established that carry over: shadcn 4.x components import `cn` from the `cn`
package; the stylesheet imports `shadcn/tailwind.css` and `tw-animate-css`; the generated
`sonner` wrapper is edited to take a `theme` prop; React Aria links navigate through TanStack
Router only when wrapped in React Aria's `RouterProvider`, which `packages/ui` re-exports from
`components/router-provider.tsx`; `shadcn init` cannot run inside a bare package, so
`components.json` and `globals.css` are hand-written. Paper Mono is vendored from
`https://github.com/paper-design/paper-mono` at tag `v1.000` as `PaperMono[wght].woff2`
with `OFL.txt` and a checksum file under `packages/ui/src/fonts/`, declared by one
`@font-face`, and both `--font-sans` and `--font-mono` resolve to it. The theme is light by
default with dark behind a toggle and `system` as an explicit choice; because the app is
server-rendered, the preference lives in a cookie (`kansoku-ui.theme`) read during SSR so
the first paint has the right `class` on `<html>`. `ThemeProvider` and `useTheme()` live in
`apps/web/src/shell/theme.tsx`, created by EP-1 and reused unchanged by EP-4.

**Connection and credential boundary** (owner EP-2; consumers: every plan; ADR candidate,
written by EP-2 as this repository's first ADR). A **connection** is a named kansoku
account: `{id, name, baseUrl, token}` where `token` is a service token. Connections are
server-side configuration, read per request inside server handlers (never at module scope,
per Start's environment guidance): `KANSOKU_CONNECTIONS` holds a JSON array of connections,
`KANSOKU_CONNECTIONS_FILE` names a JSON file with the same shape, and the shorthand
`KANSOKU_BASE_URL` + `KANSOKU_SERVICE_TOKEN` defines a single connection with id `default`.
`@kansoku-ui/api/server` exports `loadConnections()` (validated with zod, fails loudly on a
malformed entry) and `resolveConnection(id)`. The browser only ever sees
`ConnectionSummary {id, name, host}`; the token is never serialized, logged, or placed in a
URL. Every server function takes a `connectionId` argument and resolves the token itself.
The active connection id lives in a cookie (`kansoku-ui.connection`) set by the footer's
switcher through a server function; `apps/web/src/lib/connection.tsx` (owner EP-2) exports
`ConnectionProvider` and `useConnection()` returning `{active, all, switchTo(id)}`, which
EP-4's footer consumes through its local stub `apps/web/src/shell/connection-stub.ts` until
EP-2 turns the stub into re-exports; links are connection-agnostic, and every TanStack Query
key starts with `["kansoku", connectionId, …]` so caches never mix accounts. The fake
kansoku (EP-3) accepts any token, so the development connection is
`KANSOKU_BASE_URL=http://127.0.0.1:8090` with any `KANSOKU_SERVICE_TOKEN`. Start's CSRF
middleware protects server functions by default; if a plan defines `apps/web/src/start.ts`,
it must add `createCsrfMiddleware({ filter: (ctx) => ctx.handlerType === "serverFn" })`
explicitly; EP-10 is the plan that creates `start.ts` (for the public-origin option), and no
earlier plan does. The early producer/consumer check for this boundary, owned by EP-2 and scheduled
as its last milestone: one server function (`runMetric` for `/metrics/events`) called from
the browser against the fake (EP-3) and, when a local kansoku is available, against the real
service, with the network tab showing no token and the fake's request log showing the Bearer
header.

**Wire schemas and the typed client** (owner EP-2; consumers: EP-3 validates its output
against them, EP-5 types its inputs with them). Under `packages/api/src/wire/`, one zod
schema and inferred type per kansoku shape, named after the OpenAPI component:
`metricResult` (`{metric, points: MetricPoint[]}`), `metricPoint` (`{bucket: string | null,
group: Record<string, string | null>, value: number}`), `problemDetails`, `relayPageError`,
`cohort`, `cohortDefinition`, `cohortCondition`, `cohortMembers`, `cohortSize`,
`metricFilter` (a term or `{or: term[]}`), `metricDefinition`, `ratioMetric`,
`customDefinition` (their union), `savedMetric`, `connection<T>` (`{edges: {node,
cursor}[], pageInfo}`), `schemaCatalog` (`{catalogVersion, service, identifierKinds,
events: Record<string, {versions: {version, note, properties: ContractProperty[]}[]}>}`),
and `health` (`{status, check, failingSince}`). `packages/api/src/client.ts` exports
`createKansokuClient({baseUrl, token, fetch?})` with one method per operation grouped by
resource (`metrics.events(query)`, `metrics.funnel(query)`, …, `metrics.custom(query)`,
`cohorts.list(page)`, `cohorts.create(def)`, `cohorts.get(id)`, `cohorts.update(id, def)`,
`cohorts.delete(id)`, `cohorts.members(id, {from, to, …page})`, `cohorts.replaceMembers(id,
userIds)`, `cohorts.size(id, {from, to})`, `definitions.*`, `schemas.catalog()`,
`health.live()`, `health.ready()`). Each method parses the body with the wire schema and
throws `KansokuError` (`{status, code, title, detail, retryable, parameter?}`) for any
non-2xx, whether the body is a problem document, a Relay page error, or unparseable
(`code: "unparseable_response"`). Authentication is `Authorization: Bearer <token>`.
Arrays repeat the query key (`filter=…&filter=…`), dates are `YYYY-MM-DD`, and
`Accept: application/json, application/problem+json`. Public bounds live in
`packages/api/src/limits.ts` as named constants (366 days, 10,000 points, 8 filter groups,
8 OR terms, 16 KiB of filter JSON, 20 funnel steps, 32 retention offsets, 10 path steps,
top 20, 90-day window, 50,000 static members, Relay page 100).

**The metric query model** (owner EP-2; consumers: EP-6, EP-7, EP-8, EP-9). Under
`packages/api/src/query/`: `MetricQuery` is a discriminated union on `route` whose common
part is `{from: CalendarDate, to: CalendarDate, timeGrain?: "hour" | "day" | "week" |
"month", groupBy?: [Dimension] | [Dimension, Dimension], filters: FilterGroup[]}` where a
`FilterGroup` is `{terms: FilterTerm[]}` (OR within a group, AND across groups, exactly
kansoku's grammar) and `FilterTerm` is `{dimension, op, value?}` with `op` in `eq | neq |
in | contains | gt | lt | set | unset`. Route-specific options follow kansoku's table: `users`
(`window`, `includeBots`, `aggregate`), `sessions` (`measure`, `includeBots`), `acquisition`
(`measure`, `includeBots`), `page-views` (`includeBots`), `stickiness` and `lifecycle`
(`includeBots`), `retention` (`days`, `mode`, `cohort`, `includeBots`, `aggregate`),
`funnel` (`steps`, `window`, `mode`, `counting`, `attribution`, `measure`, `exclude`,
`aggregate`), `paths` (`start` or `end`, `by`, `steps`, `top`, `window`, `events`,
`exclude`), `experiments` (`experiment`, `measure`), `experiments/conversion`
(`experiment`, `event`), `experiments/funnel` (`experiment` plus the funnel options),
`conversion` (no grain), `feature-adoption`, `revenue`, `events`, `organizations`, and
`custom` (`metric` name, or ad-hoc `events`, `aggregation`, `property`, `denominatorEvents`,
`denominatorAggregation`). `Dimension` is a branded string with a parser for the five
namespaces: builtin names (`event_name`, `source`, `source_service`, `host`, `route`, the
enrichment and session dimensions `channel`, `browser_family`, `entry_page`, `exit_page`, and
the rest listed in kansoku's `docs/guides/web-enrichment.md`), `prop:<name>`,
`user:<trait>`, `org:<trait>`, and `cohort:<uuid>` for grouping with the `cohort` dimension
and `eq | neq` for filtering. `toWireParams(query)` produces the URL search parameters the
client sends; `metricQuerySearchSchema` is the zod schema EP-4's tab route and EP-6's URL
mirroring validate; `validateBounds(query)` returns human-readable pre-flight errors for
every limit in `limits.ts` and the closed-day rule (users, stickiness, lifecycle, and
retention require `to` no later than today in UTC). Dates are `@internationalized/date`
`CalendarDate` values, half-open `[from, to)` in UTC, and `presets.ts` defines the range
presets ("last 7 days" is `[today − 7, today)`; "this month" is `[first of month, today +
1)` for event routes and `[first of month, today)` for closed-day routes).

**Server functions and query options** (owner EP-2; consumers: EP-4, EP-6..EP-9). Under
`apps/web/src/server/kansoku.ts`, one `createServerFn` per operation with a zod `.validator()` (the pinned Start line
deprecates `inputValidator`) and the `connectionId` argument: `runMetric`, `listCohorts`, `getCohort`,
`createCohort`, `updateCohort`, `deleteCohort`, `listCohortMembers`, `replaceCohortMembers`,
`getCohortSize`, `listDefinitions`, `getDefinition`, `createDefinition`,
`updateDefinition`, `deleteDefinition`, `getSchemaCatalog`, `getHealth`, `listConnections`,
`setActiveConnection`. `KansokuError` crosses the boundary as a serializable
`{kind: "kansoku", status, code, title, detail, retryable}` so the browser can render the
problem verbatim. Under `apps/web/src/lib/queries.ts`, `queryOptions` factories with stable
keys: `metricQuery(connectionId, query)`, `cohortsQuery(connectionId, page)`,
`definitionsQuery(connectionId, page)`, `schemaCatalogQuery(connectionId)`,
`healthQuery(connectionId)`, `connectionsQuery()`, plus mutation helpers that invalidate the
affected lists. The QueryClient is created inside `getRouter()` in `apps/web/src/router.tsx`
and wired with `setupRouterSsrQueryIntegration`, as Start's TanStack Query guide requires;
route loaders prefetch with `queryClient.ensureQueryData` only where the first paint needs
data (the overview); explorations run on demand in the browser.

**The fake kansoku server** (owner EP-3; consumers: EP-4..EP-10 test suites, developers).
`packages/testing/src/fake/` is a Bun HTTP server (`bun run fake`, default
`127.0.0.1:8090`, `--port` to change) implementing every operation in kansoku's
`openapi.json` plus `/health/live` and `/health/ready`. Metric answers are deterministic
synthetic data seeded from the request (route, range, grain, groupBy, filters) so the same
query always returns the same points and Playwright assertions are stable; the fake honours
kansoku's bounds and emits the documented problem codes (`invalid_date_range`,
`query_range_too_large`, `metric_result_too_large`, `unsupported_query_parameter`,
`invalid_filter`, `unclosed_observation_window`, `cohort_not_found`, `metric_not_found`,
`invalid_cohort`, 401 for a missing token, 403 for a `ksk_w_` token); cohorts and
definitions are in-memory CRUD with Relay pagination; `/v1/schemas` serves a vendored copy of
kansoku's `docs/contracts/events.json` (with a `bun run --filter @kansoku-ui/testing
refresh-contracts` script that copies it from `../kansoku` and records the source commit).
Test-only endpoints live under `/__fake/`: `GET /__fake/requests` (the request log: method,
path, and whether an `Authorization` header was present, never its value), `POST
/__fake/reset` (clears in-memory state), and `/__fake/health` (toggles readiness for footer
tests); specs seed cohorts and definitions through the public API, not through a seed
endpoint.
Fixtures under `packages/testing/fixtures/` are JSON responses — recorded from a real kansoku
by `bun run --filter @kansoku-ui/testing record` when `KANSOKU_BASE_URL` and
`KANSOKU_SERVICE_TOKEN` point at one, otherwise generated by the fake — and are the inputs
EP-5's chart gallery and vitest suites render. The fake validates its own responses against
`@kansoku-ui/api`'s wire schemas in its test suite; that is the early contract check between
EP-2 and EP-3. Playwright's `webServer` configuration (EP-1 wires it, EP-3 fills it) starts
the fake and the app with `KANSOKU_BASE_URL=http://127.0.0.1:8090`.

**Shell contracts** (owner EP-4; consumers: EP-6..EP-10). Under `apps/web/src/`:
`routes/__root.tsx` (providers: React Aria `RouterProvider` bound to TanStack Router,
`ThemeProvider`, the connection context, `HeadContent`, `Toaster`), `routes/_shell.tsx`
(the pathless layout every page lives under; declares the `sheet` search parameter and
retains it across navigation within a section), and one route directory per section:
`/` (overview, EP-9), `/explore` and `/explore/$tabId` (the tab workspace, EP-4; tab kinds
registered by EP-6 and EP-7), `/cohorts` and `/cohorts/$id` (EP-8), `/saved-metrics`,
`/saved-metrics/new`, and `/saved-metrics/$id` (EP-8), `/events` and `/events/$name`
(EP-9), `/settings` (EP-4: connections and theme). EP-4 creates placeholder route files for
all of them so `lib/links.ts` is typed from day one; screen plans replace placeholder
components and never create or rename route files. `shell/navigation.ts` lists the rail
sections (icon, label, path). `shell/right-sidebar.tsx` owns the collapsible right sidebar:
`useRightSidebar()` returns `{open, setOpen, width}`; a page renders its panel with
`<RightSidebarContent>` (a portal into the sidebar), the collapsed state and width persist
in the cookie `kansoku-ui.right-sidebar` so SSR renders the right layout, the width is
dragged with `@kansoku-ui/ui/components/resizable`, and `]` toggles it. `shell/footer.tsx`
owns the sticky bottom bar with slots: connection switcher, health dot (green when
`/health/ready` is ok, amber when live but not ready, red when unreachable; polled every 30
seconds through `healthQuery`), "refreshed <relative time>" with a refresh-all button that
invalidates every `["kansoku", connectionId]` query, theme toggle, version
(`__APP_VERSION__` and `__GIT_COMMIT__` Vite defines, placeholders until EP-10), and a
keyboard-shortcuts hint. `shell/right-sheet.tsx` owns the overlay sheet:
`registerSheet(kind, Component)` where the component receives `{ref, close}`, and
`useRightSheet().open({kind, ref})` mirrors to `?sheet=<kind>:<ref>` so an open sheet is
bookmarkable; Escape closes it; it is scoped to the current section. `shell/tabs/` owns the
tab workspace: a client-side store persisted under `kansoku-ui.tabs.v1` in localStorage
(hydrated after mount to avoid SSR mismatches; the server renders the tab strip empty with
a skeleton), `registerTabKind(kind, {label, icon, searchSchema, component,
createDefault})` (the component receives `{tab, update}`; a kind's state is flat, so EP-6's
metric state is the `MetricQuery` fields plus chart options), `openTab(kind, state?, title?)`
in `shell/tabs/store.ts` (returns the new tab's id and activates it), the tab strip (open, close, reorder by drag, rename inline, duplicate,
pin a second tab into a split view using `resizable`), and the `/explore/$tabId` route that
renders the active tab's component with the tab's state as the source of truth and the
search parameters as a mirror (opening a URL whose `tabId` is unknown creates a new tab
from the search parameters). Keyboard: `]` right sidebar, `Escape` sheet, `Alt+1…9` switch
tabs, `Alt+T` new tab, `Alt+W` close tab; typing inside inputs never triggers them.
`lib/links.ts` has a typed builder per route (`links.explore(tabId)`, `links.cohort(id)`,
`links.definition(id)`, `links.definitionNew(from?)`, `links.event(name)`, `links.settings()`); `lib/format.ts` has
`formatNumber` (compact, locale-aware), `formatPercent`, `formatDuration`,
`formatBucket(bucket, grain)`, `formatDateRange(from, to)`, and `formatRelativeTime`; every
screen plan uses exactly these spellings. Playwright helpers `gotoShell` and `openTab` live
in `apps/web/e2e/shell/fixtures.ts`; specs live under `apps/web/e2e/<section>/`.

**Chart contracts** (owner EP-5; consumers: EP-6, EP-7, EP-9). `@kansoku-ui/charts` exports
`MetricChart` with props `{result: MetricResult, kind: ChartKind, options: ChartOptions,
grain?: TimeGrain, onBrush?: (range: {from: Date, to: Date}) => void, onPointSelect?:
(point: SelectedPoint) => void, height?: number}` and `ChartKind = "line" | "area" |
"area-stacked" | "area-normalized" | "column" | "column-stacked" | "column-normalized" |
"bar" | "donut" | "heatmap" | "stat" | "table" | "funnel" | "retention-matrix" |
"retention-curves" | "flow" | "variants"`. `supportedKinds(result, query)` returns the kinds
a result shape can render, by this matrix: bucketed with no or one group dimension → line,
area, column, stat, table; bucketed with groups → multi-series line and area, stacked and
normalized area and column, heatmap (bucket × group), facets (`options.facet = true` draws
small multiples per first group value), table; unbucketed with groups → bar (horizontal,
ranked), donut (with a warning above six groups), table; funnel results → funnel (step bars
with conversion between steps, timing measures as a secondary series) and table; retention
results → retention-matrix (cohort × offset cells coloured by percentage of offset zero) and
retention-curves (one line per cohort); paths results → flow (a Sankey from
`@tanstack/charts/network/sankey` with `(other)` and `(end)` as terminal nodes) and table;
experiment results → variants (grouped columns per variant, lines per variant over time) and
table. Transforms live in `packages/charts/src/transform/`: `toSeries(result, {grain,
groupBy, topN, otherLabel})` (groups into keyed series, fills missing buckets with gaps not
zeros, applies top-N with an "other" series, keeps `null` and `""` group values distinct
and labelled `(missing)` and `(empty)`), `toRetentionMatrix`, `toFunnelSteps`,
`toFlow`, `toVariantSeries`. Theme: `packages/charts/src/theme.css` maps `--ts-chart-1…6`
to the shadcn tokens `--chart-1…5` (EP-1 ships shadcn's five neutral chart tokens;
EP-5 extends `globals.css` with a validated categorical palette `--chart-1…8` in oklch
for light and dark, since five greys cannot distinguish series) and inherits `currentColor`
and Paper Mono; colour is never the only carrier (series are also distinguished in the
legend and tooltip by name). Interactions use TanStack Charts' native focus and tooltip
(`@tanstack/charts/tooltip`), `interactiveColorLegend` for series toggling, `brushX` for
time-range selection, and `keyedSelection` for point selection; `options.referenceLines`
draws horizontal rules; `options.dataLabels` draws values on bars. Export helpers
`toCsv(result)`, `toSvg(definition, size)` (via `renderChartSvg`), and `toPng(element)`.
Every chart has an `ariaLabel`, an explicit empty state ("No data for this range"), an
error state that renders a `KansokuError` with its `code` and `detail` and, for
`metric_result_too_large`, the hint to widen the grain or drop a dimension. SSR: charts
receive `initialWidth` and `height` so the server renders a correctly sized SVG. A development-only
route `/dev/charts` (EP-5; its `beforeLoad` throws `notFound()` unless `import.meta.env.DEV`,
the convention EP-2's `/dev/api` also follows, since Start file routes cannot be dropped per
environment) renders every kind over the
EP-3 fixtures for visual review; that gallery is the early contract check between EP-3's
data shapes and EP-5's transforms.

**Explorer contracts** (owner EP-6; consumers: EP-7, EP-8, EP-9). Under
`apps/web/src/features/explore/`: `DateRangeControl` (presets from `@kansoku-ui/api`'s
`presets.ts`, a two-month calendar from `@kansoku-ui/ui/components/calendar`, a grain
selector that greys out grains the route rejects), `DimensionPicker` (builtins, then
`prop:` properties declared across the selected events per the schema catalog, `user:` and
`org:` governed traits, and `cohort:` from `cohortsQuery`), `FilterEditor` (AND groups of OR
terms; operator list per dimension type; `in` as a token field; `set`/`unset` without
operand; an optional `allowedNamespaces` prop restricts the namespaces offered, which EP-7
uses for strict funnels and EP-8 for cohort traits), `EventPicker` (searchable list from `schemaCatalogQuery` with version notes),
`QueryPanel` (the right-sidebar content composing the above plus route options and chart
options), `ResultPanel` (chart or table, kind switcher restricted by `supportedKinds`,
export menu), and the `metric` tab kind registered with `registerTabKind`. The sheet kind
`point` shows a selected point's bucket, group values, and value with "add as filter" and
"group by this dimension" actions. "Compare with previous period" issues a second query
shifted by the range length and overlays it dashed. "Open in new tab" and "Duplicate tab"
are tab-strip actions; "Save as metric definition" navigates to
`/saved-metrics/new?from=<encoded MetricQuery>` (EP-8 reads it). EP-7's builders reuse
`DateRangeControl`, `FilterEditor`, `EventPicker`, and `DimensionPicker` unchanged and
register the `funnel`, `retention`, `paths`, and `experiment` tab kinds. EP-8's cohort
condition editor reuses `FilterEditor` and `EventPicker`.

**Saved resources and the catalog** (owner EP-8 for cohorts and definitions, EP-9 for the
catalog page; EP-2 owns the queries). `cohortsQuery` and `schemaCatalogQuery` are defined by
EP-2 and consumed by EP-6 before EP-8 and EP-9 exist. Cohort and definition forms use
`@tanstack/react-form` with zod schemas derived from `@kansoku-ui/api`'s wire schemas, so a
definition the form accepts is one kansoku accepts; the server's `invalid_cohort` or
`invalid_filter` problem is still rendered verbatim when it disagrees. Lists use
`@tanstack/react-table` over Relay pages (`first`/`after`, default 20, maximum 100), with
the cursor in the URL. Deleting a cohort warns that saved definitions referencing it will
fail with `cohort_not_found`.

**Local kansoku for real-service checks** (reference for every plan). Kansoku runs from its
checkout with `nix develop`, `just up` (PostgreSQL and ClickHouse via process-compose,
control API on 8081), `just migrate` and the ClickHouse initialization runbook, `just
issue-key service dev "kansoku-ui"` (prints a `ksk_s_` token once), and `just run`
(`http://localhost:8080`); see `../kansoku/docs/guides/getting-started.md`. Kansoku has no
seed data: send events with its `send-events` guide or the `kansoku-js` SDK. The fake server
is the default for development and CI; a real-service check is required once at the Phase 3
release gate and recorded in EP-9's acceptance.

**Testing conventions** (fixed here; EP-1 wires, every plan follows). Unit tests are
vitest files beside the code (`*.test.ts(x)`), run per package; browser tests are Playwright
specs under `apps/web/e2e/<section>/` against the fake server; the production smoke lives
under `apps/web/e2e/production/` (EP-10). Every plan's acceptance names the exact commands
and the observable result.


## Progress

All ten plans and all four integration gates are complete. The acceptance below is what closed them:
acceptance:

- [x] Credential boundary check (owner EP-2, with EP-3; passing against the fake as `apps/web/e2e/fake/smoke.spec.ts`, and repeated against real kansoku 8171b5c at the release gate): a browser call to `runMetric`
  against the fake succeeds, the browser's network log contains no token, and the fake logs
  the Bearer header; repeated against a local kansoku when one is available.
- [x] Result-to-chart contract check (owner EP-5, with EP-3; passing as `apps/web/e2e/charts/gallery.spec.ts`): `/dev/charts` renders every
  `ChartKind` over the fixture of every metric route without console errors.
- [x] Phase 3 release gate (owner EP-9): overview, explorer, behavioural analyses, and saved
  resources pass their Playwright suites against the fake, and one session against a real
  kansoku reproduces the `query-metrics.md` examples in the UI.
- [x] Production smoke (owner EP-10): the built Node server, configured with
  `KANSOKU_CONNECTIONS`, serves the complete application and the smoke suite passes.


## Surprises & Discoveries

- 2026-11-04: a schema given to TanStack Form as a validator pins errors on nested fields with no instance, and they never clear; EP-8's forms validate in `onSubmit` (`issuesOf` in `apps/web/src/lib/form.tsx`). Any later nested form should do the same.
- 2026-11-04: a tab's kind is `tabKind` in the URL, not `kind`, because a metric tab's flat state carries the chart kind as
  `kind` (EP-6, EP-9). Recorded in ADR-2.
- 2026-11-04: kansoku's hour buckets are `YYYY-MM-DD HH:00:00` (UTC, no zone) and its week buckets are
  Mondays that may precede `from`. Every consumer of `bucket` (EP-5, EP-6, EP-7) must accept these; the fake
  emits them. A funnel's `exclude` repeats while paths' is a CSV, and with `measure=time_to_convert` a funnel
  has no count rows. Recorded in EP-2 and EP-3.
- 2026-11-04: `nix-bun-flake` 0.5.0 had no nix2container support (only `nix-haskell-flake`
  0.37.0 did); asking the seihou-modules session produced 0.6.0 the same day, which this repository
  adopted with `seihou update nix-bun-flake --json`: the input is always locked and a
  `dockerImage` example ships in `flake.module.nix.example`. Its author reproduced a
  pitfall that binds EP-10: a project that hand-adds `nix2container` to `flake.nix` and then
  runs `seihou update` ends with the input declared twice and Nix failing with `attribute
  'nix2container.inputs.nixpkgs.follows' already defined`. EP-10 therefore relies on the module's input and never adds it by hand.
- 2026-11-04: the owner added `mori.dhall` (project identity with a `stableId`, the GitHub
  repository, and the dependency on `shinzui/kansoku`) and `mori/repo-id` after the plans were
  drafted; EP-1 M5 now extends that file with packages and bundles instead of writing it.
- 2026-11-04: the module's unanchored `result-*` ignore rule kept `result-table.tsx` (EP-5) and `result-panel.tsx` (EP-6) out of git until EP-10's clean-tree build. Commits from then to EP-10 do not build from a clean clone. History was left as it is, and `.gitignore` now protects these names (FRIC-1).
- 2026-11-04: the release gate's real session found no contract mismatch, and five visual defects shared by all the screens that use `Switch` and `MetricChart`, fixed in `packages/ui` and `packages/charts`.


## Decision Log

- Decision: The TanStack Start server is the only caller of the kansoku API; service tokens
  are server-side configuration and never reach the browser. The application is therefore a
  Node server deployable, not a static bundle.
  Rationale: Kansoku's metrics routes are not CORS-enabled (kansoku ADR-1), so a browser
  cannot call them cross-origin at all, and a service token is an account credential
  (kansoku ADR-3) that must not be shipped to clients. The user chose TanStack Start, whose
  server functions make this boundary typed and in-repo. This diverges deliberately from
  keiro-ui ADR-5 (no backend-for-frontend) and ADR-9 (static bundle); EP-2 records the
  divergence as this repository's first ADR.
  Date: 2026-11-04

- Decision: `packages/api` hand-writes a thin typed client over zod wire schemas instead of
  consuming `mori://shinzui/kansoku-ts-client`.
  Rationale: That repository is still a seeded template around a `Widgets` example, and its
  Orval pipeline accepts only `application/json` responses — kansoku answers errors as
  `application/problem+json` and success as `application/json;charset=utf-8`, so the spec
  fails its generation. Kansoku's surface is thirty-five operations of three uniform shapes,
  and modelling the query contract as a domain type (`MetricQuery`) is more useful to the UI
  than per-route generated parameters. EP-2 files an improvement request against
  `kansoku-ts-client` for problem-media support so the client can be adopted later.
  Date: 2026-11-04

- Decision: The "collapsible right sidebar" is a persistent contextual configuration panel
  (the active page's query builder and chart options), distinct from the overlay right sheet,
  and there is no left sidebar: the rail alone navigates between sections.
  Rationale: The user listed a left rail, a collapsible right sidebar, a bottom footer, and
  a right sheet. Read literally, with Hex's chart editor as the stated inspiration, the right
  sidebar is the configuration panel and the sheet is for details. This is an interpretation
  of the request to be confirmed; moving the panel to the left is a layout change in EP-4
  only, so the decomposition does not depend on it.
  Date: 2026-11-04

- Decision: The tab workspace lives in the shell (EP-4) with a kind registry; tab state is
  persisted client-side and mirrored to the URL; a split view shows two tabs side by side.
  Rationale: Tabs must hold every analysis kind (EP-6's metric explorations and EP-7's
  funnels, retention, paths, experiments), so the container must exist before either and
  neither may own it. Kansoku has no saved-chart API, so the browser is the only place tab
  state can persist without a second store; URL mirroring makes any tab shareable regardless.
  Date: 2026-11-04

- Decision: A fake kansoku server in `packages/testing` is the default development and test
  backend; a real kansoku is required only at the Phase 3 release gate.
  Rationale: Real kansoku needs PostgreSQL, a qualified ClickHouse build that runs only on
  arm64 macOS locally, and a migration ceremony; CI cannot run it, and the UI needs
  deterministic data for assertions. The fake speaks the documented contract and validates
  its own output against EP-2's wire schemas, so it cannot drift silently.
  Date: 2026-11-04

- Decision: shadcn/ui's React Aria base in the `aria-nova` style, Paper Mono as the only
  typeface, light theme by default with theme and layout preferences in cookies.
  Rationale: Fixed by the user (shadcn on React Aria, Paper Mono) and aligned with keiro-ui
  ADR-8 so the family's frontends share one component model; `nova`'s reduced padding suits
  a dense analytics tool. Cookies rather than localStorage because the app is
  server-rendered and a wrong first paint would flash.
  Date: 2026-11-04

- Decision: EP-1 bootstraps the repository's knowledge bundles: `docs/adr` with `okf profile
  init documentation.architectureDecisions` pinned to okf-profiles `v0.20.0`,
  `docs/friction-log` with `record-friction.ts init` (using the local okf-profiles checkout
  as registry until the `v0.23.0` release that first exports the friction profile exists,
  then repinned), and extending the owner's `mori.dhall` (project identity declared on
  2026-11-04) with its packages and both bundles.
  Rationale: The repository is new and has no ADR corpus to migrate, so the adoption
  blueprint does not apply; the MasterPlan requires ADRs from EP-2 onward and friction
  records from EP-1 onward, so the bundles must exist before any other plan runs.
  Date: 2026-11-04

- Decision: Out of scope for this initiative: authentication and authorization in the UI,
  persisted dashboards, administrative operations, experiment significance, SQL or
  ClickHouse access, chart kinds the aggregate API cannot feed, a command palette, and any
  change to kansoku endpoints.
  Rationale: Each is either owned elsewhere (gateway, administrative executable, kansoku),
  explicitly not provided by kansoku, or not requested. Gaps found while implementing become
  improvement requests in the owning repository, never workarounds here.
  Date: 2026-11-04

- Decision: Container images are built with nix2container (pinned to
  `github:nlewo/nix2container/e503eb81630a0c5d7ec244e08e0733650235d8f1`, v1.1.0), declared by
  `nix-bun-flake` from version 0.6.0 (requested from the seihou-modules session, released, and adopted the same day) with the family's `dockerImage` output name,
  and the Nix build helpers come from the seihou `nix-bun-flake` module's
  `nix.bun2nix` option, enabled on 2026-11-04 on the clean scaffold.
  Rationale: User directive ("we'll use nix2container to create a container"); the module was
  bootstrapped without its bun2nix option but supports it, and enabling it before any plan
  edits the managed files avoided reconciliation conflicts; nix2container is already the image
  tool of kansoku and keiro-ui (keiro-ui ADR-14). EP-10 and EP-1 were revised accordingly.
  Date: 2026-11-04

Revision note (2026-11-04): after creation, the packaging approach was fixed to nix2container
and the seihou `nix.bun2nix` option was enabled in the repository; EP-10's Nix and image milestones and EP-1's orientation were updated, and the registry is
unchanged. Later the same day, after `nix-bun-flake` 0.6.0 was implemented upstream, EP-10 was
revised again to adopt the module's `nix2container` input and `dockerImage` example instead of
a hand-added input.


## Outcomes & Retrospective

The analytics UI exists and works against a real kansoku: a rail and footer shell with a right-hand options panel, tabs holding metric, funnel, retention, paths, and experiment analyses, an overview, an event catalog, managed cohorts and definitions, and a Node server shipped as a Nix package and a container image.

```text
bun run test            378 passed
bun run test:e2e        148 passed
test:e2e:production     6 passed; also against the Nix package and the Linux container
real session            12 passed against kansoku 8171b5c, numbers matching direct API calls
```

The fake earned its place: the real service produced no wire mismatch at the gate, so the wire schemas and fixtures from EP-2 and EP-3 held across every later plan.

What the fake and the DOM tests could not see came out only at the end. Packaging found source files that had never been committed (FRIC-1), an inferred server preset, and a server output that ran only inside this repository. Looking at real screens found a broken switch and four chart defects, despite every suite passing. Two lessons follow. A clean-tree build belongs early in an initiative, because the ignored files sat broken from EP-6 to EP-10 unnoticed; and a plan's acceptance for visual work should include looking at it.

Known limits, none blocking:

- The container was verified as x86_64 under Rosetta through Apple container. The aarch64-linux image and `copyToDockerDaemon` were not run, for lack of a builder and a daemon here.
- FRIC-1 stays `logged`. The `.gitignore` negation protects this repository, and the fix belongs in the unanchored rule in `mori://shinzui/seihou-modules`.
- The "collapsible right sidebar" remains the interpretation recorded in the Decision Log, a page-owned options panel with the rail alone navigating, and awaits the owner's confirmation.

Durable context is in [ADR-1](../adr/0001-the-start-server-is-the-only-kansoku-caller.md) through [ADR-7](../adr/0007-what-the-ui-deliberately-does-not-do.md). No friction recurred across child plans.
