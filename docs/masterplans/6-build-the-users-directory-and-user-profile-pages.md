---
id: 6
slug: build-the-users-directory-and-user-profile-pages
title: "Build the Users directory and user profile pages"
kind: master-plan
created_at: 2026-11-12T23:39:30Z
intention: "intention_01m79211k6exp96qd67t2b3zmx"
provenance:
  created_by:
    model: "claude-opus-5-5"
    harness: "claude-code"
    at: 2026-11-12T23:39:30Z
  revisions:
    - model: "claude-opus-5-5"
      harness: "claude-code"
      at: 2026-11-13T00:56:29Z
      mode: "implement"
      note: "EP-30 In Progress after M1; IR-17 and IR-18 gates rechecked, not delivered"
    - model: "claude-opus-5-5"
      harness: "claude-code"
      at: 2026-11-13T02:23:22Z
      mode: "implement"
      note: "IR-17 delivered; EP-29, EP-30, EP-31 complete; EP-32 blocked on IR-18"
---

# Build the Users directory and user profile pages

This MasterPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.


## Vision & Scope


After this initiative, kansoku-ui has a **Users** section in its rail, at `/users`, beside Cohorts. It answers two questions an analyst asks about the people behind the numbers: who are our identified users, and what has this one user done?

The `/users` directory page shows, for the selected connection and a period (the last 30 complete UTC days by default): how many identified users were active, how many anonymous visitors were active, and the identified share; how the active users split by each governed trait (plan, role, country, signup source, initial plan, company size); and a paged table of identified users, most recently active first, with their current traits as columns and their first and last activity. The table can be searched by user ID, filtered by trait values and by a saved cohort, and reordered by first activity. Each row opens that user's page.

The `/users/$userId` profile page shows the user's current traits with when each was set, their first and last activity, how much evidence links their devices to them (counts by kind, never values), how many anonymous visitors were stitched to them, their organisation, and a paged, filterable history of their events newest first with each event's declared properties. Beyond that history, the page is enriched with charts that existing aggregate routes can draw once they can select one user: a calendar of active days, the events and pages they use most, the devices, browsers and countries of their sessions, the channel and landing page that first brought them, revenue, which key events they have reached, and which saved cohorts they belong to. "Open in Explore" carries the user selection into an explorer tab. Cohort member lists link to the profile.

This is modelled on Dataflare's People screen (local clone `/Users/shinzui/Keikaku/dashboards/glass-analytics`, file `packages/dashboard/src/pages/people.ts`), which the user asked for as inspiration, not a copy: its People/Cohorts toggle is not reproduced because kansoku-ui already has a Cohorts section, and its email-derived labels are not reproduced because kansoku stores no email trait.

Excluded: editing, merging or deleting users; showing identifier values, raw payloads, `context` or undeclared event properties; session replay; anonymous-visitor profiles (anonymous subjects are counted, never listed); organisation pages; per-user live updates (the Live screen of `docs/masterplans/5-support-a-live-view-of-current-events-and-page-views.md` covers live activity); export. Every figure comes from kansoku's published API through the Start server; nothing is reconstructed from aggregates or from writes such as one-user static cohorts.

Kansoku has no per-user read API today, which shapes the plan. Two improvement requests were filed on 2026-11-12 in kansoku's bundle and are external gates: `mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-17` (a users resource: directory, profile, per-user event history, identified and anonymous counts) and `mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-18` (a filter dimension selecting one identified user on metric routes).


## Decomposition Strategy


Four child plans, split by what each delivers and by which upstream request gates it.

EP-29 owns the boundary to IR-17's users resource: wire schemas, client operations, Start server functions, TanStack Query options, the fake kansoku's deterministic user population and its routes, and a real-service check. It is separate from the screens because two screens consume it and because its shape is decided by kansoku, not here; the same split worked for the Live screen (EP-27 and EP-28 of MasterPlan 5).

EP-30 is the directory page. Its first milestone needs nothing from kansoku that is not already shipped: the rail section, the route and period, the active-users headline and the trait breakdowns all come from `/metrics/users` with `timeGrain=none` and `groupBy=user:<trait>`. That milestone gives the section a real page now. Its later milestones add the table and the identified/anonymous tiles once EP-29 is complete.

EP-31 is the profile page as IR-17 alone can feed it: header, traits, identity and organisation card, and the event history. It also links cohort member lists and directory rows to the profile.

EP-32 enriches the profile with per-user charts. It is separate from EP-31 because it is gated on a different request (IR-18), touches different code (the query model's dimensions, the fake's metric filtering, the chart library's existing kinds), and can be verified on its own: the same profile, with charts that agree with the event history.

Alternatives rejected: one plan per screen including its API work, which would have two plans define the same wire schemas; one plan for everything, which would hide the two upstream gates in one Progress list; and building the directory from cohort member lists or the profile from one-user static cohorts, which writes state for a read and is the kind of workaround [ADR-7](../adr/0007-what-the-ui-deliberately-does-not-do.md) forbids.

ADRs consulted. [ADR-1](../adr/0001-the-start-server-is-the-only-kansoku-caller.md): browsers never call kansoku; every new read is a Start server function and query caches are scoped by connection. [ADR-2](../adr/0002-the-shell-owns-layout-sheets-and-the-tab-workspace.md): the new section drops into the shell's rail and frame; detail is a route, not a sheet, because a user page is linked and bookmarked. [ADR-3](../adr/0003-metricchart-is-the-single-chart-boundary.md): per-user charts go through `MetricChart` with existing kinds; absent data stays absent. [ADR-5](../adr/0005-a-fake-kansoku-is-the-default-backend-and-a-real-one-gates-releases.md): the fake gains a user population validated by the production wire schemas, and a real kansoku session gates release. [ADR-6](../adr/0006-one-component-package-on-react-aria-with-paper-mono.md): primitives come from `@kansoku-ui/ui`. [ADR-7](../adr/0007-what-the-ui-deliberately-does-not-do.md): gaps become requests to kansoku, never workarounds. [ADR-8](../adr/0008-a-chart-may-combine-several-aggregate-answers.md): the directory's identified share and the profile's panels may combine several bounded answers. [ADR-10](../adr/0010-key-events-are-kansoku-saved-ratio-metrics.md): the profile's key-event panel reads key events from saved metric definitions. [ADR-12](../adr/0012-only-health-reports-may-include-todays-unfinished-utc-day.md): aggregate figures on these pages use complete UTC days; resource reads (last activity, event history) are not aggregates and may show today's events. Upstream, `mori://shinzui/kansoku/okf/adrs/concepts/ADR-3` (service-token, account-scoped analytics), `mori://shinzui/kansoku/okf/adrs/concepts/ADR-5` (conservative identity resolution), `mori://shinzui/kansoku/okf/adrs/concepts/ADR-16` (governed current traits and erasure) and `mori://shinzui/kansoku/okf/adrs/concepts/ADR-19` (saved cohorts select identified users) define who counts as a user, what traits exist, and what erasure hides.


## Exec-Plan Registry


| # | Title | Path | Hard Deps | Soft Deps | Status |
|---|-------|------|-----------|-----------|--------|
| 29 | Integrate kansoku's users resource through the server boundary | [docs/plans/29-integrate-kansoku-s-users-resource-through-the-server-boundary.md](../plans/29-integrate-kansoku-s-users-resource-through-the-server-boundary.md) | External: kansoku IR-17 delivered | None | Complete |
| 30 | Build the Users directory page | [docs/plans/30-build-the-users-directory-page.md](../plans/30-build-the-users-directory-page.md) | M1: none. M2 onward: EP-29 | None | Complete |
| 31 | Build the user profile page with identity and event history | [docs/plans/31-build-the-user-profile-page-with-identity-and-event-history.md](../plans/31-build-the-user-profile-page-with-identity-and-event-history.md) | EP-29 | EP-30 M2 (directory rows link here) | Complete |
| 32 | Enrich the user profile with per-user activity charts | [docs/plans/32-enrich-the-user-profile-with-per-user-activity-charts.md](../plans/32-enrich-the-user-profile-with-per-user-activity-charts.md) | EP-31 M1; external: kansoku IR-18 delivered | None | Complete |

Status values: Not Started, In Progress, Complete, Cancelled.


## Dependency Graph


```text
kansoku IR-17 ──► EP-29 ──┬──► EP-30 M2..M3 (table, identified/anonymous tiles)
                          └──► EP-31 ──(M1: route and header)──► EP-32
EP-30 M1 (section, period, trait breakdowns) ── no prerequisite
kansoku IR-18 ───────────────────────────────────────────────────► EP-32
```

EP-29 needs IR-17 delivered because every schema it writes is kansoku's wire shape; building against the proposal would mean rewriting schemas and fake routes. "Delivered" means the request's `status` is `completed`, or its kansoku target plan's Progress shows the routes implemented and acceptance passed at kansoku HEAD; read both in the kansoku checkout (`../kansoku`, `docs/improvement-requests/` and `docs/plans/`) before calling the gate blocked, because kansoku has delivered requests before updating their status. A filed or accepted request, or a fake-only route, does not satisfy the gate.

EP-30 M1 has no prerequisite and can start now. EP-30 M2 and later need EP-29 complete for the directory and count operations. EP-31 needs EP-29 complete for the profile and history operations. EP-30 (after M1) and EP-31 can run in parallel. EP-31's soft dependency on EP-30 M2 is only the link from directory rows; whichever lands second wires it.

EP-32 needs EP-31 M1 (the `/users/$userId` route and page frame it adds panels to) and IR-18 delivered (the user filter dimension its queries send). It does not need the rest of EP-31. The same "delivered" test applies to IR-18.

Release gate: after all four plans are complete, one real-kansoku session (see `apps/web/e2e/real/session.spec.ts` and `docs/adr/0005-...`) seeds identified users with traits, stitched pre-login events and a few anonymous visitors, walks the directory and a profile in both themes, and its screenshots are read.


## Integration Points


**Users wire schemas and client operations.** EP-29 defines `packages/api/src/wire/users.ts` (directory row, profile, history row, identified/anonymous counts, and their Relay connections built with `connectionOf` from `packages/api/src/wire/relay.ts`) and a `users` namespace on the client in `packages/api/src/client.ts`, exported from `packages/api/src/index.ts`. EP-30 and EP-31 import these types and never write their own. If IR-17 delivers the counts as a `/metrics/users` grouping instead of a resource route, EP-29 still owns a typed helper that returns `{ identified, anonymous }` so EP-30 does not parse group keys itself.

**Server functions and query options.** EP-29 adds `listUsers`, `getUser`, `listUserEvents` and `getUserCounts` (names final in EP-29) to `apps/web/src/server/kansoku.ts`, and matching `usersQuery`, `userQuery`, `userEventsQuery` and `userCountsQuery` to `apps/web/src/lib/queries.ts`, keyed under `connectionKey(connectionId)` with a `"users"` segment. Screens use only these query options.

**Directory search model.** EP-29 defines the typed input for directory selection (range, search text, ordering, trait filters as `FilterTerm`s from `packages/api/src/query/filters.ts`, optional cohort inclusion) because it is the server function's validator. EP-30 owns the URL search schema of `/users` and maps it to that input.

**Fake user population.** EP-29 adds `packages/testing/src/fake/users.ts`, a deterministic population seeded from the existing `rng` in `packages/testing/src/fake/seed.ts`. Its identified users are `user-001` to `user-240`, and EP-29 changes `membersOf` in `packages/testing/src/fake/store.ts` so behavioural cohort members are drawn from that population (today it invents `user-01`-style IDs whose width varies with cohort size), so a cohort member link lands on a user the fake can profile. EP-32 extends the fake's metric routes to honour IR-18's user filter by drawing from this population, and must not change the population's IDs, traits or event histories that EP-30 and EP-31 tests assert.

**Section, routes and links.** EP-30 M1 adds the `users` section to `apps/web/src/shell/navigation.ts` (rail order: after Explore, before Cohorts), the `/users` route, and `links.users()` in `apps/web/src/lib/links.ts`. EP-31 adds `/users/$userId` and `links.user(id)`; it also turns cohort member entries in `apps/web/src/features/cohorts/members-preview.tsx` into links. Whichever of EP-30 M2 and EP-31 lands second links directory rows to `links.user`.

**Profile layout.** EP-31 owns `apps/web/src/features/users/profile/` and the page composition, and leaves a clearly named region below the identity cards and above the event history for EP-32's panels. EP-32 adds panels there and does not restyle EP-31's cards.

**User filter dimension.** EP-32 owns adding IR-18's dimension to `packages/api/src/query/dimensions.ts` and filter handling in `packages/api/src/query/filters.ts` and `bounds.ts`, so the explorer can carry it. No other plan touches the query model.

**Real-service check.** EP-29 owns the first producer/consumer proof: its milestone runs the client against a real kansoku at IR-17's delivering commit and validates a directory page, a profile, a history page and the counts with the production schemas before EP-30 M2 or EP-31 builds screens on them. EP-32 does the same for one filtered metric query before adding panels.

ADR candidates, to be written by the plan that settles them: who owns a person view and what it may show (EP-29: the UI shows kansoku's identified users only through the users resource and IR-18's filter, never identifier values or undeclared properties, and never builds a person from aggregates or writes); and the Users section's place in the rail beside Cohorts (EP-30, as an amendment to ADR-2's section list if that ADR enumerates sections).


## Progress


2026-11-12: All four children are complete. IR-17 was delivered by kansoku plan 67 (be4d38b) and IR-18 by plan 68 (2278725, `status: completed`; kansoku stopped its broad packaged acceptance early at its user's request, focused acceptance passed). Each gated plan's real check passed against a disposable kansoku, and the directory, profile and Activity section were walked against it. Only the release gate remains.

- [x] Release gate (2026-11-12): `apps/web/e2e/real/session.spec.ts`'s two Users steps (`-g "Users"`) passed against the production build (`node .output/server/index.mjs` on port 3100) and a disposable kansoku at 2278725 holding the `ep29` seed (three identified users with traits, one with a `/` in its ID, one identity-only user, stitched pre-login page views, an organisation, three anonymous visitors). The directory showed 3 identified + 3 anonymous = 6 active users; `user-001`'s profile showed its stitched visitor, and its Activity total (8) equalled its history. Light and dark screenshots of the directory and of `user-001` were read with no defect.


## Surprises & Discoveries


Kansoku at 2975714 has no per-user read: `docs/api/openapi.json` lists only ingest, `/metrics/*`, `/metric-definitions`, `/cohorts` (whose `/members` returns bare user IDs) and `/v1/schemas`, and the filter grammar has no user-ID dimension (`user:<name>` names governed traits only). Hence IR-17 and IR-18.

EP-30 M1 gave the fake realistic values for the six governed `user:` traits (it returned `alpha`/`beta` for all but `plan`). EP-29's user population should draw its traits from the same values in `packages/testing/src/fake/metrics/shared.ts`, so directory cells and breakdowns agree; see EP-30's Surprises & Discoveries.

Kansoku's governed traits are exactly plan, signup_source, initial_plan, country, role and numeric company_size (`../kansoku/docs/guides/query-metrics.md`, "Current person traits"). There is no email or name trait, so the user's label is their ID; Dataflare's "email, then id" labelling does not apply.


Kansoku's delivered users resource differs from the first draft of EP-29's types: activity times are nullable (identity-only users), organisation is one nullable membership rather than a list, and history rows' `source`, `sourceService` and `sessionId` are non-null. EP-29 absorbed this in `packages/api/src/wire/users.ts` and updated the Context of EP-30 and EP-31; see EP-29's Surprises & Discoveries.

EP-31's screenshots exposed that the fake gave every history event its own session; EP-31 regrouped the fake's histories into visits without changing user IDs, traits or activity extrema, which EP-32 must also preserve. Kansoku's `/users` rejects OR filters, so the directory sends one `in` term per trait (EP-30's Decision Log).

Kansoku's `/metrics/users` trait breakdowns count anonymous visitors under "Not set" (they have no traits), so on the real gate seed the plan breakdown read "Not set 4" for one traitless identified user plus three anonymous visitors. The breakdowns are captioned as active users, so this is honest; a reader comparing them with the identified-only table should expect it.

The fake's identified and anonymous counts are derived so they add up to its `/metrics/users` answer, but its trait breakdowns stay synthetic and do not sum to its 240-user population; screen tests must not assert that breakdowns agree with the table.

## Decision Log


- Decision: Name the section "Users" at `/users` and `/users/$userId`, with its own rail entry next to Cohorts.
  Rationale: The user chose it on 2026-11-12; it matches kansoku's `/metrics/users` and "identified users" wording. Cohorts keeps its section rather than becoming a tab of Users as in Dataflare.
  Date: 2026-11-12

- Decision: File kansoku IR-17 (users resource) and IR-18 (user filter on metric routes) rather than approximate either in the UI.
  Rationale: The user chose to file both on 2026-11-12. ADR-7 rules out workarounds; a directory built from cohort member lists cannot show traits or last activity, and one-user static cohorts write state for a read. Two requests because the resource reads and the aggregate filter are different kansoku surfaces that can ship independently.
  Date: 2026-11-12

- Decision: Split the per-user charts (EP-32) from the profile (EP-31), and give EP-30 an ungated first milestone.
  Rationale: The two are gated on different upstream requests; the directory's trait breakdowns need only shipped `/metrics/users` features, so the section can exist before IR-17 lands.
  Date: 2026-11-12


## Outcomes & Retrospective


Complete on 2026-11-12. kansoku-ui has a Users section: `/users` lists identified users with their traits and activity, counts identified and anonymous visitors, and breaks active users down by trait; `/users/<id>` shows a user's traits with their provenance, how kansoku linked them (counts only), stitched visitors, organisation, an Activity section of per-user charts and a session-grouped event history. Cohort member lists link to profiles, and the explorer can filter any accepting metric to chosen users. Every figure comes from kansoku's published API: the users resource (IR-17) and the `user_id` filter (IR-18), both filed by this initiative and delivered by kansoku plans 67 and 68 the same day. [ADR-15](../adr/0015-a-person-view-reads-only-kansokus-users-resource.md) records what a person view may show.

What worked: gating each integration plan on a real-service check before screens built on it. Recording real responses first caught three shape differences (nullable activity, one organisation, no OR filters) before the fake or the screens encoded the drafted shapes. The per-user fake answering from the same histories as the event list made "charts agree with the list" a testable property, and the real check confirmed it.

What reading screenshots caught that assertions did not, across EP-30, EP-31 and EP-32: identical "US" monograms, a session divider on every history row, overflowing property text, and a calendar stretched to one bar per weekday. The last required a small change in `packages/charts` (the calendar spans the query range and keeps at least 13 week columns), which kept the existing visual baselines unchanged.

No friction entries were recorded under this initiative.
