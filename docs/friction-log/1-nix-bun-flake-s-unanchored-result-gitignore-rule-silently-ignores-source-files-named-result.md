---
type: Friction Entry
title: "nix-bun-flake's unanchored result-* gitignore rule silently ignores source files named result-*"
description: "The .gitignore that seihou's nix-bun-flake module writes ignores result-* in every directory, so result-table.tsx and result-panel.tsx were never committed and a fresh clone could not build; nothing signalled it until a sandboxed nix build."
generated:
  by: "claude-code/claude-opus-5-5"
  at: "2026-11-04T17:54:58Z"
frictionId: FRIC-1
status: logged
impact: detour
kind: tooling
origin: "mori://shinzui/kansoku-ui"
affects: "mori://shinzui/seihou-modules"
affectedVersion: "0.6.0"
plan: "docs/plans/10-package-the-application-for-deployment.md"
workaround: "Appended !**/src/**/result-* to .gitignore, which is additive-only for seihou, and committed both files. Anchoring the module's rule as /result and /result-* would fix it at the source."
tags:
  - "gitignore"
---
# nix-bun-flake's unanchored result-* gitignore rule silently ignores source files named result-*

## Attempted

Ran nix build .#kansoku-ui on a package whose source is the git-tracked tree.

## Encountered

Vite failed with UNRESOLVED_IMPORT for ./result-table and ./result-panel. git check-ignore names .gitignore:11 result-*. git add -A had skipped both files since EP-6 without any message.

```text
.gitignore:11:result-*	packages/charts/src/result-table.tsx
```

## Workaround

Appended !**/src/**/result-* to .gitignore, which is additive-only for seihou, and committed both files. Anchoring the module's rule as /result and /result-* would fix it at the source.
