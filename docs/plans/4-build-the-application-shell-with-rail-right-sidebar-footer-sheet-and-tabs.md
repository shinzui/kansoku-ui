---
id: 4
slug: build-the-application-shell-with-rail-right-sidebar-footer-sheet-and-tabs
title: "Build the application shell with rail, right sidebar, footer, sheet, and tabs"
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
    - model: "claude-opus-5-5"
      harness: "claude-code"
      at: 2026-11-04T16:36:30Z
      mode: "implement"
      note: "EP-4 implemented: shell, right sheet, tab workspace, footer, shortcuts, formatting"
---

# Build the application shell with rail, right sidebar, footer, sheet, and tabs

This ExecPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.
Record friction met while implementing in the friction-log bundle as it occurs (see FRICTION.md).


## Purpose / Big Picture

The kansoku analytics UI has six sections — an overview, an explorer where analyses live in
tabs, cohorts, saved metrics, an event catalog, and settings — and the analyses themselves
need a configuration panel beside the chart, a place to inspect a detail without losing the
page, and a status line that always says which kansoku account is in use and whether it is
healthy. Before any analysis is built, the application needs that frame. This plan builds it.

After this plan, running `bun run dev` and opening `http://localhost:3000` shows the shell:
a narrow left **rail** with one icon per section; a **collapsible right sidebar** that any
page fills with its configuration panel and that collapses to a thin edge with one keypress;
a **sticky footer** showing the active connection, a health dot, when data was last
refreshed, a theme toggle, and the version; and a **right sheet**, an overlay that slides in
from the right to show a detail while the URL records that it is open. Under `/explore` sits
a **tab workspace**: a tab strip where analyses are opened, renamed, reordered, duplicated,
closed, and shown two at a time side by side, with every tab's state persisted across
reloads and the active tab mirrored into the address bar so a copied URL reproduces it. Every
page is a placeholder reading "Coming in a later plan", and the only tab kind is a placeholder
too — the point of this plan is that each later screen plan drops its components into a
finished, tested frame and inherits navigation, layout persistence, formatting, links, and
keyboard behaviour for free.

Nothing in this plan computes a metric. Its only calls to kansoku are the connection list
and the health probe, through small stand-ins that the data layer plan replaces.


## Progress

- [x] M1 — Layout and routes: rail, right sidebar, footer, and the pathless shell layout
  render at `http://localhost:3000` with a placeholder route file for every path in the
  MasterPlan's link map; the right sidebar's open state and width survive a reload because
  they are read from a cookie during server rendering.
  (2026-11-04: `layout.spec.ts` and `right-sidebar.spec.ts` pass; the SSR HTML carries `data-state="collapsed"` for the cookie.)
- [x] M2 — Right sheet: `registerSheet` / `useRightSheet` open a registered sheet kind, the
  URL gains `?sheet=<kind>:<ref>`, reloading restores it, Escape closes it, leaving the
  section drops it; the `about` sheet is the first registered kind.
  (2026-11-04: `sheet.spec.ts` passes, including reload, Escape, section change, and the unregistered-kind message.)
- [x] M3 — Tab workspace: tabs persist under `kansoku-ui.tabs.v1`, can be opened, closed,
  renamed, reordered by drag, duplicated, and split two-up; `/explore/$tabId` mirrors the
  active tab's state into search parameters and recreates a tab from an unknown URL; the
  `placeholder` kind proves the registry.
  (2026-11-04: `tabs.spec.ts` passes, including a copied URL recreating a tab in a fresh context and the skeleton in the server HTML.)
- [x] M4 — Footer, connections, health, theme: the connection switcher sets the active
  connection cookie, the health dot shows green, amber, and red against the fake, refresh-all
  invalidates every `["kansoku", connectionId]` query, the theme toggle round-trips through
  its cookie without a flash, and the settings page lists connections.
  (2026-11-04: `footer.spec.ts` passes green, amber, and red; refresh-all re-runs health; the theme survives a reload from the server.)
- [x] M5 — Shortcuts, links, formatting, and the Playwright suite: `]`, Escape, `Alt+1…9`,
  `Alt+T`, `Alt+W` work and never fire inside inputs; every route has a typed builder in
  `lib/links.ts`; `lib/format.ts` is unit-tested; `bun run test:e2e -- --project shell`
  passes.
  (2026-11-04: `bun run test:e2e` passes 43 specs including `shortcuts.spec.ts`; `format.test.ts`, `store.test.ts`, and `layout-cookies.test.ts` pass.)


## Surprises & Discoveries

- EP-2 landed first, so `shell/connection-stub.ts` was never created; the footer uses `@/lib/connection` and
  `@/lib/queries` directly.
- A tab closed in the workspace was brought straight back: until the navigation lands, its URL still parses as a
  shared link. The store remembers ids closed this session (`wasClosed`).
- The URL key for a tab's kind is `tabKind`, not `kind` as this plan's examples read, because EP-6 and EP-9 put the
  chart kind in a metric tab's state as `kind`. The mirror is `/explore/<uuid>?tabKind=placeholder&note=hello`.
- A React Aria menu throws "Cannot change the id of an item" when a conditional item changes id at the same position;
  conditional menu items need keys.
- Sonner's default hotkey is Alt+T, the shell's new-tab shortcut (`hotkey={["F6"]}`), and the floating router devtools
  toggle intercepted footer clicks, so Playwright's dev server sets `VITE_HIDE_DEVTOOLS`.
- `retainSearchParams` retains a key a link omits, so "rail links omit the sheet" needs an explicit
  `search={{sheet: undefined}}`; a section-change effect in `app-shell.tsx` catches every other navigation.
- There is no `generate-routes` script (EP-1 did not create one and `tsr` would be a second generator that could disagree
  with the Start plugin); the dev server and `vite build` regenerate `routeTree.gen.ts`.
- Playwright's dev server now gets `KANSOKU_CONNECTIONS` with a second connection at a closed port, which tests the switcher
  and the red state together instead of needing a separate project.


## Decision Log

- Decision: The collapsible right sidebar is a persistent, page-owned configuration panel;
  the rail alone navigates between sections; there is no left sidebar.
  Rationale: Fixed by the MasterPlan's Decision Log (an interpretation of the user's layout
  directive, flagged there for confirmation); if the panel moves to the left, only
  `shell/right-sidebar.tsx` and the layout grid change.
  Date: 2026-11-04

- Decision: Layout preferences — theme, right sidebar open state and width, active connection
  — live in cookies read during server rendering; the tab list lives in `localStorage` and is
  hydrated after mount behind a skeleton.
  Rationale: The application is server-rendered by TanStack Start, so a preference read from
  `localStorage` after hydration would flash the wrong layout; cookies are available to the
  server. The tab list can be large and is never needed for the first paint, so it stays
  client-side, and rendering a skeleton on the server avoids a hydration mismatch. This
  reverses the sibling console's choice (keiro-ui is a static bundle with no server).
  Date: 2026-11-04

- Decision: The right sheet is scoped to the current section: it is the `sheet` search
  parameter of the shell layout route, retained while navigating within a section and dropped
  when the section changes.
  Rationale: A sheet shows a detail in the context of the page that opened it; carrying it
  across sections would render, for instance, a data-point inspector over the cohort list. The
  URL still records it, which is what makes it bookmarkable.
  Date: 2026-11-04

- Decision: This plan creates placeholder route files for every path in the MasterPlan's
  link map, not only the section indexes.
  Rationale: TanStack Router types `Link` targets and search parameters from the route files
  that exist, so `lib/links.ts` is fully typed from day one and later plans replace a
  component rather than inventing a path.
  Date: 2026-11-04

- Decision: The connection list and the health probe are consumed through
  `apps/web/src/shell/connection-stub.ts`, which this plan implements locally and the data
  layer plan replaces with re-exports of its `listConnections`, `setActiveConnection`, `healthQuery`,
  `ConnectionProvider`, and `useConnection` without changing any consumer import.
  Rationale: The data layer plan may land after this one; the shell must be verifiable alone,
  exactly as keiro-ui's shell plan stubbed its client core.
  Date: 2026-11-04

- Decision: The right sidebar is a plain `<aside>` with a pointer- and keyboard-driven handle rather than a `ResizablePanel`;
  `resizable` is used for the split view only.
  Rationale: The plan's fallback, taken further: a panel group measures in the browser, so a pixel width from the cookie would
  not reach the first HTML, which is what the cookie is for. See [ADR-2](../adr/0002-the-shell-owns-layout-sheets-and-the-tab-workspace.md).
  Date: 2026-11-04

- Decision: `lib/format.ts` fixes the `en-US` locale.
  Rationale: The page is server-rendered, and a server locale that differs from the browser's would mismatch during hydration.
  Date: 2026-11-04


## Outcomes & Retrospective

Complete on 2026-11-04. Every screen plan now has a finished frame: the rail, a page-owned right sidebar, the footer, a
URL-mirrored right sheet, and a tab workspace with a kind registry. `bun run test:e2e` covers it with 43 specs against the
fake. No friction entries were recorded under this plan. The durable decisions are in
[ADR-2](../adr/0002-the-shell-owns-layout-sheets-and-the-tab-workspace.md).


## Context and Orientation

This repository is the kansoku analytics UI, a bun workspace described in the MasterPlan at
`docs/masterplans/1-build-the-kansoku-analytics-ui.md`; read its "Integration Points"
section, in particular the paragraphs "Workspace layout and package names", "The UI import
boundary", "Connection and credential boundary", and "Shell contracts", which this plan
implements word for word. The scaffolding plan
(`docs/plans/1-scaffold-the-workspace-design-system-and-application-skeleton.md`) has
produced `apps/web` (`@kansoku-ui/web`), a **TanStack Start** application — Start is the
full-stack framework over TanStack Router that renders routes on the server, hydrates them in
the browser, and lets server-only code be called from the browser through typed "server
functions" — with `apps/web/src/router.tsx` (the `getRouter()` factory creating a TanStack
Query client per request), `apps/web/src/routes/__root.tsx` (the document shell), a
placeholder index route, Tailwind 4, and `apps/web/src/shell/theme.tsx` (`ThemeProvider` and
`useTheme()`, light by default, with the preference in the cookie `kansoku-ui.theme`). It has
also produced `packages/ui` (`@kansoku-ui/ui`), the repository-owned copy of shadcn/ui's
React Aria components in the `aria-nova` style, with Paper Mono vendored and the neutral
colour tokens in `packages/ui/src/styles/globals.css`. Screens import primitives only from
`@kansoku-ui/ui/components/<name>`; `react-aria-components` is a dependency of
`packages/ui` alone. If a component this plan needs is missing, add it from inside
`packages/ui` with `bunx shadcn@4.23.0 add <name>` and commit the generated source. This
plan needs `sidebar`, `sheet`, `resizable`, `tooltip`, `button`, `kbd`, `dialog`,
`dropdown-menu`, `select`, `separator`, `skeleton`, `scroll-area`, `input`, `badge`, and
`sonner`; check `packages/ui/src/components/` and the aria base registry at
`/Users/shinzui/Keikaku/hub/ui-libraries/shadcn-ui-project/ui/apps/v4/registry/bases/aria/ui/`
for each one's props before relying on them.

Terms used below. The **rail** is a 48-pixel-wide vertical strip of icons at the left edge, one
per section, that never collapses. The **right sidebar** is a panel at the right edge whose
content the current page supplies; it can be collapsed to a thin strip and resized by
dragging. The **footer** is the sticky bar at the bottom of the viewport. The **right sheet**
is a modal overlay panel sliding in from the right (the shadcn `sheet` component). A **tab**
is one analysis in the workspace: `{id, kind, title, state}` where `kind` names the
component that renders it and `state` is that kind's own data. A **search parameter** is a
`?key=value` pair in the URL, which TanStack Router validates with a schema per route. A
**server function** is a function defined with `createServerFn` from `@tanstack/react-start`
that runs on the server and is callable from the browser. A **cookie read during SSR** means
the server reads the request's cookie (with `getCookie` from `@tanstack/react-start/server`)
inside a server function or route loader so the first HTML already reflects the preference.

The data layer plan (`docs/plans/2-build-the-server-side-kansoku-connection-and-typed-api-layer.md`)
will provide the server functions `listConnections`, `setActiveConnection`, and `getHealth`
and the query factory `healthQuery(connectionId)` under `apps/web/src/server/kansoku.ts`
and `apps/web/src/lib/queries.ts`. The fake kansoku
(`docs/plans/3-provide-a-fake-kansoku-server-and-recorded-fixtures-for-development-and-tests.md`)
listens on `http://127.0.0.1:8090` and answers `/health/live` and `/health/ready`; `POST
/__fake/health {"ready": false}` makes readiness fail so the amber state can be tested.

The sibling console `mori://shinzui/keiro-ui` built the same kind of shell for a static
bundle; its code at `/Users/shinzui/Keikaku/bokuno/keiro-ui/apps/console/src/shell/` and its
plan `/Users/shinzui/Keikaku/bokuno/keiro-ui/docs/plans/8-build-the-console-app-shell-navigation-and-command-palette.md`
record pitfalls this plan inherits: React Aria links do full page loads unless wrapped in
React Aria's `RouterProvider`, which `packages/ui` re-exports from
`components/router-provider.tsx` and which must be bound to TanStack Router's `navigate` and
`buildLocation` in `__root.tsx`; React 19 treats a `ref` prop on a function component
specially, so sheet components receive `entityRef`, not `ref`; the shadcn sidebar container
is `position: fixed`, so a sidebar beside a 48-pixel rail needs an explicit offset; and
keystrokes sent by Playwright right after `page.goto` can arrive before listeners attach, so
the e2e helpers wait for a rendered landmark first. Where keiro-ui persisted layout in
`localStorage` because it had no server, this plan uses cookies (see Decision Log), and the
shadcn sidebar's own cookie persistence (`SIDEBAR_COOKIE_NAME = "sidebar_state"` in
`packages/ui/src/components/sidebar.tsx`) is now usable — this plan reads that cookie on the
server and passes `defaultOpen` to `SidebarProvider`.

This repository has no local ADRs yet; the data layer plan writes the first (the credential
boundary). Cross-repository decisions that bind this plan:
`mori://shinzui/keiro-ui/okf/adrs/concepts/ADR-8` (shadcn/ui on the React Aria base with
Paper Mono as the single typeface; this repository adopts the same choice), and
`mori://shinzui/kansoku/okf/adrs/concepts/ADR-3` (a connection is one kansoku account whose
token stays on the server; the shell therefore only ever shows `{id, name, host}`). Record
friction with `bun agents/skills/exec-plan/record-friction.ts log --plan docs/plans/4-build-the-application-shell-with-rail-right-sidebar-footer-sheet-and-tabs.md …`
per `agents/skills/exec-plan/FRICTION.md`.


## Plan of Work

The shell lives under `apps/web/src/shell/`, the routes under `apps/web/src/routes/`, and
the shared helpers under `apps/web/src/lib/`:

```text
apps/web/src/
├── routes/
│   ├── __root.tsx                 document, providers, HeadContent, Toaster
│   ├── _shell.tsx                 pathless layout: validateSearch (sheet), AppShell
│   └── _shell/
│       ├── index.tsx              /            placeholder (EP-9 replaces)
│       ├── explore/
│       │   ├── index.tsx          /explore     redirects to the active or a new tab
│       │   └── $tabId.tsx         /explore/$tabId
│       ├── cohorts/index.tsx      /cohorts     placeholder (EP-8)
│       ├── cohorts/$id.tsx        /cohorts/$id
│       ├── saved-metrics/index.tsx   /saved-metrics
│       ├── saved-metrics/new.tsx     /saved-metrics/new
│       ├── saved-metrics/$id.tsx     /saved-metrics/$id
│       ├── events/index.tsx       /events      placeholder (EP-9)
│       ├── events/$name.tsx       /events/$name
│       └── settings.tsx           /settings    this plan
├── shell/
│   ├── app-shell.tsx              the grid: rail | content + footer | right sidebar
│   ├── navigation.ts              sections: id, title, href, icon
│   ├── rail.tsx
│   ├── right-sidebar.tsx          useRightSidebar, RightSidebarContent, cookie
│   ├── footer.tsx                 slots
│   ├── footer-widgets.tsx         ConnectionSwitcher, HealthDot, RefreshAll, ThemeToggle
│   ├── right-sheet.tsx            registerSheet, useRightSheet, RightSheetOutlet
│   ├── about-sheet.tsx            the first registered kind
│   ├── connection-stub.ts         listConnections / setActiveConnection / healthQuery
│   ├── layout-cookies.ts          read and write kansoku-ui.right-sidebar, sidebar_state
│   ├── shortcuts.tsx              useGlobalShortcuts, ShortcutsDialog, isTypingTarget
│   ├── search.ts                  shellSearchSchema (sheet) and the tab search union
│   ├── theme.tsx                  created by EP-1; reused unchanged
│   └── tabs/
│       ├── store.ts               persisted tab list, active id, split pair
│       ├── registry.ts            registerTabKind, tabKinds
│       ├── tab-strip.tsx
│       ├── tab-workspace.tsx      renders active (and split) tab components
│       └── placeholder-kind.tsx
└── lib/
    ├── links.ts
    ├── format.ts
    └── href.ts                    internal href ↔ {to, search} for React Aria links
```

**M1 — Layout and routes.** `routes/_shell.tsx` is a pathless layout route
(`createFileRoute("/_shell")`) with `validateSearch: shellSearchSchema` (a zod object with
optional `sheet: string`) and `search: {middlewares: [retainSearchParams(["sheet"])]}`, and
its component is `AppShell`. Every page route lives under `routes/_shell/` so it inherits the
layout; create all the files listed above, each exporting a `Route` whose component renders a
level-one heading with the page title and the text "Coming in a later plan" (the `$id`,
`$name`, and `$tabId` routes also echo their parameter). Regenerate the route tree with
`bun run --filter @kansoku-ui/web generate-routes` (EP-1's script wrapping the Start plugin's
generator) after adding files. `shell/navigation.ts` exports `sections` in rail order:
`overview` (`/`, `LayoutDashboard`), `explore` (`/explore`, `Compass`), `cohorts`
(`/cohorts`, `Users`), `saved-metrics` (`/saved-metrics`, `Bookmark`), `events` (`/events`,
`ListTree`), `settings` (`/settings`, `Settings`, pinned to the bottom), with
`sectionForPathname(pathname)` matching the longest href prefix. `rail.tsx` renders a
`<nav aria-label="Sections">` of 48 px with one `TooltipTrigger` + link per section, marking
the current one with `aria-current="page"`; links go through `lib/href.ts` so React Aria's
`RouterProvider` routes them client-side. `app-shell.tsx` lays out a full-height grid: the
rail, then a column holding the scrollable content area (`<Outlet />`) above the footer, then
the right sidebar. The right sidebar is the shadcn `Sidebar` with `side="right"` and
`collapsible="icon"` inside a `SidebarProvider` whose `open` is controlled by
`right-sidebar.tsx`; because the shadcn container is `position: fixed; right: 0`, give the
content column a right padding equal to the sidebar's current width (a CSS variable set on
the provider) so nothing hides under it, and set the icon-collapsed width to `3rem`.
`right-sidebar.tsx` exports `useRightSidebar()` returning `{open, setOpen, toggle, width,
setWidth}` from a React context fed by the layout route's loader: the loader calls a server
function `readLayoutCookies()` (in `layout-cookies.ts`, using `getCookie` from
`@tanstack/react-start/server`) that returns `{rightSidebarOpen: boolean, rightSidebarWidth:
number}` parsed from the cookie `kansoku-ui.right-sidebar` (JSON `{"open":true,"width":360}`,
defaults when absent or malformed; width clamped to 280..640) so the first HTML already has
the right layout; changes write the cookie from the browser with `document.cookie` (path `/`,
one-year max age) and update the context. `RightSidebarContent` renders its children into
the sidebar through a portal (`createPortal` into a `div` the sidebar owns, resolved after
mount); when no page renders it, the sidebar shows a muted "No options for this page" note.
Resizing uses `@kansoku-ui/ui/components/resizable`: the content column and the sidebar are
two `ResizablePanel`s in a horizontal `ResizablePanelGroup` with a `ResizableHandle`, and the
`onLayout` callback stores the sidebar's pixel width in the cookie — if the shadcn `Sidebar`'s
fixed positioning fights the panel group, drop the shadcn `Sidebar` for the right side and
render a plain `<aside>` inside the `ResizablePanel`, keeping only the `SidebarProvider`
conventions; record whichever you chose in the Decision Log. The footer is a 28-pixel bar
(`footer.tsx`) with named slots rendered left to right: connection, health, refreshed, a
flexible spacer, theme, version (`v${__APP_VERSION__} · ${__GIT_COMMIT__}`, both declared as
`define`s in `apps/web/vite.config.ts` with placeholder values `"0.0.0-dev"` and `"local"`
until the packaging plan supplies real ones; declare their types in
`apps/web/src/vite-env.d.ts`), and a shortcuts hint (`Kbd` `?`).

**M2 — Right sheet.** `right-sheet.tsx` keeps a module-level registry:
`registerSheet(kind, Component)` where `Component` receives `{entityRef: string, close: ()
=> void}`; `encodeSheet({kind, ref})` joins with the first colon and `decodeSheet` splits on
the first colon only (refs may contain colons). `useRightSheet()` reads the `sheet` search
parameter from the shell route (`getRouteApi("/_shell").useSearch`) and returns `{current,
open, close}`, where `open` and `close` navigate to `"."` with the search updated.
`RightSheetOutlet`, mounted once in `AppShell`, renders the shadcn `Sheet` (`side="right"`,
`isOpen` when `current` resolves to a registered kind) with the registered component inside;
an unregistered kind renders a small explanation ("No inspector registered for <kind>") rather
than nothing. Escape closes it (the sheet's own dismiss, wired to `close`). Because the
`sheet` parameter is retained only within the layout route and every rail link omits it,
changing sections drops it. The sheet's width is draggable between 360 px and 60 % of the
viewport with a pointer- and keyboard-driven separator (keiro-ui's `ResizeHandle` pattern)
and persisted in the cookie `kansoku-ui.sheet-width`. Register `about` (`about-sheet.tsx`:
the application name, version, commit, active connection host, and a link to the kansoku
documentation index at `../kansoku/docs/README.md`'s published location) so the sheet is
testable before any screen exists; the footer's version slot opens it.

**M3 — Tab workspace.** `tabs/registry.ts` exports `registerTabKind(kind, {label, icon,
searchSchema, component, createDefault})` and `tabKinds()`; `searchSchema` is a zod schema
for the kind's state as it appears in search parameters, `component` receives `{tab, update:
(state) => void}`, and `createDefault()` returns a fresh state. `tabs/store.ts` is a
`useSyncExternalStore` store persisted under `localStorage` key `kansoku-ui.tabs.v1` as
`{tabs: Tab[], activeId: string | null, splitId: string | null}` with `Tab = {id, kind,
title, state, createdAt}`; `getServerSnapshot` returns an empty store and the store is loaded
from `localStorage` in an effect after mount, exposing `hydrated: boolean` so the strip
renders a `Skeleton` row during server rendering and the first client render. Tab ids are
`crypto.randomUUID()`. Operations: `openTab(kind, state?, title?)` (returns the new tab's id and activates it), `closeTab(id)` (activating
the neighbour), `renameTab(id, title)`, `moveTab(id, toIndex)`, `duplicateTab(id)`,
`setActive(id)`, `setSplit(id | null)`, `updateState(id, state)`. `routes/_shell/explore/index.tsx`
redirects in its `beforeLoad` to `/explore/$tabId` for the active tab, or opens a placeholder
tab when none exists (client-side, after hydration — on the server render a skeleton).
`routes/_shell/explore/$tabId.tsx` validates its search with the union of every registered
kind's `searchSchema` wrapped as `{kind, ...state}` (`shell/search.ts` builds the union
lazily so kinds registered by later plans join automatically), and its component is
`TabWorkspace`: if `$tabId` names a known tab, it renders that tab's kind component and,
whenever the tab's state changes, navigates with `replace: true` so the search parameters
mirror the state; if `$tabId` is unknown but the search parameters parse, it creates a tab
with that id, kind, and state and renders it (this is how a shared URL opens); if neither, it
shows "This tab no longer exists" with a button to open a new one. The tab strip
(`tab-strip.tsx`) sits above the content area on `/explore/*` only: one button per tab with
its kind icon and title, a close affordance, a "new tab" menu listing `tabKinds()`,
inline rename on double-click, drag to reorder (pointer events with `moveTab`), a context
menu (`dropdown-menu`) with Duplicate, Rename, Split with this tab, Close, Close others; the
active tab has `aria-selected`. With `splitId` set, `TabWorkspace` renders the active and
split tabs side by side in a horizontal `ResizablePanelGroup`, each with its own strip
header, and the right sidebar shows the focused pane's panel. `placeholder-kind.tsx`
registers kind `placeholder` with state `{note: string}` rendering a text field bound to
`update`, so the URL mirror and persistence are testable now.

**M4 — Footer, connections, health, theme.** `connection-stub.ts` exports the three names the
data layer plan will own — `listConnections(): Promise<ConnectionSummary[]>`,
`setActiveConnection(id): Promise<void>`, `healthQuery(connectionId)` (a
`queryOptions` object), and `ConnectionProvider` with `useConnection()` returning
`{active, all, switchTo(id)}` (the shape `apps/web/src/lib/connection.tsx` will have) —
implemented as server functions that read `KANSOKU_BASE_URL` and
`KANSOKU_SERVICE_TOKEN` from the environment inside their handlers (one connection with id
`default`, name from `KANSOKU_CONNECTION_NAME` or the host), set the cookie
`kansoku-ui.connection`, and probe `${baseUrl}/health/live` and `/health/ready` without any
token (kansoku's health routes are public); `ConnectionSummary` is `{id, name, host}`. The
replacement step for the data layer plan is: turn this file into re-exports from
`@/server/kansoku` and `@/lib/queries`, leaving every importer unchanged. The active
connection id is read in the shell route loader (`readLayoutCookies` also returns it) and
provided through `ConnectionProvider` in `__root.tsx` as `{connections, activeId,
setActive}`. `footer-widgets.tsx` renders `ConnectionSwitcher` (a `Select`; one entry
disables it), `HealthDot` (a `useQuery(healthQuery(activeId))` with `refetchInterval:
30_000`; green when ready is ok, amber when live is ok but ready is not, red when the probe
throws; the dot has `aria-label` text and a tooltip with `failingSince`), `RefreshedAgo` (the
most recent `dataUpdatedAt` across `["kansoku", activeId]` queries, formatted with
`formatRelativeTime`, plus a button calling `queryClient.invalidateQueries({queryKey:
["kansoku", activeId]})`), and `ThemeToggle` (cycling light, dark, system through
`useTheme()`; EP-1's provider already writes the `kansoku-ui.theme` cookie and the root route
already reads it, so there is no flash). `routes/_shell/settings.tsx` lists the connections
with their hosts, marks the active one, and shows the theme choice.

**M5 — Shortcuts, links, formatting, Playwright.** `shortcuts.tsx` exports
`useGlobalShortcuts()` (mounted once in `AppShell`) handling `]` (toggle right sidebar),
`Escape` (close the sheet when open and no dialog is open), `Alt+1`…`Alt+9` (activate the
nth tab when on `/explore`), `Alt+T` (new placeholder tab, or the first registered
non-placeholder kind when one exists), `Alt+W` (close the active tab), and `?` (open
`ShortcutsDialog`), ignoring events whose target `isTypingTarget` (input, textarea, select,
contenteditable) and events with `defaultPrevented`. `lib/links.ts` exports `links` with
`overview()`, `explore(tabId?)`, `cohorts()`, `cohort(id)`, `savedMetrics()`,
`definitionNew(from?)` (the `/saved-metrics/new` page with the encoded `MetricQuery` as its
`from` search parameter), `definition(id)`, `events()`, `event(name)`, `settings()`, each
returning `{to, params?, search?}` typed against the route tree. `lib/format.ts` exports
`formatNumber(value, {compact?})` (locale-aware, compact above 10,000), `formatPercent(ratio,
digits = 1)`, `formatDuration(seconds)` (`42s`, `3m 10s`, `2h 05m`), `formatBucket(bucket,
grain)` (hour `14:00`, day `Jul 1`, week `Wk of Jul 1`, month `Jul 2026`, all UTC),
`formatDateRange(from, to)` (half-open input rendered as an inclusive human range `Jul 1 –
Jul 31, 2026`), and `formatRelativeTime(date, now)` (`just now`, `3 min ago`, `2 h ago`);
each has a vitest file beside it. `apps/web/e2e/shell/fixtures.ts` exports `test` (failing on
console errors, ignoring the fake's expected network noise), `gotoShell(page, path)` (waits
for the level-one heading and the rail), and `openTab(page, kind?)`. Specs under
`apps/web/e2e/shell/`: `layout.spec.ts` (every placeholder path renders; the rail marks the
current section), `right-sidebar.spec.ts` (toggle with `]`, reload keeps it collapsed, the
cookie exists, dragging changes the width and reload keeps it), `sheet.spec.ts` (open `about`
from the footer, URL has `sheet=about%3Aapp`, reload restores, Escape clears, navigating to
another section clears), `tabs.spec.ts` (open two placeholder tabs, type into one, reload
keeps both with their text, rename, reorder, duplicate, split shows two panes, copying the
URL of one tab into a fresh context recreates it), `footer.spec.ts` (connection name shown,
health dot green against the fake, amber after `POST /__fake/health {"ready":false}`, red
when `KANSOKU_BASE_URL` points at a closed port in a separate test project), and
`shortcuts.spec.ts` (shortcuts work; typing `]` into the placeholder's text field does not
toggle the sidebar).


## Concrete Steps

All commands run from the repository root inside `nix develop`. Start the fake and the
application:

```bash
bun run fake &
bun run dev
```

Expected output includes `fake kansoku listening on http://127.0.0.1:8090` and Vite's
`Local: http://localhost:3000/`. Open `http://localhost:3000/`; you should see the rail with
six icons, a heading "Overview", the text "Coming in a later plan", the right sidebar
showing "No options for this page", and the footer reading `default · 127.0.0.1:8090`, a
green dot, `refreshed just now`, the theme toggle, and `v0.0.0-dev · local`. Press `]`: the
sidebar collapses to a 3rem strip; reload: it stays collapsed. Inspect cookies in the browser
devtools: `kansoku-ui.right-sidebar` reads `{"open":false,"width":360}`.

Add components as needed from inside the UI package:

```bash
cd packages/ui && bunx shadcn@4.23.0 add dropdown-menu select skeleton scroll-area kbd
```

Regenerate the route tree after creating route files and run the checks:

```bash
bun run --filter @kansoku-ui/web generate-routes
bun run check
bun run test
```

Expected output: `check` is clean; `test` prints the `lib/format.test.ts`, `shell/tabs/store.test.ts`,
and `shell/right-sheet.test.ts` suites passing. Open the sheet by clicking the version in the
footer: the address bar shows `/?sheet=about%3Aapp`, and pressing Escape removes it. Open
`http://localhost:3000/explore`: it redirects to `/explore/<uuid>` with one placeholder tab;
press `Alt+T` twice, type `hello` into the second tab's field, and check the address bar reads
`/explore/<uuid>?kind=placeholder&note=hello`; reload and both tabs are back with the text.
Copy that URL into a private window: the tab is recreated with `hello`. Run the browser suite:

```bash
bun run test:e2e -- --project shell
```

Expected output ends with `N passed` where `N` is the number of specs (at least twelve) and
no failures. To see the amber health state while developing:

```bash
curl -sS -X POST http://127.0.0.1:8090/__fake/health -H 'content-type: application/json' -d '{"ready":false}'
```

and within thirty seconds the dot turns amber with a tooltip naming the failing check.


## Validation and Acceptance

M1: at `http://localhost:3000`, each of the eleven paths in the route list renders its
placeholder heading and the rail marks the matching section with `aria-current="page"`;
toggling the right sidebar and reloading preserves the state with no visible flash (the
server-rendered HTML already carries the collapsed layout — verify with `curl -s -H 'Cookie:
kansoku-ui.right-sidebar={"open":false,"width":360}' http://localhost:3000/ | grep -c
'data-state="collapsed"'` printing `1`); `bun run check` is clean.

M2: clicking the footer version opens the About sheet and the URL carries
`sheet=about%3Aapp`; reloading restores it; Escape clears the parameter; navigating to
`/cohorts` through the rail clears it; `/?sheet=nonsense%3Ax` renders the "No inspector
registered" message rather than a blank panel; the width handle drags and persists.

M3: the `tabs.spec.ts` behaviours listed in M5 pass; `localStorage` holds
`kansoku-ui.tabs.v1` with the expected JSON; the server-rendered HTML of `/explore/<id>`
contains the strip skeleton and no tab titles (no hydration warning in the console).

M4: the footer shows the stub connection; the dot is green against the fake, amber after the
`/__fake/health` call above, and red when the application is started with
`KANSOKU_BASE_URL=http://127.0.0.1:1`; clicking refresh-all re-runs the health query (visible
as a new entry in `GET /__fake/requests`); the theme toggle changes the `dark` class on
`<html>`, reload keeps it, and `curl -s -H 'Cookie: kansoku-ui.theme=dark'
http://localhost:3000/ | grep -c 'class="dark'` prints `1`; `/settings` lists the
connection.

M5: `bun run test` passes the formatting and store unit tests; `bun run test:e2e --
--project shell` passes; typing `]` into an input does not collapse the sidebar; `Alt+W` on
the last tab leaves an empty workspace with a "new tab" prompt rather than an error.

Required acceptance is everything above against the fake. Nothing in this plan is verified
against a real kansoku; the health probe's real-service behaviour is covered by the data
layer plan's checks.


## Idempotence and Recovery

Every step is repeatable. Clearing the browser's cookies and `localStorage` for
`localhost:3000` is the universal reset for layout and tabs; the store treats malformed
values as absent and falls back to defaults rather than throwing. Route files can be
recreated and the tree regenerated at any time. If the shadcn CLI generates a component that
fails the strict compiler options (keiro-ui met unused imports in `alert-dialog.tsx` and
`label.tsx`), delete the unused import and record the friction. If `generate-routes` and the
dev server's own generator disagree, stop the dev server, regenerate, and restart. If the
right sidebar's fixed positioning and the panel group conflict, apply the fallback in M1 and
record the decision.


## Interfaces and Dependencies

Hard prerequisite: the scaffolding plan
(`docs/plans/1-scaffold-the-workspace-design-system-and-application-skeleton.md`) complete —
`apps/web` with Start, Tailwind, the Query client in `getRouter()`, `shell/theme.tsx`, the
`generate-routes` script, the Playwright configuration; `packages/ui` with the aria-nova
components and Paper Mono. Soft prerequisite: the data layer plan
(`docs/plans/2-build-the-server-side-kansoku-connection-and-typed-api-layer.md`) — until it
lands, `shell/connection-stub.ts` provides `listConnections`, `setActiveConnection`, and
`healthQuery`; when it lands, that file becomes re-exports. The fake kansoku
(`docs/plans/3-provide-a-fake-kansoku-server-and-recorded-fixtures-for-development-and-tests.md`)
is needed for the health dot's green and amber states and for the Playwright `webServer`
configuration; if it is not yet available, run the footer specs against a real kansoku's
`/health/*` and skip the amber case, noting it in Progress.

This plan provides, under `apps/web/src/` and consumed by every screen plan: the layout and
route conventions (`routes/_shell.tsx`, one directory per section, placeholder files to
replace, `bun run --filter @kansoku-ui/web generate-routes`); `shell/navigation.ts`;
`shell/right-sidebar.tsx` (`useRightSidebar`, `RightSidebarContent`); `shell/right-sheet.tsx`
(`registerSheet`, `useRightSheet`, `SheetProps = {entityRef, close}`); `shell/tabs/registry.ts`
(`registerTabKind(kind, {label, icon, searchSchema, component, createDefault})`) and
`shell/tabs/store.ts` (`openTab`, `updateState`, …); `shell/footer.tsx` slots;
`shell/shortcuts.tsx` (`isTypingTarget`); `lib/links.ts` and `lib/format.ts` with the exact
names listed in M5; `lib/href.ts`; and the Playwright helpers `test`, `gotoShell`, `openTab`
in `apps/web/e2e/shell/fixtures.ts`. Libraries whose choice matters: `@tanstack/react-router`
and `@tanstack/react-start` (1.170.46 and 1.169.4 pins), `@tanstack/react-query` (5.105.0),
`react-resizable-panels` through `@kansoku-ui/ui/components/resizable`, `lucide-react` for
icons, `zod` for search schemas, and `@kansoku-ui/ui` for every primitive; the shell never
imports `react-aria-components` directly.
