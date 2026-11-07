---
okf_version: "0.2"
---

# Files

- [profile.dhall](profile.dhall)

# Friction Entry

- [nix-bun-flake's unanchored result-* gitignore rule silently ignores source files named result-*](1-nix-bun-flake-s-unanchored-result-gitignore-rule-silently-ignores-source-files-named-result.md) - The .gitignore that seihou's nix-bun-flake module writes ignores result-* in every directory, so result-table.tsx and result-panel.tsx were never committed and a fresh clone could not build; nothing signalled it until a sandboxed nix build.
- [A band scale factory silently overwrites a domain set inside it](2-a-band-scale-factory-silently-overwrites-a-domain-set-inside-it.md) - @tanstack/charts infers a positional scale factory's domain from the rows and discards a .domain() called inside the factory, which cost one wrong fix before the configured-instance form was found.
- [Tailwind does not scan the chart package, so its own classes are silently dropped](3-tailwind-does-not-scan-the-chart-package-so-its-own-classes-are-silently-dropped.md) - packages/ui/src/styles/globals.css lists Tailwind sources for packages/ui and apps/ only, so a class written only in packages/charts generates no CSS and the element renders unstyled without any warning.
- [The Start dev server replays a closed page's aborted request as an error on the next page](4-the-start-dev-server-replays-a-closed-page-s-aborted-request-as-an-error-on-the-next-page.md) - Under Playwright, TanStack Start's Vite dev server reports a request aborted by a closing page as an internal server error and replays it to the next page as an overlay and console error, failing an unrelated test.
- [Custom Nitro entry cannot resolve package-private runtime imports](5-custom-nitro-entry-cannot-resolve-package-private-runtime-imports.md) - The Nitro template uses package-private runtime imports that fail when copied into the application entry, requiring an explicit build alias.

