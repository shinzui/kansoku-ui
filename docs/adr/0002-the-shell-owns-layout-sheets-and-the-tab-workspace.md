---
type: Architecture Decision Record
title: The shell owns layout, sheets, and the tab workspace
description: Every screen drops into one frame whose layout preferences live in server-read cookies, whose detail inspector is a URL-mirrored right sheet scoped to a section, and whose analyses are tabs of registered kinds persisted in the browser with the URL as a mirror.
docId: ADR-2
status: Accepted
date: 2026-11-04
generated:
  by: claude-code/claude-opus-5-5
  at: 2026-11-04T17:30:00Z
---

# The shell owns layout, sheets, and the tab workspace

## Context

The analytics UI has six sections and several analysis kinds, built by different plans, that all need the
same frame: navigation, a configuration panel beside the chart, a way to inspect a detail without losing the
page, and a status line. Analyses must also persist and be shareable, though kansoku has no saved-chart API.
The application is server-rendered ([ADR-1](0001-the-start-server-is-the-only-kansoku-caller.md)), so anything
that affects the first paint must be readable on the server. The sibling console
(`mori://shinzui/keiro-ui`) kept layout in `localStorage` because it has no server; that does not transfer.

## Decision

- **Layout preferences are cookies read during server rendering**: `kansoku-ui.theme`,
  `kansoku-ui.right-sidebar` (JSON `{open, width}`), `kansoku-ui.sheet-width`, and `kansoku-ui.connection`. The
  first HTML already has the right layout. A malformed cookie is absent, never an error.
- **The rail alone navigates; the right sidebar configures.** The sidebar is a page-owned panel: a page renders
  `<RightSidebarContent>`, a portal, and the panel stays mounted while collapsed. It is a plain `<aside>` with a
  pixel width and a pointer- and keyboard-driven handle, not a `ResizablePanel`: a panel group measures in the
  browser, which would lose the server-rendered width this decision exists for.
- **The right sheet is a search parameter**, `?sheet=<kind>:<ref>`, so it is bookmarkable, and is scoped to a
  section: rail links omit it, and any other navigation across sections drops it. Screens register kinds with
  `registerSheet`.
- **Analyses are tabs of registered kinds.** `registerTabKind` at module scope in a feature's `register.ts`,
  imported from `apps/web/src/features/index.ts`, so the server and browser agree. Tabs persist in `localStorage`
  under `kansoku-ui.tabs.v1` and hydrate after mount behind a skeleton, because the list is never needed for the
  first paint.
- **A tab's state is the source of truth; the URL mirrors the active tab.** `/explore/$tabId?tabKind=<kind>&…`
  carries the kind's flat state, so a copied URL recreates the tab in a fresh browser. The kind's key is
  `tabKind`, not `kind`, because a metric tab's state has its own `kind` (the chart kind). A tab closed in this
  session is never re-adopted from its lingering URL.

## Consequences

Screen plans replace placeholder components and never create route files or invent layout. Adding an analysis is
one `registerTabKind` call. Moving the configuration panel to the left, if that reading of the layout directive is
overturned, touches only `shell/right-sidebar.tsx` and `shell/app-shell.tsx`.

Browser state is per-browser: there is no shared saved chart, deliberately, until kansoku offers one. A URL is how an
analysis is shared.

Server-rendered pages are visible before they are interactive, so browser tests wait for `html[data-hydrated]`
(set by the root route) before acting.
