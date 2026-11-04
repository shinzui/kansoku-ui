---
id: 1
slug: scaffold-the-workspace-design-system-and-application-skeleton
title: "Scaffold the workspace, design system, and application skeleton"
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
      at: 2026-11-04T16:04:45Z
      mode: "implement"
      note: "EP-1 implemented: workspace, design system, app skeleton, entry points, knowledge bundles"
---

# Scaffold the workspace, design system, and application skeleton

This ExecPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.
Record friction met while implementing in the friction-log bundle as it occurs (see FRICTION.md).


## Purpose / Big Picture

This repository is the home of the kansoku analytics UI, but today it holds only tooling: a
Nix flake, a `package.json` with no dependencies, lint and format configuration, and the
planning skills under `agents/`. There is no application, no component library, and no place
to record architecture decisions or friction. Every other plan under
`docs/masterplans/1-build-the-kansoku-analytics-ui.md` assumes those exist.

After this plan, a developer who clones the repository and runs `bun install` has a working
**bun workspace** (one repository containing several packages that `bun` installs and links
together): a TanStack Start application in `apps/web` that starts with `bun run dev` and
serves `http://localhost:3000`, a repository-owned component package in `packages/ui`
generated from shadcn/ui's React Aria base, the Paper Mono typeface vendored and declared
once, light and dark theme tokens, empty-but-wired `packages/api`, `packages/charts`, and
`packages/testing` manifests, and the toolchain every later plan assumes (TypeScript 7,
oxlint, oxfmt, vitest, Playwright, a `justfile`, and a Nix dev shell that also provides Node
22). Opening `http://localhost:3000` shows a placeholder page set in Paper Mono, light by
default, with a working theme toggle, a shadcn Button, and a Sheet that slides in from the
right. The page is rendered on the server first (TanStack Start is a **server-rendered**
framework: the server produces the first HTML and the browser then takes over), so the theme
class is already correct in the first byte the browser receives.

The plan also creates the repository's knowledge bundles: `docs/adr/` for architecture
decision records and `docs/friction-log/` for friction entries, and extends the existing
`mori.dhall` (the project's declaration to Mori, the cross-repository registry) with the
workspace packages and both bundles. No screen, data access, or
chart is built here; those belong to the sibling plans listed in the MasterPlan.


## Progress

- [x] M1 — Workspace and toolchain: root `package.json` with `workspaces`, shared
  `tsconfig.base.json`, per-package `tsconfig.json`, oxlint and oxfmt configuration, the
  root vitest configuration, and the empty-but-wired `packages/api`, `packages/charts`, and
  `packages/testing` manifests exist; `bun install` and `bun run check` succeed on a tree
  with no application code yet.
  (2026-11-04: `bun install`, `bun run check`, and `bun run test` clean with no tests.)
- [x] M2 — Design system package: `packages/ui` (`@kansoku-ui/ui`) is generated from the
  shadcn React Aria base in the `aria-nova` style, ships the initial component set, the
  vendored Paper Mono variable font with its OFL licence and checksums, the light and dark
  oklch tokens, and the hand-written `router-provider.tsx`; `bun run test` renders the
  Button through vitest and passes.
  (2026-11-04: 35 aria-nova components generated; the Button test passes; both font checksums `OK` and equal to keiro-ui's.)
- [x] M3 — Application skeleton: `apps/web` (`@kansoku-ui/web`) builds with Vite 8, the
  TanStack Start plugin, nitro, and Tailwind 4; `bun run dev` serves the placeholder page in
  Paper Mono, light by default, with a theme toggle backed by the `kansoku-ui.theme`
  cookie, a Button, and a Sheet; `bun run build` writes `.output/server/index.mjs` and
  `bun run start` serves the same page; the Playwright smoke test passes.
  (2026-11-04: dev and `node .output/server/index.mjs` serve the page, with `class="dark"` in the SSR HTML for the dark cookie; Playwright `1 passed`.)
- [x] M4 — Developer entry points: `justfile`, `flake.module.nix` adding Node 22 to the dev
  shell, `.gitignore` additions, and a README quickstart exist; `nix develop -c bun run
  check` succeeds.
  (2026-11-04: `nix develop -c node --version` prints v22.23.3; `nix develop -c bun run check` clean.)
- [x] M5 — Knowledge bundles: `docs/adr/` is bootstrapped with the shared
  architecture-decision profile pinned to okf-profiles `v0.20.0`, `docs/friction-log/` is
  bootstrapped by the friction script, and `mori.dhall`, which already declares the project identity, repository, and
  dependency on `shinzui/kansoku`, gains the five packages and both bundles; `okf validate` on
  each bundle and `mori validate` pass.
  (2026-11-04: both `okf validate` runs report `OK: 0 concepts`; `mori validate --check-deps` valid.)


## Surprises & Discoveries

- `okf-profiles` `v0.23.0` is published on GitHub (the local checkout simply lags at `v0.20.0`),
  so `record-friction.ts init` used its default registry; the friction descriptor is already a
  hash-pinned remote import and needs no repin, and nothing was written about a repin in
  `docs/friction-log/log.md`.
- Pins moved under the release-age gate: `react-resizable-panels` is 4.15.0 (4.15.1 was published
  2026-10-28T23:54Z and had not cleared the gate when EP-1 ran), and `nitro` is
  `3.0.260903-beta`, the newest prerelease past the gate. `bun run build` emits
  `apps/web/.output/server/index.mjs` with that pair. `bunfig.toml` sets `exact = true` so any
  later `bun add` also pins exactly.
- The root `tsconfig.json` includes `*.ts` only, not `agents`: the seihou-managed planning scripts
  do not pass `noUncheckedIndexedAccess`, and their upstream owns them. The root `typecheck` script
  also runs the root `tsc --noEmit` so `vitest.config.ts` stays checked.
- `passWithNoTests` is only valid in the root vitest configuration; `defineProject` rejects it.
  oxlint rejects both an empty file and `export {}`, so each placeholder `src/index.ts` exports its
  package name until the owning plan replaces it.
- A server-rendered page is visible before it is interactive, so a Playwright click can land before
  hydration and be lost (the Sheet did not open). `__root.tsx` sets `html[data-hydrated]` in an
  effect and browser tests wait for it; EP-4's `gotoShell` helper should do the same.
- The registry's `Sheet` is itself the modal content (`SheetContent` is an alias of it), so the
  composition is `<SheetTrigger><Button /><Sheet side="right">…</Sheet></SheetTrigger>`.


## Decision Log

- Decision: The component package is generated from shadcn/ui's official React Aria base
  with the Nova style (`components.json` style `aria-nova`, base colour `neutral`), and
  everything else imports UI primitives only from `@kansoku-ui/ui/components/<name>`;
  `react-aria-components` is a dependency of `packages/ui` alone.
  Rationale: Fixed by the parent MasterPlan and aligned with
  `mori://shinzui/keiro-ui/okf/adrs/concepts/ADR-8`, so the family's frontends share one
  component model; Nova's reduced padding suits a dense analytics tool.
  Date: 2026-11-04

- Decision: Paper Mono is vendored from `https://github.com/paper-design/paper-mono` at the
  `v1.000` tag as the single variable `PaperMono[wght].woff2` with `OFL.txt` beside it,
  checksummed, declared by one `@font-face`; both `--font-sans` and `--font-mono` resolve to
  it.
  Rationale: Fixed by the MasterPlan; the font is SIL OFL 1.1 with no Reserved Font Name,
  there is no npm distribution, and vendoring a tagged artifact is reproducible.
  Date: 2026-11-04

- Decision: The theme is light by default; the preference (`light`, `dark`, or `system`)
  lives in the cookie `kansoku-ui.theme` so the server renders the right `class` on
  `<html>`; `ThemeProvider` and `useTheme()` live in `apps/web/src/shell/theme.tsx` and the
  shell plan reuses them unchanged.
  Rationale: The application is server-rendered; a `localStorage` preference would flash the
  wrong theme on every first paint. `system` is an explicit choice, never the default.
  Date: 2026-11-04

- Decision: `verbatimModuleSyntax` stays on in `tsconfig.base.json` and every package, and
  is turned off only in `apps/web/tsconfig.json`.
  Rationale: TanStack Start's build-from-scratch guide warns that the option can leak server
  bundles into client bundles; the packages contain no server/client split, so they keep the
  stricter setting.
  Date: 2026-11-04

- Decision: The knowledge bundles are bootstrapped here with `okf profile init` (ADRs) and
  `record-friction.ts init` (friction), and the owner's `mori.dhall` (created 2026-11-04 with the project identity) is extended by
  hand with packages and bundles following the `kansoku-ts-client` and `keiro-ui` examples.
  Rationale: Fixed by the MasterPlan: the repository is new, so the ADR adoption blueprint
  (which migrates an existing corpus) does not apply, and EP-2 writes the first ADR as soon
  as this plan completes.
  Date: 2026-11-04


## Outcomes & Retrospective

Complete on 2026-11-04. A fresh clone installs, checks, tests, and builds; the placeholder page is
server-rendered in Paper Mono with a cookie-backed theme, a Button, and a right Sheet. Every later
plan now has its package manifest, UI import boundary, scripts, Playwright configuration, and
knowledge bundles. No friction entries were recorded under this plan.


## Context and Orientation

**The repository today.** The working tree has `package.json` (name `kansoku-ui`, no
dependencies, scripts `typecheck`, `lint`, `lint:fix`, `format`, `format:check`),
`tsconfig.json` (strict options, `types: ["bun"]`, `include: ["src", "*.ts"]`),
`.oxlintrc.json`, `.oxfmtrc.json` (no semicolons, double quotes, two-space indent, print
width 100, sorted imports), `justfile`, `flake.nix` with `nix/bun.nix`, `nix/tooling.nix`,
`nix/tooling-sources.json` (TypeScript 7.0.2, oxlint 1.87.0, oxfmt 0.72.0 as fixed-output
archives), `nix/pre-commit.nix` (oxlint and oxfmt hooks), `nix/bun2nix-package.nix` and
`nix/bun2nix-module.nix` (the module's opt-in bun2nix helpers, enabled on 2026-11-04 with
`seihou run nix-bun-flake --var nix.bun2nix=true`; they expose `packages.bun2nix` in the dev shell and only the packaging plan uses them; the
module is at version 0.6.0, whose `flake.nix` also declares the `nix2container` input the
packaging plan builds images with), `flake.module.nix.example`,
`.envrc`, `.seihou/` (the manifest of the **seihou** scaffolding tool that generated these
files), `mina.kdl`, and `agents/skills/` (the planning skills and their scripts). There is
no `src/`, no `docs/adr/`, and no `docs/friction-log/`. `mori.dhall` exists but holds only the
project identity (name `kansoku-ui`, namespace `shinzui`, a `stableId`, type `Application`,
language `TypeScript`, lifecycle `Experimental`, domains `Analytics` and `Frontend`), the
GitHub repository, and the dependency on `shinzui/kansoku`; `mori/repo-id` holds the repository
identifier. The files
`package.json`, `tsconfig.json`, `.oxlintrc.json`, `.oxfmtrc.json`, `justfile`, `.gitignore`,
and `flake.nix` are owned by the seihou module `nix-bun-flake` (see
`.seihou/manifest.json`, strategies `template` and `copy`). Editing them is allowed and
expected; `seihou diff` will afterwards report drift for those files, and a future `seihou
update` of the module may need manual reconciliation. `flake.module.nix` is the file the
module reserves for project customizations (copy `flake.module.nix.example`), and
`nix/bun.nix` exposes `bunProject.extraDevPackages` for extra dev-shell packages.

**Terms.** A **bun workspace** is a `package.json` whose `workspaces` field lists
directories that are installed together and can depend on each other with
`"workspace:*"`. **TanStack Start** is a full-stack React framework over TanStack Router: a
Vite plugin (`@tanstack/react-start/plugin/vite`) builds a client bundle and a server bundle,
file-based routes under `src/routes/` become pages, `src/router.tsx` exports `getRouter()`,
and the `nitro/vite` plugin turns the server bundle into a deployable Node server at
`.output/server/index.mjs`. **shadcn/ui** is a component collection whose CLI copies
component source into a package you own; its **React Aria base** generates components on
`react-aria-components` (Adobe's accessibility primitives) instead of Radix, and `aria-nova`
is one of its styles. **Tailwind 4** is the CSS utility framework shadcn's components use;
tokens are CSS variables declared in `globals.css`. **OKF** (Open Knowledge Format) is the
convention for `docs/` bundles of one Markdown concept per file with validated frontmatter;
`okf` is its CLI and **okf-profiles** (`mori://shinzui/okf-profiles`, checked out at the
path `mori path mori://shinzui/okf-profiles` prints) publishes the shared profiles. **Mori**
is the cross-repository registry; `mori.dhall` declares a project's identity, packages, and
bundles.

**The worked example.** The sibling console `/Users/shinzui/Keikaku/bokuno/keiro-ui`
implemented the same stack except for Start (it is a static Vite SPA). Read these before
starting; most of this plan copies their shape with new names: `package.json`,
`tsconfig.base.json`, `.oxlintrc.json`, `vitest.config.ts`, `justfile`,
`packages/ui/package.json`, `packages/ui/components.json`,
`packages/ui/src/styles/globals.css`, `packages/ui/src/fonts/`,
`packages/ui/src/components/router-provider.tsx`, `packages/ui/src/components/sonner.tsx`,
`apps/console/src/shell/theme.tsx`, `apps/console/playwright.config.ts`, and the Surprises &
Discoveries of `docs/plans/7-scaffold-the-console-workspace-and-design-system.md`, which
record the shadcn CLI facts this plan relies on: `shadcn init` cannot run in a bare package
("We could not detect a supported framework"), so `components.json` and `globals.css` are
hand-written; `add` does not install the style's own dependencies, so
`react-aria-components`, `class-variance-authority`, and `lucide-react` are added by hand;
the CLI adds `cn`, `sonner`, `react-resizable-panels`, and `next-themes`, and `next-themes`
is removed by editing `sonner.tsx` to take a `theme` prop; generated files may violate the
strict compiler options (unused imports) and oxlint rules (shadow, index keys), which are
fixed or carved out; `document.fonts.check` returns true even when no face matches, so the
font assertion checks a loaded `FontFace` instead; and the React Aria Sheet is composed as
`<SheetTrigger>` wrapping the trigger and `<Sheet side="right">` content.

**Upstream references in the local corpora.** TanStack Start's documentation is at
`/Users/shinzui/Keikaku/hub/react/tanstack-router-project/router/docs/start/framework/react/`
(`build-from-scratch.md`, `guide/tailwind-integration.md`, `guide/css-styling.md`,
`guide/tanstack-query.md`, `guide/hosting.md`, `guide/environment-variables.md`,
`guide/import-protection.md`), and a complete example at
`/Users/shinzui/Keikaku/hub/react/tanstack-router-project/router/examples/react/start-basic/`.
The shadcn aria registry is at
`/Users/shinzui/Keikaku/hub/ui-libraries/shadcn-ui-project/ui/apps/v4/registry/bases/aria/ui`.
The corpora lag the registry (Start 1.168.60 locally versus 1.169.4 pinned); read them for
shape and the registry for versions.

**Versions.** The user's `~/.bunfig.toml` sets `minimumReleaseAge = 604800`, so `bun
install` refuses any release younger than seven days; the pins below are the newest releases
at least seven days old on 2026-11-04 and are the MasterPlan's "Toolchain pins". Recompute
on the day you run this plan with `npm view <pkg> time --json`, keeping the rule, not the
numbers. Runtime: `react` and `react-dom` 19.3.1, `@tanstack/react-start` 1.169.4,
`@tanstack/react-router` 1.170.46, `@tanstack/react-router-ssr-query` 1.167.3,
`@tanstack/react-query` 5.105.0, `react-aria-components` 1.22.1, `@internationalized/date`
3.12.4, `zod` 4.6.7, `cn` 0.5.0, `class-variance-authority` 0.7.1, `lucide-react` 1.63.0,
`sonner` 2.0.8, `react-resizable-panels` 4.15.1, `@tanstack/react-table` 9.3.1. Build and
test: `vite` 8.3.5, `@vitejs/plugin-react` 6.1.2, `tailwindcss` and `@tailwindcss/vite`
4.3.3, `tw-animate-css` 1.4.0, `shadcn` 4.23.0, `nitro` (the newest `3.0.x-beta` or
`3.0.x-rc` prerelease at least seven days old; Start's own example uses
`^3.0.260311-beta`, and `nitro/vite` is the plugin the pinned Start expects), `vitest` 5.0.5,
`jsdom` 30.1.3, `@testing-library/react` 16.3.3, `@testing-library/jest-dom` 7.0.1,
`@playwright/test` 1.64.1, `@tanstack/react-router-devtools` 1.167.2, `typescript` 7.0.2,
`oxlint` 1.90.0, `oxfmt` 0.75.0, `@types/react` and `@types/react-dom` 19.3.0, `@types/node`
the newest 22.x (the dev shell's Node is 22.23.3 from the flake's nixpkgs pin). Pin exact
versions (no `^`) so the lockfile and the Nix build agree.

**ADR context.** This repository has no local ADRs yet; this plan creates the bundle and
EP-2 (`docs/plans/2-build-the-server-side-kansoku-connection-and-typed-api-layer.md`) writes
the first record. The cross-repository decision this plan implements is
`mori://shinzui/keiro-ui/okf/adrs/concepts/ADR-8` (shadcn/ui on the React Aria base, Paper
Mono as the single typeface, the generated package as the import boundary). The MasterPlan
deliberately diverges from `mori://shinzui/keiro-ui/okf/adrs/concepts/ADR-9` (a static
bundle): this application is a Node server, which is why Start and nitro are configured
here rather than a plain Vite build.


## Plan of Work

### Milestone 1 — Workspace and toolchain

Replace the single-package layout with a workspace. The root `package.json` keeps the name
`kansoku-ui`, sets `"workspaces": ["apps/*", "packages/*"]`, `"packageManager":
"bun@1.4.2"`, and the root scripts the MasterPlan fixes: `dev` (`bun run --filter
@kansoku-ui/web dev`), `build` (`bun run --filter @kansoku-ui/web build`), `start` (`bun
run --filter @kansoku-ui/web start`), `typecheck` (`bun run --filter './packages/*'
--filter './apps/*' typecheck` — both filters in one invocation, because a filter that
matches nothing fails), `lint` (`oxlint`), `lint:fix`, `format` (`oxfmt --write .`),
`format:check`, `check` (`bun run typecheck && bun run lint && bun run format:check`), `test`
(`vitest run`), `test:e2e` (`bun run --filter @kansoku-ui/web test:e2e`), and `fake` (`bun
run --filter @kansoku-ui/testing fake`; the script exists as a placeholder that prints "fake
kansoku arrives with EP-3" until that plan lands). Root `devDependencies`: `typescript`,
`oxlint`, `oxfmt`, `vitest`, `@types/node`, `@types/bun` (kept for the `agents/` scripts).

Move the shared compiler options into `tsconfig.base.json` (copy keiro-ui's: `lib` with
`DOM` and `DOM.Iterable`, `moduleResolution: "bundler"`, `jsx: "react-jsx"`, `noEmit`,
`verbatimModuleSyntax: true`, the strictness flags already in the current `tsconfig.json`).
The root `tsconfig.json` then extends the base, keeps `types: ["bun"]`, and includes `*.ts`
and `agents` so the planning scripts still type-check. Each package gets its own
`tsconfig.json` extending the base with `paths` for its own alias (for example
`"@kansoku-ui/ui/*": ["./src/*"]`); `apps/web/tsconfig.json` additionally sets
`verbatimModuleSyntax: false`, `types: ["vite/client", "node"]`, `paths: {"@/*":
["./src/*"]}`, and includes `src`, `e2e`, and `*.ts`.

Create the empty-but-wired packages. `packages/api/package.json` is `@kansoku-ui/api` with
`exports` `{".": "./src/index.ts", "./server": "./src/server/index.ts"}`,
`packages/charts/package.json` is `@kansoku-ui/charts` with `{".": "./src/index.ts"}`, and
`packages/testing/package.json` is `@kansoku-ui/testing` with `{".": "./src/index.ts"}` and
the placeholder `fake` script. Each has `scripts.typecheck` (`tsc --noEmit`) and
`scripts.test` (`vitest run`), a `src/index.ts` exporting nothing but a comment naming the
owning plan, and a `vitest.config.ts` using `defineProject` with `passWithNoTests`. The root
`vitest.config.ts` lists `projects: ["apps/*", "packages/*"]`.

Extend `.oxlintrc.json` with the `react` plugin, `env.browser`, `react/react-in-jsx-scope:
off` (automatic JSX runtime), the `import/no-unassigned-import` allowance for `**/*.css`
and `@testing-library/jest-dom/vitest`, the `eslint/no-underscore-dangle` allowance for
`__APP_VERSION__` and `__GIT_COMMIT__`, overrides disabling `eslint/no-shadow`,
`react/jsx-no-constructed-context-values`, `react/no-array-index-key`, and
`react/set-state-in-effect` for `packages/ui/src/components/**` and
`packages/ui/src/hooks/**`, and ignore patterns for `agents/**`, `**/routeTree.gen.ts`,
`.output`, `.nitro`, `.tanstack`, `nix/tooling-sources.json`. Add `.output`, `.nitro`,
`.tanstack`, and `**/routeTree.gen.ts` to `.oxfmtrc.json`'s `ignorePatterns`.

Acceptance: `bun install` writes `bun.lock`; `bun run check` is clean; `bun run test` exits
0 reporting no test files.

### Milestone 2 — Design system package

Create `packages/ui` as `@kansoku-ui/ui` with the `exports` map keiro-ui uses
(`./globals.css`, `./fonts.css`, `./fonts/*`, `./components/*`, `./hooks/*`, `./lib/*`),
dependencies `react`, `react-dom`, `react-aria-components`, `class-variance-authority`,
`cn`, `lucide-react`, `sonner`, `react-resizable-panels`, `@tanstack/react-table`, and dev
dependencies `shadcn`, `tailwindcss`, `tw-animate-css`, `vitest`, `jsdom`,
`@testing-library/react`, `@testing-library/jest-dom`, `@types/react`, `@types/react-dom`.

Hand-write `packages/ui/components.json` (style `aria-nova`, `rsc: false`, `tsx: true`,
`tailwind.css: "src/styles/globals.css"`, `baseColor: "neutral"`, `cssVariables: true`,
`iconLibrary: "lucide"`, aliases `components`, `utils`, `hooks`, `lib`, `ui` all under
`@kansoku-ui/ui/...`). Hand-write `packages/ui/src/styles/globals.css` from keiro-ui's:
`@import "tailwindcss"`, `@import "tw-animate-css"`, `@import "shadcn/tailwind.css"`,
`@import "../fonts/fonts.css"`, `@source` globs for this package and `../../../../apps/**`,
the `@custom-variant dark`, the `@theme inline` block whose `--font-sans` and `--font-mono`
both start with `"Paper Mono"`, shadcn's `neutral` light tokens in `:root` and dark tokens in
`.dark` (copy them from keiro-ui's file; they are shadcn's `neutral` base from
`apps/v4/registry/themes.ts` in the shadcn corpus), and the `--chart-1` to `--chart-5`
tokens the base ships (EP-5 extends them).

Vendor the font: download `fonts/webfonts/PaperMono[wght].woff2` and `OFL.txt` from the
`v1.000` tag of `paper-design/paper-mono` into `packages/ui/src/fonts/`, write
`CHECKSUMS.txt` with their SHA-256 sums (keiro-ui's recorded values are
`34bf2cb064a77b2b966063b17887e50d71f9fb61481af67444eaf91561cf6327` for the font and
`ae8bcaf5a046be7e096b5710a8532cdaa5a299462e182752b805dcfa44370e4c` for the licence; verify
rather than copy), and `fonts.css` with a single `@font-face` (`font-weight: 100 800`,
`font-display: swap`).

Generate the initial component set with the CLI from inside `packages/ui`: `button`,
`sheet`, `sidebar`, `tabs`, `resizable`, `table`, `tooltip`, `popover`, `dialog`,
`alert-dialog`, `dropdown-menu`, `select`, `combobox`, `command`, `field`, `input`,
`input-group`, `textarea`, `label`, `switch`, `kbd`, `badge`, `separator`, `skeleton`,
`spinner`, `empty`, `scroll-area`, `toggle`, `toggle-group`, `sonner`, `calendar`, `card`,
`breadcrumb`, `pagination`, `progress`. Then: remove `next-themes` and edit
`src/components/sonner.tsx` to take `theme` (default `"light"`) as keiro-ui did; add the
hand-written `src/components/router-provider.tsx` re-exporting `RouterProvider` from
`react-aria-components`; fix any unused imports the strict options reject; add
`src/hooks/use-mobile.ts` if `sidebar` did not bring it. Write `src/components/button.test.tsx`
(render a Button with `@testing-library/react`, assert the text), `vitest.setup.ts`
importing `@testing-library/jest-dom/vitest`, and `vitest.config.ts` with `environment:
"jsdom"`.

Acceptance: `bun run test` runs the Button test and passes; `bun run check` is clean;
`shasum -a 256 -c src/fonts/CHECKSUMS.txt` reports both files `OK`.

### Milestone 3 — Application skeleton

Create `apps/web` as `@kansoku-ui/web` with scripts `dev` (`vite dev --port 3000
--strictPort`), `build` (`vite build`), `start` (`node .output/server/index.mjs`),
`typecheck`, `test` (`vitest run`), and `test:e2e` (`playwright test`). Dependencies:
`@kansoku-ui/ui`, `@kansoku-ui/api`, `@kansoku-ui/charts` (`workspace:*`),
`@tanstack/react-start`, `@tanstack/react-router`, `@tanstack/react-router-ssr-query`,
`@tanstack/react-query`, `react`, `react-dom`, `zod`, `lucide-react`, `cn` (bun's isolated
installs do not expose a package's dependencies to its consumers, so the console lists the
two it uses directly). Dev dependencies: `@kansoku-ui/testing`, `vite`,
`@vitejs/plugin-react`, `@tailwindcss/vite`, `tailwindcss`, `nitro`,
`@tanstack/react-router-devtools`, `@playwright/test`, `vitest`, `jsdom`,
`@testing-library/react`, `@testing-library/jest-dom`, `@types/react`, `@types/react-dom`,
`@types/node`.

`apps/web/vite.config.ts` registers, in this order, `tailwindcss()`, `tanstackStart({
srcDirectory: "src" })`, `viteReact()` (Start's documentation requires React's plugin after
Start's), and `nitro()`; sets `server: { port: 3000, strictPort: true }`, `resolve: {
tsconfigPaths: true }`, and `define` for `__APP_VERSION__` (from `package.json`) and
`__GIT_COMMIT__` (from `git rev-parse --short HEAD`, or `KANSOKU_UI_GIT_COMMIT`, or
`"unknown"`), declared in `apps/web/src/globals.d.ts`.

`apps/web/src/router.tsx` exports `getRouter()`, which creates a `QueryClient` inside the
function (one per server request, as Start's TanStack Query guide requires), calls
`createRouter({ routeTree, context: { queryClient }, defaultPreload: "intent",
defaultPreloadStaleTime: 0, scrollRestoration: true })`, and wires
`setupRouterSsrQueryIntegration({ router, queryClient })`.

`apps/web/src/routes/__root.tsx` uses `createRootRouteWithContext<{ queryClient: QueryClient
}>()` with `head()` returning the charset and viewport meta, the title `kansoku`, and
`links: [{ rel: "stylesheet", href: appCss }]` where `appCss` is `import appCss from
"../styles/app.css?url"`; a `loader` that calls the server function `getThemePreference`
(below) and returns `{ theme }`; and `shellComponent: RootDocument`, which renders `<html
lang="en" className={resolved === "dark" ? "dark" : undefined}>`, `<head><HeadContent
/></head>`, and `<body>` containing `<ThemeProvider initialTheme={theme}>`, the `Outlet`,
the `Toaster` from `@kansoku-ui/ui/components/sonner` fed the resolved theme, the router
devtools in development, and `<Scripts />`. `apps/web/src/styles/app.css` is `@import
"@kansoku-ui/ui/globals.css";`.

`apps/web/src/shell/theme.tsx` exports `Theme = "light" | "dark" | "system"`,
`ThemeProvider({ initialTheme, children })`, and `useTheme()` returning `{ theme, resolved,
setTheme }`. `setTheme` updates state and writes `document.cookie =
"kansoku-ui.theme=<value>; Path=/; Max-Age=31536000; SameSite=Lax"`. `system` resolves on
the client from `prefers-color-scheme` after mount (the server renders it light, which is
acceptable because `system` is an explicit choice); the provider toggles the `dark` class on
`document.documentElement` whenever the resolved theme changes.
`apps/web/src/server/theme.ts` exports `getThemePreference = createServerFn({ method:
"GET" }).handler(() => …)` reading `getCookie("kansoku-ui.theme")` from
`@tanstack/react-start/server` and returning a valid `Theme` or `"light"`. Server-only code
lives under `apps/web/src/server/` and Start's import protection (on by default) refuses to
bundle `@tanstack/react-start/server` into the client; keep that import inside server
function handlers.

`apps/web/src/routes/index.tsx` is the placeholder: an `<h1>` "kansoku" in Paper Mono, a
paragraph saying the shell arrives with the next plans, a `Button` from
`@kansoku-ui/ui/components/button` that toggles the theme, and a `SheetTrigger` wrapping a
second Button with a `Sheet side="right"` whose content says "Right sheet placeholder".
Running `bun run dev` once generates `apps/web/src/routeTree.gen.ts`; commit it (Start's
examples and keiro-ui both track it; oxlint and oxfmt ignore it).

Playwright: `apps/web/playwright.config.ts` with `testDir: "e2e"`, one project `smoke`
(`testMatch: "smoke.spec.ts"`, Desktop Chrome, `baseURL: "http://localhost:3000"`), and a
`webServer` array whose first entry starts the app (`bun run dev` with `env:
{ KANSOKU_BASE_URL: "http://127.0.0.1:8090", KANSOKU_SERVICE_TOKEN: "ksk_s_fake" }`,
`url: "http://localhost:3000"`, `reuseExistingServer: !process.env.CI`) and whose second
entry is a commented placeholder for the fake kansoku that EP-3
(`docs/plans/3-provide-a-fake-kansoku-server-and-recorded-fixtures-for-development-and-tests.md`)
fills in. `apps/web/e2e/smoke.spec.ts` opens `/`, asserts the heading, asserts that a
`FontFace` named `Paper Mono` reached `status === "loaded"` and that the heading's computed
`font-family` names it, opens the Sheet and sees its text, clicks the theme toggle and sees
`html.dark` plus a `kansoku-ui.theme=dark` cookie, reloads and sees `html.dark` present in
the server-rendered HTML (`page.request.get("/")` body contains `class="dark"`), and fails on
any console error.

Acceptance: `bun run dev` serves the page; `bun run build` writes `.output/server/index.mjs`
and the client assets; `bun run start` serves the same page on port 3000; `bun run
test:e2e` passes the smoke project.

### Milestone 4 — Developer entry points

Rewrite `justfile` with recipes `install`, `dev`, `build`, `start`, `typecheck`, `lint`,
`lint-fix`, `format`, `format-check`, `check`, `test`, `test-e2e`, `fake`, and `docs-check`
(`okf validate docs/adr --strict --profile docs/adr/profile.dhall --profile-enforce
--log-enforce` and the same for `docs/friction-log`, plus `mori validate`); each recipe
calls the matching `bun run` script. Create `flake.module.nix` from the example with
`bunProject.extraDevPackages = [ pkgs.nodejs_22 ];` (Playwright's browsers are installed
with `bunx playwright install chromium`, not from Nix, on macOS). Extend `.gitignore` with
`.output/`, `.nitro/`, `.tanstack/`, `playwright-report/`, `test-results/`, and
`apps/web/public/.vite/`. Write `README.md` with the quickstart (`nix develop`, `bun
install`, `bunx playwright install chromium`, `bun run dev`), the script table, the
connection environment variables EP-2 will read, and a pointer to the MasterPlan.

Acceptance: `nix develop -c bun run check` succeeds with `node --version` reporting 22.x
inside the shell; `just --list` prints every recipe; a fresh `git clone` passes `bun
install --frozen-lockfile`, `bun run check`, `bun run test`, and `bun run build`.

### Milestone 5 — Knowledge bundles

Bootstrap `docs/adr/` with `okf profile init` using the published okf-profiles `v0.20.0`
registry and the export `documentation.architectureDecisions`; the command writes
`profile.dhall` (a hash-pinned import), `index.md` with `okf_version: "0.2"`, and `log.md`
with an adoption entry. Bootstrap `docs/friction-log/` with `bun
agents/skills/exec-plan/record-friction.ts init`; the script defaults to okf-profiles
`v0.23.0`, which is not published yet (the checkout's newest tag is `v0.20.0`), so pass
`--registry "$(mori path mori://shinzui/okf-profiles)/package.dhall"` as
`agents/skills/exec-plan/FRICTION.md` instructs, and note in `docs/friction-log/log.md`
that the descriptor imports a local checkout and must be repinned to the remote `v0.23.0`
import (then `dhall freeze`) once that release exists. Extend the existing `mori.dhall`, leaving its `project` block (including `stableId`),
`repos`, `dependencies`, and `dependencyRefs` untouched: add the `packages` list modelled on
`../kansoku-ts-client/mori.dhall`
(`@kansoku-ui/web` as `Application`, `@kansoku-ui/ui`, `@kansoku-ui/api`,
`@kansoku-ui/charts`, `@kansoku-ui/testing` as `Library`, with `path`), and `okfBundles` modelled on `/Users/shinzui/Keikaku/bokuno/keiro-ui/mori.dhall` for `adrs`
(`docs/adr`, `okfVersion "0.2"`, `profile = Some "docs/adr/profile.dhall"`) and
`friction-log` (`docs/friction-log`, its profile). Keep the schema import the file already has unless `mori validate` asks for a newer one
(`mori registry upgrade-schema --help` shows how to move it).

Acceptance: both `okf validate` commands pass with no documents yet; `mori validate` passes;
`mori validate --check-deps` passes because `shinzui/kansoku` is registered.


## Concrete Steps

All commands run from the repository root
`/Users/shinzui/Keikaku/bokuno/kansoku-project/kansoku-ui` inside `nix develop` unless a
different directory is named.

Milestone 1:

```bash
bun install
bun run check
bun run test
```

Expected: `bun install` prints the workspace members and writes `bun.lock`; `bun run check`
ends without diagnostics; `bun run test` prints `No test files found` for each project and
exits 0 (`passWithNoTests`).

Milestone 2, from `packages/ui`:

```bash
cd packages/ui
bunx shadcn@4.23.0 add button sheet sidebar tabs resizable table tooltip popover dialog \
  alert-dialog dropdown-menu select combobox command field input input-group textarea label \
  switch kbd badge separator skeleton spinner empty scroll-area toggle toggle-group sonner \
  calendar card breadcrumb pagination progress
bun remove next-themes
curl -fsSL -o 'src/fonts/PaperMono[wght].woff2' \
  'https://raw.githubusercontent.com/paper-design/paper-mono/v1.000/fonts/webfonts/PaperMono%5Bwght%5D.woff2'
curl -fsSL -o src/fonts/OFL.txt \
  https://raw.githubusercontent.com/paper-design/paper-mono/v1.000/OFL.txt
(cd src/fonts && shasum -a 256 'PaperMono[wght].woff2' OFL.txt | tee CHECKSUMS.txt)
cd ../..
bun run test
```

Expected: the CLI reports the files it wrote under `src/components/` and the dependencies it
added; the `shasum` output matches the values in Context and Orientation; `bun run test`
shows `ui` with `1 passed`.

Milestone 3:

```bash
bun run dev
```

Expected (first run generates the route tree):

```text
  VITE v8.3.5  ready in ... ms
  ➜  Local:   http://localhost:3000/
```

In a second terminal:

```bash
curl -s http://localhost:3000/ | grep -o 'Paper Mono\|kansoku' | sort -u
bun run build && ls .output/server/index.mjs apps/web/.output 2>/dev/null; ls apps/web/.output/server
bun run start
bunx playwright install chromium
bun run test:e2e
```

Expected: `curl` prints `kansoku` (the page) — the font name lives in the stylesheet, so
also `curl -s http://localhost:3000/<the stylesheet href from the HTML> | grep -c "Paper
Mono"` prints a positive count; `vite build` prints the client and server bundles and nitro
prints the output directory (`.output/` under `apps/web`); `node .output/server/index.mjs`
logs `Listening on http://localhost:3000`; Playwright prints `1 passed`.

Milestone 4:

```bash
cp flake.module.nix.example flake.module.nix   # then edit extraDevPackages
nix develop -c node --version
nix develop -c bun run check
just --list
```

Expected: `v22.23.3`; a clean check; the recipe list.

Milestone 5:

```bash
okf profile list --registry https://raw.githubusercontent.com/shinzui/okf-profiles/v0.20.0/package.dhall \
  | grep -A1 architectureDecisions
okf profile init --registry https://raw.githubusercontent.com/shinzui/okf-profiles/v0.20.0/package.dhall \
  documentation.architectureDecisions --bundle docs/adr --write
bun agents/skills/exec-plan/record-friction.ts init \
  --registry "$(mori path mori://shinzui/okf-profiles)/package.dhall"
okf validate docs/adr --strict --profile docs/adr/profile.dhall --profile-enforce --log-enforce
okf validate docs/friction-log --strict --profile docs/friction-log/profile.dhall --profile-enforce --log-enforce
mori validate --check-deps
```

Expected: the profile list shows `documentation.architectureDecisions`
(`architecture-decision-records`, OKF 0.2, id field `docId`); `okf profile init` writes
`docs/adr/profile.dhall` importing `…/v0.20.0/package.dhall` with a `sha256:` pin and
ending in `registry.documentation.architectureDecisions`, plus `index.md` and `log.md`
with the adoption entry dated today; the friction script prints `docs/friction-log`; both
validations report no errors; `mori validate` prints that the configuration is valid.

Commit at each milestone boundary with a Conventional Commits message and the trailers:

```text
build: scaffold the bun workspace and toolchain

MasterPlan: docs/masterplans/1-build-the-kansoku-analytics-ui.md
ExecPlan: docs/plans/1-scaffold-the-workspace-design-system-and-application-skeleton.md
Intention: intention_01m6kfkc2ze57b93nqz2cw1zv1
```


## Validation and Acceptance

The plan is complete when, on a fresh clone inside `nix develop`, `bun install
--frozen-lockfile`, `bun run check`, `bun run test`, `bun run build`, and `bun run test:e2e`
all succeed, and when `bun run dev` followed by opening `http://localhost:3000` shows the
placeholder page in Paper Mono, light by default, with the theme toggle switching to dark
(and the choice surviving a reload because the server read the cookie), a Button, and a
Sheet sliding in from the right. The knowledge bundles validate and `mori validate` passes.
The smoke test is the executable form of this acceptance. `bun run start` serving the built
application proves the nitro Node build, which EP-10 extends. A manual check that
`view-source:` of `/` contains `class="dark"` after choosing dark confirms server-side theme
rendering.


## Idempotence and Recovery

Every step is additive and can be rerun. `bun install` is idempotent; `bunx shadcn add`
overwrites generated files, so re-running it after hand edits (sonner's `theme` prop, unused
imports) requires reapplying those edits — commit after M2 so `git diff` shows what the
CLI changed. `okf profile init` refuses to overwrite an existing descriptor; delete the
bundle directory only if nothing has been recorded in it. If `bun install` rejects a version
as too new, pick the newest release older than seven days (`npm view <pkg> time --json`)
rather than relaxing the age gate. If `nitro/vite` fails to build with the pinned Start,
pin the exact nitro prerelease that `examples/react/start-basic/package.json` in the Start
corpus uses and record the pair in Surprises & Discoveries. If `seihou diff` reports drift on
the module-owned files, that is expected; do not run `seihou update` as part of this plan.


## Interfaces and Dependencies

This plan has no prerequisite plan. It fixes, for every later plan: the package names and
paths (`apps/web` as `@kansoku-ui/web`, `packages/ui` as `@kansoku-ui/ui`, `packages/api`
as `@kansoku-ui/api` with the `./server` entry, `packages/charts` as `@kansoku-ui/charts`,
`packages/testing` as `@kansoku-ui/testing`); the root scripts and `justfile` recipes; the
UI import boundary (`@kansoku-ui/ui/components/<name>` only); `apps/web/src/shell/theme.tsx`
(`ThemeProvider`, `useTheme`, cookie `kansoku-ui.theme`); `apps/web/src/router.tsx` with the
per-request `QueryClient` in router context; `apps/web/src/routes/__root.tsx` as the
document shell EP-4 extends with providers; the `__APP_VERSION__` and `__GIT_COMMIT__`
globals EP-10 fills with real values; the Playwright configuration EP-3 extends with the
fake server entry; the `docs/adr` bundle EP-2 writes the first record into; and the
`docs/friction-log` bundle every plan records friction in. Libraries whose choice matters:
`@tanstack/react-start` with `nitro/vite` (the Node server build), `react-aria-components`
through shadcn's aria base, `tailwindcss` 4, `vitest` and `@playwright/test` on Node 22.
