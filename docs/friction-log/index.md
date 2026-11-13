---
okf_version: "0.2"
---

# Files

- [profile.dhall](profile.dhall)

# Friction Entry

- [nix-bun-flake's unanchored result-* gitignore rule silently ignores source files named result-*](1-nix-bun-flake-s-unanchored-result-gitignore-rule-silently-ignores-source-files-named-result.md) - The .gitignore that seihou's nix-bun-flake module writes ignores result-* in every directory, so result-table.tsx and result-panel.tsx were never committed and a fresh clone could not build; nothing signalled it until a sandboxed nix build.
- [The pre-commit lint hook reads untracked files](10-the-pre-commit-lint-hook-reads-untracked-files.md) - The pre-commit hook stashes unstaged changes but not untracked files, so oxlint errors in untracked drafts block a commit of unrelated staged files.
- [The real session's seed is not committed, so a fresh account cannot pass the full spec](11-the-real-session-s-seed-is-not-committed-so-a-fresh-account-cannot-pass-the-full-spec.md) - apps/web/e2e/real/session.spec.ts expects a fuller seed (web vitals, experiments, cohorts) that lives in no committed script, so a fresh disposable account stops at the Health step and the remaining 39 steps never run.
- [BSD pkill reads a flag after the pattern as another pattern](12-bsd-pkill-reads-a-flag-after-the-pattern-as-another-pattern.md) - Stopping the fake with pkill -f "fake" -n on macOS signalled every process matching -n as well, taking down Rex shells, Chrome and local services.
- [A band scale factory silently overwrites a domain set inside it](2-a-band-scale-factory-silently-overwrites-a-domain-set-inside-it.md) - @tanstack/charts infers a positional scale factory's domain from the rows and discards a .domain() called inside the factory, which cost one wrong fix before the configured-instance form was found.
- [Tailwind does not scan the chart package, so its own classes are silently dropped](3-tailwind-does-not-scan-the-chart-package-so-its-own-classes-are-silently-dropped.md) - packages/ui/src/styles/globals.css lists Tailwind sources for packages/ui and apps/ only, so a class written only in packages/charts generates no CSS and the element renders unstyled without any warning.
- [The Start dev server replays a closed page's aborted request as an error on the next page](4-the-start-dev-server-replays-a-closed-page-s-aborted-request-as-an-error-on-the-next-page.md) - Under Playwright, TanStack Start's Vite dev server reports a request aborted by a closing page as an internal server error and replays it to the next page as an overlay and console error, failing an unrelated test.
- [Custom Nitro entry cannot resolve package-private runtime imports](5-custom-nitro-entry-cannot-resolve-package-private-runtime-imports.md) - The Nitro template uses package-private runtime imports that fail when copied into the application entry, requiring an explicit build alias.
- [Date-dependent segment browser test assumes a ranked page is visible](6-date-dependent-segment-browser-test-assumes-a-ranked-page-is-visible.md) - The Reports browser suite times out on a fixed /pricing row that drops out of the ranked results as the default period changes.
- [Baseline browser verification needs independent dependency directories](7-baseline-browser-verification-needs-independent-dependency-directories.md) - Sharing node_modules with a temporary baseline checkout made Nitro generate a worker import relative to the wrong application root.
- [TanStack Start server functions reject unknown in their return types](8-tanstack-start-server-functions-reject-unknown-in-their-return-types.md) - A server function returning a zod record of z.unknown() fails typecheck as possibly unserializable, so a JSON payload needs a recursive JSON value type first.
- [The route tree regenerates only while the dev server or a build runs](9-the-route-tree-regenerates-only-while-the-dev-server-or-a-build-runs.md) - Adding a file route leaves apps/web/src/routeTree.gen.ts stale until vite dev or vite build runs, so typecheck fails on links to the new route until a dev server is started briefly.
