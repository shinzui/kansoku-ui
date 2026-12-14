---
type: Architecture Decision Record
title: People may be named from an optional Meibo directory
description: When an operator configures a Meibo directory, the server names analytics IDs that are Shōmei subjects of one organization's active members (name, avatar, teams), finds those members by name, and filters the Users list by a Meibo team; other IDs are never sent to Meibo, kansoku learns nothing of people or teams, and an unconfigured or unreadable directory leaves every screen as it was.
docId: ADR-17
status: Accepted
date: 2026-12-11
timestamp: "2026-12-12T01:00:00Z"
generated:
  by: claude-code/claude-opus-5-5
  at: "2026-12-11T22:15:00Z"
---

# People may be named from an optional Meibo directory

## Context

On TAN Labs, the analytics user ID of an intranet visitor is their Shōmei subject (`user_…`), so
the Users list, a profile and a cohort's members show opaque IDs. TAN's directory of people and
teams is Meibo (`mori://shinzui/meibo`). The work is
`mori://tan/tan-ng-labs/plans/37-show-meibo-people-in-kansoku-ui`, under
`mori://tan/tan-ng-labs/masterplans/3-grow-meibo-into-the-tan-directory-on-labs`.
[ADR-15](0015-a-person-view-reads-only-kansokus-users-resource.md) keeps person views to kansoku's
users resource, and [ADR-7](0007-what-the-ui-deliberately-does-not-do.md) keeps kansoku's
endpoints unchanged. Kansoku serves several products, whose end users are not directory members.

## Decision

- **Optional and server-side.** Five `KANSOKU_UI_MEIBO_*` settings switch it on; with none set,
  no Meibo request is ever made. Some but not all set is a startup configuration error. Like
  kansoku's tokens ([ADR-1](0001-the-start-server-is-the-only-kansoku-caller.md)), the Meibo
  client secret and bearer stay on the server; avatars are proxied at
  `/api/meibo/avatar/<principal id>`.
- **Only Shōmei subjects are looked up.** An ID matching `^user_[0-9a-hjkmnp-tv-z]{26}$` may be
  sent to Meibo; no other ID ever is, so other products' user IDs never reach the directory.
- **Name search sends typed text, never an ID.** Users search, the Explore `user_id` picker and
  the static cohort editor send text a person typed (2 to 64 characters, not itself a Shōmei
  subject) to Meibo's prefix search. `%`, `_` and `\` are removed first, because Meibo passes the
  text to SQL `LIKE` unescaped. Matches are kept only when they are the organization's active
  members with a Shōmei subject, and they come back as those subjects. Kansoku still decides
  who is listed: the Users list asks `/users` once per matched subject under the page's other
  filters, as the team filter does, and marks the rows kansoku's own search did not find as
  "matched by name". The search text never reaches kansoku.
- **One organization.** Only the configured organization's active members (its scope snapshot)
  are named, teams included; avatars are served only for them. Anyone else reads as before.
- **Additive.** Kansoku's users resource still decides who is listed and what is shown about
  their activity; the directory adds a name, an avatar and teams beside the ID, which stays
  visible. The monogram remains the fallback, and an unreadable directory leaves bare IDs.
- **The team filter stays in this server.** Kansoku's `/users` takes no user-ID filter, and it must
  not learn about teams. The server expands the team to its members' subjects (at most 100) and asks
  `/users` once per subject with `search` set to it and every other filter unchanged, then orders
  the union as kansoku orders a page. The answer is one unpaged page; a larger team says that some
  members are not shown.

- **A team's analytics are kansoku's answers for its members.** The Teams section, shown only
  with a directory, measures a team by adding its members' subjects to a metric query as ORed
  `user_id in` terms of at most 20 IDs each. Kansoku answers one exact figure (sessions, page
  views, distinct users), never a sum of per-person answers, and never learns about teams. The
  browser names only the team; the server adds the members. A team whose members cannot be
  listed completely (over 100, or truncated), with no linked member, on a route without the
  `user_id` filter, or combined with a cohort is refused with `team_unavailable` and the page
  says why. At most 8 team metric requests run against kansoku at once per process.
  Reports takes the same team as a `team` search parameter, a "Meibo team" select shown only
  with a directory: every figure on every tab goes through the server's team path, and
  "Open in explorer" is hidden, because Explorer cannot express a team. A profile's teams
  link to their team pages.
- **A team may be copied into a cohort, on request.** Kansoku still does not learn about
  teams on its own. From the Cohorts page a person may copy a team into an ordinary static
  cohort named `Meibo team: <handle>`: the server creates it, or finds it by that exact name,
  and replaces its members with the team's subjects. The person then owns it like any other
  cohort, and it does not follow later team changes; its page offers a refresh, which
  replaces the members again. A truncated team, or a cohort of that name that is not static,
  is refused and nothing changes.

This narrows ADR-15: a person view may show directory facts about an ID, but never builds a person
from anything but kansoku's users resource.

## Consequences

- Name search matches the start of a handle or of the whole display name, as Meibo does:
  "ada" finds Ada Lovelace, "lovelace" does not.

- A filtered page costs one kansoku request per team member; acceptable for a team, not for a
  large population. A user-ID filter on kansoku's `/users` would replace it, as a request to
  kansoku.
- Names are shown to whoever the operator's gateway lets reach the UI.
- The fake Meibo in `@kansoku-ui/testing` follows Meibo's OpenAPI document; memberships list teams
  and roles only, so organization membership comes from the scope snapshot.
