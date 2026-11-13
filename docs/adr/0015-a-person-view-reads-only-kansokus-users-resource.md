---
type: Architecture Decision Record
title: A person view reads only kansoku's users resource
description: The Users directory and profile show kansoku's identified users only through its read-only users resource and, for per-user charts, its user filter on metric routes; they show identity evidence as counts and declared properties only, and never build a person from aggregates, cohort member lists or writes.
docId: ADR-15
status: Accepted
date: 2026-11-13
timestamp: "2026-11-13T15:40:00Z"
generated:
  by: claude-code/claude-opus-5-5
  at: "2026-11-13T02:07:00Z"
---

# A person view reads only kansoku's users resource

## Context

[MasterPlan 6](../masterplans/6-build-the-users-directory-and-user-profile-pages.md) adds a
Users section: a directory of identified users and a page per user. Kansoku had no per-user read,
so two requests were filed: `mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-17` (a
users resource) and `mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-18` (selecting
one identified user on metric routes). IR-17 was delivered by
`mori://shinzui/kansoku/plans/67-read-identified-users-profiles-and-event-history`, whose
contract is recorded in kansoku's own `mori://shinzui/kansoku/okf/adrs/concepts/ADR-25`. Before it
existed, approximations were available and tempting: a directory assembled from cohort member
lists, a profile from a one-user static cohort, a user's traits guessed from `user:<trait>`
breakdowns. Identity is an analytical inference in kansoku
(`mori://shinzui/kansoku/okf/adrs/concepts/ADR-5`), not an authenticated fact, and a person's data
is the most sensitive thing the UI shows.

## Decision

- **Who a user is comes from kansoku's users resource only**: `/users` (directory),
  `/users/{id}` (profile), `/users/{id}/events` (history), `/users/{id}/hosts` (the sites a
  user's history is on) and `/users/activity-counts`, read through the Start server
  ([ADR-1](0001-the-start-server-is-the-only-kansoku-caller.md)) with the operations `users.list`,
  `users.get`, `users.events`, `users.hosts` and `users.counts` of `@kansoku-ui/api`.
- **A history is narrowed only by kansoku's terms, and its total is the site list's sum.** The
  history's event, site and period filters are kansoku's `event_name` and `host` terms and dates
  (`mori://shinzui/kansoku/plans/71-filter-a-user-s-event-history-by-site`); no row is hidden in
  the browser. Relay pages carry no total, and the profile's retained count includes bots that
  the history excludes, so "Showing N of M" takes M from `/users/{id}/hosts` read with the
  history's dates and event names: the selected sites' counts, or every entry's, including the
  entry for events without a site, when no site is selected. Kansoku guarantees that sum equals
  the paged history (`mori://shinzui/kansoku/okf/adrs/concepts/ADR-25`). Events without a site
  are a note, not a choice, since a host term never matches them. A kansoku without the site list
  answers 404 there: the site control is disabled with a reason, the selection is not sent, and
  the summary falls back to the page count.
  Per-user charts use IR-18's filter, delivered as the filter-only dimension `user_id` (`eq`, `neq`,
  `in` with at most 20 IDs) on the events, page-views, users, sessions, acquisition, revenue,
  feature-adoption and custom routes, and nothing else. A route that rejects it shows "Not available
  for a single user"; the UI never approximates such a figure.
- **The UI shows what kansoku returns and no more.** Identity evidence is shown as counts by kind
  (cookie, device, fingerprint, email_hmac, email_sha256); identifier values, hashes, `context`,
  raw payloads and undeclared properties are never requested or shown. History rows show only the
  declared scalar properties kansoku projects.
- **Nothing is reconstructed or written to read a person.** No directory from cohort member lists,
  no profile from one-user static cohorts, no traits inferred from aggregates, no stored copy of a
  user. A gap in the resource becomes a request to kansoku
  ([ADR-7](0007-what-the-ui-deliberately-does-not-do.md)).
- **Anonymous subjects are counted, never listed.** The directory lists identified users;
  anonymous visitors appear only as `users.counts`' `anonymous` figure.
- **Kansoku owns the wire, the UI owns the names.** `packages/api/src/wire/users.ts` translates
  kansoku's fields (`firstActivityAt`, `operation`, `identityEvidence`, `resolvedAnonymousCount`,
  ...) into the names screens use (`firstSeenAt`, `origin`, `evidence`,
  `stitchedAnonymousSubjects`, ...), so a wire change is absorbed in one module. Activity times
  are nullable: a user with identity events only has none.
- **The fake's users are a deterministic population** (`packages/testing/src/fake/users.ts`,
  `user-001` to `user-240`) served at the same routes with kansoku's validation codes, and
  behavioural cohort members are drawn from it, so every member the fake lists can be profiled
  ([ADR-5](0005-a-fake-kansoku-is-the-default-backend-and-a-real-one-gates-releases.md)). Its
  identified and anonymous counts add up to its `/metrics/users` answer, as kansoku's do.

Rejected: the approximations above, for the reasons in ADR-7; showing identifier values to make
evidence "useful", which would move the UI from analysis to identification.

## Consequences

Directory and profile screens depend on the users resource being present on a connection; a
kansoku without IR-17 answers 404 for `/users`, which the screens show as a problem rather than
falling back. Retention and erasure in kansoku change what the UI shows without any UI action.
