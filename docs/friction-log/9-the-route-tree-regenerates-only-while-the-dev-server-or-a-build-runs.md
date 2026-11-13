---
type: Friction Entry
title: "The route tree regenerates only while the dev server or a build runs"
description: "Adding a file route leaves apps/web/src/routeTree.gen.ts stale until vite dev or vite build runs, so typecheck fails on links to the new route until a dev server is started briefly."
generated:
  by: "claude-code/claude-opus-5-5"
  at: "2026-11-13T05:19:50Z"
frictionId: FRIC-9
status: logged
impact: nuisance
kind: tooling
origin: "mori://shinzui/kansoku-ui"
affects: "mori://shinzui/kansoku-ui"
plan: "docs/plans/33-store-saved-analyses-through-the-server-boundary-and-open-them-as-tabs.md"
workaround: "Ran vite dev for 25 seconds to regenerate the tree"
---
# The route tree regenerates only while the dev server or a build runs

## Attempted

Add apps/web/src/routes/_shell/insights/$id.tsx and typecheck links.insight(id)

## Encountered

bunx tsr generate is not available; the generator runs only inside the Vite plugin

## Workaround

Ran vite dev for 25 seconds to regenerate the tree
