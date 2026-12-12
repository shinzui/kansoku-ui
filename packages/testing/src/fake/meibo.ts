/**
 * A fake Meibo directory (mori://shinzui/meibo) and its token endpoint, for tests of the optional
 * people enrichment (ADR-17). The routes and bodies follow Meibo's OpenAPI document at
 * `70d328d`: memberships list teams and roles only, never organizations, so organization
 * membership is read from the scope snapshot, which lists active members only.
 */

type Kind = "person" | "agent" | "service" | "team" | "org"

export interface FakePrincipal {
  principal_id: string
  kind: Kind
  handle: string
  display_name: string
  lifecycle: "active" | "paused" | "deactivated"
  /** The linked Shōmei subject. */
  sub?: string
  avatar?: boolean
  description?: string
}

/** Shōmei-shaped subjects of the fixture people. */
export const MEIBO_SUBJECTS = {
  ada: "user_01m9aaaaaaaaaaaaaaaaaaaaaa",
  grace: "user_01m9bbbbbbbbbbbbbbbbbbbbbb",
  paused: "user_01m9cccccccccccccccccccccc",
  outsider: "user_01m9dddddddddddddddddddddd",
  unlinked: "user_01m9eeeeeeeeeeeeeeeeeeeeee",
} as const

/** A 1×1 PNG and its strong ETag. */
export const MEIBO_AVATAR_PNG = Uint8Array.from(
  atob(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  ),
  (c) => c.charCodeAt(0),
)
export const MEIBO_AVATAR_ETAG = '"sha256:avatar-fixture"'

const p = (
  principal_id: string,
  kind: Kind,
  handle: string,
  display_name: string,
  extra: Partial<FakePrincipal> = {},
): FakePrincipal => ({ principal_id, kind, handle, display_name, lifecycle: "active", ...extra })

export function meiboFixture() {
  const principals: FakePrincipal[] = [
    p("org_00tan", "org", "tan", "TAN"),
    p("org_00other", "org", "other", "Another organization"),
    p("person_00ada", "person", "ada", "Ada Lovelace", {
      sub: MEIBO_SUBJECTS.ada,
      avatar: true,
      description: "Writes the analytical engine's programs",
    }),
    p("person_00grace", "person", "grace", "Grace Hopper", { sub: MEIBO_SUBJECTS.grace }),
    p("person_00paused", "person", "paused", "Paused Person", {
      sub: MEIBO_SUBJECTS.paused,
      lifecycle: "paused",
    }),
    p("person_00outsider", "person", "outsider", "Outside Person", {
      sub: MEIBO_SUBJECTS.outsider,
    }),
    p("person_00nolink", "person", "nolink", "Unlinked Person"),
    p("team_00eng", "team", "engineering", "Engineering"),
    p("team_00platform", "team", "platform", "Platform"),
    p("team_00secret", "team", "secret", "Secret team"),
    p("agent_00helper", "agent", "helper", "Helper agent"),
  ]
  const organizations: Record<string, string[]> = {
    org_00tan: [
      "person_00ada",
      "person_00grace",
      "person_00paused",
      "person_00nolink",
      "team_00eng",
      "team_00platform",
      "agent_00helper",
    ],
    org_00other: ["person_00outsider", "team_00secret"],
  }
  // Engineering nests Platform; the outsider is in both a tan team and another organization's.
  const teams: Record<string, string[]> = {
    team_00eng: ["person_00ada", "team_00platform", "agent_00helper", "person_00outsider"],
    team_00platform: ["person_00grace", "person_00nolink", "person_00paused"],
    team_00secret: ["person_00outsider", "person_00ada"],
  }
  return { principals, organizations, teams }
}

export interface FakeMeiboOptions {
  clientId?: string
  clientSecret?: string
  /** Answer every directory read with 503. */
  failing?: () => boolean
}

const view = (x: FakePrincipal) => ({
  principal_id: x.principal_id,
  kind: x.kind,
  handle: x.handle,
  display_name: x.display_name,
  lifecycle: x.lifecycle,
  description: x.description ?? null,
  profile: null,
  avatar: x.avatar
    ? {
        state: "present",
        digest: `sha256:${"a".repeat(64)}`,
        media_type: "image/png",
        width: 1,
        height: 1,
        byte_size: MEIBO_AVATAR_PNG.byteLength,
        updated_at: "2026-12-05T00:00:00Z",
        content_path: `/v1/principals/${x.principal_id}/avatar/content`,
      }
    : { state: "none" },
  datastore_id: "fake-datastore",
  source_position: 1,
})
const connection = <Node>(nodes: Node[], url: URL) => {
  const first = Math.min(Number(url.searchParams.get("first") ?? 50), 100)
  const start = Number(url.searchParams.get("cursor") ?? 0)
  const page = nodes.slice(start, start + first)
  const end = start + page.length
  return Response.json({
    edges: page.map((node, index) => ({ cursor: String(start + index + 1), node })),
    pageInfo: {
      hasNextPage: end < nodes.length,
      ...(end < nodes.length ? { endCursor: String(end) } : {}),
    },
  })
}

const envelope = (status: number, code: string) =>
  Response.json({ code, message: code }, { status })

/** A fetch-shaped handler serving `/oauth/token` and Meibo's read routes. */
export function createFakeMeibo(options: FakeMeiboOptions = {}) {
  const clientId = options.clientId ?? "meibo-reader"
  const clientSecret = options.clientSecret ?? "meibo-reader-secret"
  const directory = meiboFixture()
  const requests: string[] = []
  let issued = 0
  const tokens = new Set<string>()
  const byId = (id: string) => directory.principals.find((x) => x.principal_id === id)
  const expand = (teamId: string, seen = new Set<string>()): string[] =>
    (directory.teams[teamId] ?? []).flatMap((member) => {
      if (seen.has(member)) return []
      seen.add(member)
      return byId(member)?.kind === "team" ? expand(member, seen) : [member]
    })

  async function handler(request: Request): Promise<Response> {
    const url = new URL(request.url)
    const path = url.pathname
    requests.push(`${request.method} ${path}`)
    if (path === "/oauth/token" && request.method === "POST") {
      const basic = request.headers.get("authorization")?.replace(/^Basic /, "") ?? ""
      if (atob(basic) !== `${clientId}:${clientSecret}`) return envelope(401, "invalid_client")
      const token = `meibo-token-${++issued}`
      tokens.add(token)
      return Response.json({ access_token: token, token_type: "Bearer", expires_in: 3600 })
    }
    const bearer = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? ""
    if (!tokens.has(bearer)) return envelope(401, "unauthenticated")
    if (options.failing?.()) return envelope(503, "unavailable")
    let m: RegExpMatchArray | null
    if ((m = path.match(/^\/v1\/principals\/by-handle\/([^/]+)$/))) {
      const found = directory.principals.find((x) => x.handle === decodeURIComponent(m![1]!))
      return found ? Response.json(view(found)) : envelope(404, "principal_not_found")
    }
    if ((m = path.match(/^\/v1\/principals\/by-credential\/([^/]+)$/))) {
      const found = directory.principals.find((x) => x.sub === decodeURIComponent(m![1]!))
      return found ? Response.json(view(found)) : envelope(404, "credential_not_found")
    }
    if (
      (m = path.match(/^\/v1\/organizations\/([^/]+)\/scope-snapshot$/)) &&
      request.method === "POST"
    ) {
      const body = (await request.json()) as { kind?: string }
      if (body.kind !== "organization") return envelope(400, "malformed_scope")
      const members = directory.organizations[m[1]!]
      if (!members) return envelope(404, "principal_not_found")
      return Response.json({
        organization_id: m[1],
        scope: { kind: "organization" },
        members: members.filter((id) => byId(id)?.lifecycle === "active").toSorted(),
        directory_revision: 7,
        datastore_id: "fake-datastore",
        observed_at: "2026-12-05T00:00:00Z",
      })
    }
    if (path === "/v1/principals" && request.method === "GET") {
      const kind = url.searchParams.get("kind")
      const lifecycle = url.searchParams.get("lifecycle")
      // Meibo's `q`: the lower-cased handle or display name starts with it, as SQL `LIKE`.
      const q = url.searchParams.get("q")?.toLowerCase()
      return connection(
        directory.principals
          .filter((x) => (!kind || x.kind === kind) && (!lifecycle || x.lifecycle === lifecycle))
          .filter(
            (x) =>
              !q ||
              x.handle.toLowerCase().startsWith(q) ||
              x.display_name.toLowerCase().startsWith(q),
          )
          .map(view),
        url,
      )
    }
    if ((m = path.match(/^\/v1\/principals\/([^/]+)\/memberships$/))) {
      // Teams (and roles) only, as Meibo answers: never organizations.
      const id = m[1]!
      return connection(
        Object.entries(directory.teams)
          .filter(([, members]) => members.includes(id))
          .map(([team]) => ({ collection_id: team, collection_kind: "team", relation: "member" })),
        url,
      )
    }
    if ((m = path.match(/^\/v1\/principals\/([^/]+)\/credential$/)) && request.method === "GET") {
      const found = byId(m[1]!)
      if (!found) return envelope(404, "principal_not_found")
      if (!found.sub) return envelope(404, "credential_not_linked")
      return Response.json({
        principal_id: found.principal_id,
        shomei_sub: found.sub,
        linked_at: "2026-12-01T00:00:00Z",
      })
    }
    if ((m = path.match(/^\/v1\/principals\/([^/]+)\/avatar\/content$/))) {
      const found = byId(m[1]!)
      if (!found?.avatar) return envelope(404, "avatar_not_found")
      const headers = { etag: MEIBO_AVATAR_ETAG, "cache-control": "private, no-cache" }
      if (request.headers.get("if-none-match") === MEIBO_AVATAR_ETAG) {
        return new Response(null, { status: 304, headers })
      }
      return new Response(MEIBO_AVATAR_PNG, {
        headers: { ...headers, "content-type": "image/png" },
      })
    }
    if ((m = path.match(/^\/v1\/principals\/([^/]+)$/))) {
      const found = byId(m[1]!)
      return found ? Response.json(view(found)) : envelope(404, "principal_not_found")
    }
    if ((m = path.match(/^\/v1\/teams\/([^/]+)\/members$/))) {
      const id = m[1]!
      if (!directory.teams[id]) return envelope(404, "principal_not_found")
      const ids = url.searchParams.get("expand") === "true" ? expand(id) : directory.teams[id]!
      return connection(
        ids.map((member) => view(byId(member)!)),
        url,
      )
    }
    return envelope(404, "not_found")
  }

  return {
    handler,
    requests,
    directory,
    clientId,
    clientSecret,
    /** A `fetch` that answers from the fake, for in-process tests. */
    fetch: (async (input: RequestInfo | URL, init?: RequestInit) =>
      handler(new Request(input, init))) as typeof fetch,
  }
}

export type FakeMeibo = ReturnType<typeof createFakeMeibo>
