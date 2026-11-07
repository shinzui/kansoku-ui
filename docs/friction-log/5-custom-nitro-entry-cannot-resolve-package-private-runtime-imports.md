---
type: Friction Entry
title: "Custom Nitro entry cannot resolve package-private runtime imports"
description: "The Nitro template uses package-private runtime imports that fail when copied into the application entry, requiring an explicit build alias."
generated:
  by: "codex-cli/gpt-6.1-sol"
  at: "2026-11-07T16:11:44Z"
frictionId: FRIC-5
status: "accepted"
impact: detour
kind: interface
origin: "mori://shinzui/kansoku-ui"
affects: "https://github.com/nitrojs/nitro"
affectedVersion: "3.0.260903-beta"
plan: "docs/plans/21-configure-production-keep-alive-timeouts-for-gateway-connection-reuse.md"
workaround: "Resolve the installed Nitro package directory and alias #nitro/runtime to its dist/runtime/internal directory during production builds."
resolution: "The pinned Nitro entry relies on package-private imports; retain the explicit production-build alias and revisit it when upgrading Nitro."
amended:
  - by: "codex-cli/gpt-6.1-sol"
    at: "2026-11-07T16:15:18Z"
    change: "Accept the narrow installed-package runtime alias, documented in ADR-4 and covered by production artifact tests."
---
# Custom Nitro entry cannot resolve package-private runtime imports

## Attempted

Build the custom entry copied from the installed node-server template with bun run build.

## Encountered

Rolldown failed to resolve #nitro/runtime/error/hooks from apps/web/server/entry.mjs.

## Workaround

Resolve the installed Nitro package directory and alias #nitro/runtime to its dist/runtime/internal directory during production builds.
