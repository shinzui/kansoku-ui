---
type: Friction Entry
title: "The pre-commit lint hook reads untracked files"
description: "The pre-commit hook stashes unstaged changes but not untracked files, so oxlint errors in untracked drafts block a commit of unrelated staged files."
generated:
  by: "claude-code/claude-opus-5-5"
  at: "2026-11-13T05:19:52Z"
frictionId: FRIC-10
status: "accepted"
impact: nuisance
kind: tooling
origin: "mori://shinzui/kansoku-ui"
affects: "mori://shinzui/kansoku-ui"
plan: "docs/plans/33-store-saved-analyses-through-the-server-boundary-and-open-them-as-tabs.md"
workaround: "Fixed the lint error in the draft as well before committing"
resolution: "The hook is shared tooling; keeping untracked drafts lint-clean before a partial commit avoids it."
amended:
  - by: "claude-code/claude-opus-5-5"
    at: "2026-11-13T06:20:38Z"
    change: "Accepted at EP-33's completion: no recurrence once drafts were kept lint-clean"
---
# The pre-commit lint hook reads untracked files

## Attempted

Commit EP-33 M3's staged files while EP-34 drafts were untracked in the tree

## Encountered

oxlint failed on react(set-state-in-effect) in the untracked apps/web/src/features/insights/analysis-preview.tsx

## Workaround

Fixed the lint error in the draft as well before committing
