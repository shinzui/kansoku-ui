---
okf_version: "0.2"
---

# Files

- [profile.dhall](profile.dhall)

# Friction Entry

- [nix-bun-flake's unanchored result-* gitignore rule silently ignores source files named result-*](1-nix-bun-flake-s-unanchored-result-gitignore-rule-silently-ignores-source-files-named-result.md) - The .gitignore that seihou's nix-bun-flake module writes ignores result-* in every directory, so result-table.tsx and result-panel.tsx were never committed and a fresh clone could not build; nothing signalled it until a sandboxed nix build.

