import { z } from "zod"

/**
 * Optional enrichment of analytics user IDs from a Meibo directory (mori://shinzui/meibo), per
 * ADR-17. Server-only: it holds a client secret and mints bearer tokens.
 *
 * Only IDs shaped like a Shōmei subject (`user_` and 26 Crockford base32 characters) are ever
 * sent to Meibo; every other ID (another product's end users) is never looked up. People and
 * teams are limited to the members of one configured organization, read from its scope snapshot,
 * because Meibo's memberships read lists teams and roles, never organizations. Every answer is
 * cached in-process for a minute; failures are never cached, and any failure makes the whole
 * answer `unavailable`, so screens fall back to the bare ID and its monogram.
 */

/** A Shōmei subject, the only analytics ID that may name a directory person. */
export const SHOMEI_SUBJECT = /^user_[0-9a-hjkmnp-tv-z]{26}$/

export function isShomeiSubject(id: string): boolean {
  return SHOMEI_SUBJECT.test(id)
}

/** A Meibo principal ID, as routes and the avatar proxy accept it. */
export const PRINCIPAL_ID = /^[a-z]+_[0-9a-z]{1,64}$/

export interface MeiboConfig {
  baseUrl: string
  tokenUrl: string
  clientId: string
  clientSecret: string
  /** The organization's handle, e.g. `tan`. */
  organization: string
}

export const MEIBO_SETTINGS = [
  "KANSOKU_UI_MEIBO_URL",
  "KANSOKU_UI_MEIBO_TOKEN_URL",
  "KANSOKU_UI_MEIBO_CLIENT_ID",
  "KANSOKU_UI_MEIBO_CLIENT_SECRET",
  "KANSOKU_UI_MEIBO_ORGANIZATION",
] as const

function httpUrl(text: string): boolean {
  try {
    const url = new URL(text)
    return url.protocol === "http:" || url.protocol === "https:"
  } catch {
    return false
  }
}

/**
 * The directory settings, or null when none is set (the directory is off and no Meibo request is
 * ever made). Setting some but not all is a configuration error naming the missing settings; the
 * message never echoes a value.
 */
export function loadMeiboConfig(env: NodeJS.ProcessEnv = process.env): MeiboConfig | null {
  const value = (name: (typeof MEIBO_SETTINGS)[number]) => env[name]?.trim() || undefined
  const present = MEIBO_SETTINGS.filter((name) => value(name) !== undefined)
  if (present.length === 0) return null
  const missing = MEIBO_SETTINGS.filter((name) => value(name) === undefined)
  if (missing.length > 0) {
    throw new Error(
      `the Meibo directory is partly configured: set ${missing.join(", ")} too, or unset ${present.join(", ")}`,
    )
  }
  const config = {
    baseUrl: value("KANSOKU_UI_MEIBO_URL")!.replace(/\/+$/, ""),
    tokenUrl: value("KANSOKU_UI_MEIBO_TOKEN_URL")!,
    clientId: value("KANSOKU_UI_MEIBO_CLIENT_ID")!,
    clientSecret: value("KANSOKU_UI_MEIBO_CLIENT_SECRET")!,
    organization: value("KANSOKU_UI_MEIBO_ORGANIZATION")!,
  }
  if (!httpUrl(config.baseUrl)) throw new Error("KANSOKU_UI_MEIBO_URL must be an http or https URL")
  if (!httpUrl(config.tokenUrl)) {
    throw new Error("KANSOKU_UI_MEIBO_TOKEN_URL must be an http or https URL")
  }
  if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(config.organization)) {
    throw new Error("KANSOKU_UI_MEIBO_ORGANIZATION must be an organization handle")
  }
  return config
}

export interface MeiboTeam {
  id: string
  handle: string
  displayName: string
}

/** Who an analytics ID is in the directory. */
export interface MeiboPerson {
  principalId: string
  kind: "person" | "agent" | "service"
  handle: string
  displayName: string
  lifecycle: string
  avatar: "none" | "present"
  /** The directory's one-line description, when it has one. */
  description: string | null
  /** The person's teams inside the organization, by display name. */
  teams: MeiboTeam[]
}

/** Per ID: the person, or `unknown` when the ID is not an organization member's subject. */
export type PeopleAnswer =
  | { state: "off" }
  | { state: "unavailable" }
  | { state: "ok"; people: Record<string, MeiboPerson | "unknown"> }

export type TeamsAnswer =
  | { state: "off" }
  | { state: "unavailable" }
  | { state: "ok"; teams: MeiboTeam[] }

export type TeamSubjectsAnswer =
  | { state: "off" }
  | { state: "unavailable" }
  | { state: "not_found" }
  | { state: "ok"; team: MeiboTeam; subjects: string[]; truncated: boolean }

/** The most IDs one kansoku `user_id` `in` term takes (its IR-18). */
export const MAX_USER_IDS_PER_TERM = 20

/** One kansoku filter group: its terms are ORed, and the group is ANDed with the others. */
export interface UserIdGroup {
  terms: { dimension: "user_id"; op: "in"; value: string[] }[]
}

/**
 * A team as an exact kansoku user selection: its members' subjects as one filter group of
 * `user_id in` terms, at most `MAX_USER_IDS_PER_TERM` each. Never approximated (ADR-15): a team
 * the directory cannot list in full is `unavailable`, not a partial selection.
 */
export type TeamSelection =
  | { kind: "selection"; team: MeiboTeam; members: string[]; group: UserIdGroup }
  | { kind: "empty"; team: MeiboTeam }
  | { kind: "unavailable"; reason: "off" | "unavailable" | "not_found" | "truncated" }

/** The members' subjects as ORed `user_id in` terms, at most 20 IDs each, in a stable order. */
export function userIdGroup(subjects: readonly string[]): UserIdGroup | null {
  const sorted = [...new Set(subjects)].toSorted()
  if (sorted.length === 0) return null
  const terms: UserIdGroup["terms"] = []
  for (let start = 0; start < sorted.length; start += MAX_USER_IDS_PER_TERM) {
    terms.push({
      dimension: "user_id",
      op: "in",
      value: sorted.slice(start, start + MAX_USER_IDS_PER_TERM),
    })
  }
  return { terms }
}

export function teamSelectionOf(answer: TeamSubjectsAnswer): TeamSelection {
  if (answer.state !== "ok") return { kind: "unavailable", reason: answer.state }
  if (answer.truncated || answer.subjects.length > MAX_TEAM_SUBJECTS) {
    return { kind: "unavailable", reason: "truncated" }
  }
  const group = userIdGroup(answer.subjects)
  return group === null
    ? { kind: "empty", team: answer.team }
    : { kind: "selection", team: answer.team, members: [...answer.subjects].toSorted(), group }
}

/** A directory member found by name, and the analytics ID (Shōmei subject) they go by. */
export interface PersonMatch {
  subject: string
  person: MeiboPerson
}

export type PeopleSearchAnswer =
  | { state: "off" }
  | { state: "unavailable" }
  | { state: "ok"; matches: PersonMatch[] }

export interface MeiboDirectory {
  people(ids: readonly string[]): Promise<PeopleAnswer>
  /**
   * The organization's members whose handle or display name starts with `text` (Meibo's prefix
   * search), at most `MAX_PEOPLE_MATCHES`. Text `peopleSearchText` rejects is never sent.
   */
  searchPeople(text: string): Promise<PeopleSearchAnswer>
  teams(): Promise<TeamsAnswer>
  /** The Shōmei subjects of a team's organization members, nested teams flattened. */
  teamSubjects(teamId: string): Promise<TeamSubjectsAnswer>
  /** The team as an exact kansoku user selection; see `TeamSelection`. */
  teamSelection(teamId: string): Promise<TeamSelection>
  /** The avatar PNG of an organization member; 404 for anyone else, 503 on failure. */
  avatar(principalId: string, ifNoneMatch: string | null): Promise<Response>
}

/** The most IDs one people lookup takes; the rest are left out of the answer. */
export const MAX_PEOPLE_IDS = 500
/** The most subjects a team filter selects; a larger team is marked truncated. */
export const MAX_TEAM_SUBJECTS = 100
/** The most people one name search returns. */
export const MAX_PEOPLE_MATCHES = 20
/** How much of a name a search sends, in code points. */
export const MIN_PEOPLE_SEARCH = 2
export const MAX_PEOPLE_SEARCH = 64

/**
 * What a name search sends to Meibo, or null to send nothing. Meibo matches the start of the
 * lower-cased handle or display name with SQL `LIKE` and does not escape the text, so `%`, `_`
 * and `\` are dropped. An ID is not a name: a Shōmei-shaped text is never sent.
 */
export function peopleSearchText(raw: string): string | null {
  const trimmed = raw.trim()
  if (isShomeiSubject(trimmed)) return null
  const text = trimmed
    .replaceAll(/[%_\\]/g, "")
    .replaceAll(/\s+/g, " ")
    .toLowerCase()
  const length = [...text].length
  return length < MIN_PEOPLE_SEARCH || length > MAX_PEOPLE_SEARCH ? null : text
}
const MAX_PAGES = 20
const PAGE = 100

// The wire shapes this module reads, from Meibo's OpenAPI document (`docs/api/openapi.json`).
const avatarView = z.object({ state: z.string() }).loose()
const principalView = z
  .object({
    principal_id: z.string(),
    kind: z.string(),
    handle: z.string(),
    display_name: z.string(),
    lifecycle: z.string(),
    avatar: avatarView,
    description: z.string().nullish(),
  })
  .loose()
type PrincipalView = z.infer<typeof principalView>
const pageInfo = z.object({ hasNextPage: z.boolean(), endCursor: z.string().nullish() }).loose()
const connectionOf = <Node extends z.ZodType>(node: Node) =>
  z.object({ edges: z.array(z.object({ node })), pageInfo }).loose()
const principalPage = connectionOf(principalView)
const membershipPage = connectionOf(
  z.object({ collection_id: z.string(), collection_kind: z.string() }).loose(),
)
const scopeSnapshot = z
  .object({ organization_id: z.string(), members: z.array(z.string()) })
  .loose()
const credentialLink = z.object({ principal_id: z.string(), shomei_sub: z.string() }).loose()
const tokenResponse = z
  .object({ access_token: z.string().min(1), expires_in: z.number().optional() })
  .loose()

class Unavailable extends Error {}

const teamOf = (view: PrincipalView): MeiboTeam => ({
  id: view.principal_id,
  handle: view.handle,
  displayName: view.display_name,
})

type Cached<Value> = { value: Value; expires: number }

/** Run `work` over `items` with at most `limit` in flight; rejects on the first failure. */
async function pooled<Item>(
  items: readonly Item[],
  limit: number,
  work: (item: Item) => Promise<void>,
) {
  let next = 0
  const lane = async () => {
    while (next < items.length) {
      const item = items[next++] as Item
      // oxlint-disable-next-line eslint/no-await-in-loop -- each lane takes its next item in turn
      await work(item)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, lane))
}

const notFound = () => new Response(null, { status: 404, headers: { "cache-control": "no-store" } })
const unavailable = () =>
  new Response(null, { status: 503, headers: { "cache-control": "no-store" } })

export function createMeiboDirectory(options: {
  config: MeiboConfig
  fetch?: typeof fetch
  now?: () => number
  ttlMs?: number
  concurrency?: number
}): MeiboDirectory {
  const { config } = options
  const send = options.fetch ?? fetch
  const now = options.now ?? Date.now
  const ttl = options.ttlMs ?? 60_000
  const concurrency = options.concurrency ?? 8

  let token: Cached<string> | null = null
  let organization: Cached<string> | null = null
  let scope: Cached<ReadonlySet<string>> | null = null
  let teamList: Cached<MeiboTeam[]> | null = null
  const people = new Map<string, Cached<MeiboPerson | "unknown">>()
  const teams = new Map<string, Cached<MeiboTeam | null>>()
  const subjects = new Map<string, Cached<Extract<TeamSubjectsAnswer, { state: "ok" }> | null>>()
  const searches = new Map<string, Cached<PersonMatch[]>>()

  const fresh = <Value>(entry: Cached<Value> | null | undefined): entry is Cached<Value> =>
    entry !== null && entry !== undefined && entry.expires > now()
  const keep = <Value>(value: Value): Cached<Value> => ({ value, expires: now() + ttl })

  async function bearer(): Promise<string> {
    if (fresh(token)) return token.value
    const basic = Buffer.from(`${config.clientId}:${config.clientSecret}`).toString("base64")
    const response = await send(config.tokenUrl, {
      method: "POST",
      headers: {
        authorization: `Basic ${basic}`,
        "content-type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ grant_type: "client_credentials", scope: "meibo:read" }),
      signal: AbortSignal.timeout(5_000),
    }).catch(() => null)
    if (!response?.ok) throw new Unavailable("the token endpoint refused")
    const parsed = tokenResponse.safeParse(await response.json().catch(() => null))
    if (!parsed.success) throw new Unavailable("the token endpoint answered oddly")
    // Refresh a minute before it expires.
    const lifetime = Math.max(0, ((parsed.data.expires_in ?? 300) - 60) * 1_000)
    token = { value: parsed.data.access_token, expires: now() + lifetime }
    return token.value
  }

  /** One authenticated Meibo request; a 401 refreshes the token and retries once. */
  async function request(path: string, init: RequestInit = {}): Promise<Response> {
    for (let attempt = 0; ; attempt++) {
      const headers = new Headers(init.headers)
      // oxlint-disable-next-line eslint/no-await-in-loop -- a retry needs a fresh token first
      headers.set("authorization", `Bearer ${await bearer()}`)
      if (!headers.has("accept")) headers.set("accept", "application/json")
      // oxlint-disable-next-line eslint/no-await-in-loop -- the retry depends on this answer
      const response = await send(`${config.baseUrl}${path}`, {
        ...init,
        headers,
        signal: AbortSignal.timeout(5_000),
      }).catch(() => null)
      if (response === null) throw new Unavailable("Meibo did not answer")
      if (response.status === 401 && attempt === 0) {
        token = null
        continue
      }
      return response
    }
  }

  async function read<Schema extends z.ZodType>(
    schema: Schema,
    path: string,
    init?: RequestInit,
  ): Promise<z.infer<Schema> | null> {
    const response = await request(path, init)
    if (response.status === 404) return null
    if (!response.ok) throw new Unavailable(`Meibo answered ${response.status}`)
    const parsed = schema.safeParse(await response.json().catch(() => null))
    if (!parsed.success) throw new Unavailable("Meibo answered oddly")
    return parsed.data
  }

  async function paged<Node>(
    schema: z.ZodType<{
      edges: { node: Node }[]
      pageInfo: { hasNextPage: boolean; endCursor?: string | null }
    }>,
    path: string,
    query: Record<string, string> = {},
    maxPages = MAX_PAGES,
  ): Promise<{ nodes: Node[]; complete: boolean } | null> {
    const nodes: Node[] = []
    let cursor: string | undefined
    for (let pages = 0; pages < maxPages; pages++) {
      const params = new URLSearchParams({ ...query, first: String(PAGE) })
      if (cursor) params.set("cursor", cursor)
      // oxlint-disable-next-line eslint/no-await-in-loop -- each page needs the previous cursor
      const page = await read(schema, `${path}?${params}`)
      if (page === null) return null
      nodes.push(...page.edges.map((edge) => edge.node))
      if (!page.pageInfo.hasNextPage || !page.pageInfo.endCursor) return { nodes, complete: true }
      cursor = page.pageInfo.endCursor
    }
    return { nodes, complete: false }
  }

  async function organizationId(): Promise<string> {
    if (fresh(organization)) return organization.value
    const found = await read(
      principalView,
      `/v1/principals/by-handle/${encodeURIComponent(config.organization)}`,
    )
    if (found?.kind !== "org") throw new Unavailable("the organization is not in the directory")
    organization = keep(found.principal_id)
    return found.principal_id
  }

  /** The organization's active members, the only principals this module ever names. */
  async function members(): Promise<ReadonlySet<string>> {
    if (fresh(scope)) return scope.value
    const id = await organizationId()
    const snapshot = await read(
      scopeSnapshot,
      `/v1/organizations/${encodeURIComponent(id)}/scope-snapshot`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind: "organization" }),
      },
    )
    if (snapshot === null) throw new Unavailable("the organization has no scope snapshot")
    const value = new Set(snapshot.members)
    scope = keep(value)
    return value
  }

  async function team(id: string, visible: ReadonlySet<string>): Promise<MeiboTeam | null> {
    const known = teams.get(id)
    if (fresh(known)) return known.value
    let value: MeiboTeam | null = null
    if (visible.has(id)) {
      const view = await read(principalView, `/v1/principals/${encodeURIComponent(id)}`)
      if (view?.kind === "team" && view.lifecycle === "active") value = teamOf(view)
    }
    teams.set(id, keep(value))
    return value
  }

  async function person(
    id: string,
    visible: ReadonlySet<string>,
  ): Promise<MeiboPerson | "unknown"> {
    const view = await read(principalView, `/v1/principals/by-credential/${encodeURIComponent(id)}`)
    if (view === null || !visible.has(view.principal_id)) return "unknown"
    if (view.kind !== "person" && view.kind !== "agent" && view.kind !== "service") return "unknown"
    const held = await paged(
      membershipPage,
      `/v1/principals/${encodeURIComponent(view.principal_id)}/memberships`,
    )
    const teamIds = (held?.nodes ?? [])
      .filter((membership) => membership.collection_kind === "team")
      .map((membership) => membership.collection_id)
    const named = await Promise.all(teamIds.map((teamId) => team(teamId, visible)))
    return {
      principalId: view.principal_id,
      kind: view.kind,
      handle: view.handle,
      displayName: view.display_name,
      lifecycle: view.lifecycle,
      avatar: view.avatar.state === "present" ? "present" : "none",
      description: view.description?.trim() || null,
      teams: named
        .filter((candidate): candidate is MeiboTeam => candidate !== null)
        .toSorted((a, b) => a.displayName.localeCompare(b.displayName)),
    }
  }

  const directory: MeiboDirectory = {
    async people(ids) {
      const wanted = [...new Set(ids.filter(isShomeiSubject))].slice(0, MAX_PEOPLE_IDS)
      if (wanted.length === 0) return { state: "ok", people: {} }
      try {
        const visible = await members()
        const missing = wanted.filter((id) => !fresh(people.get(id)))
        await pooled(missing, concurrency, async (id) => {
          people.set(id, keep(await person(id, visible)))
        })
      } catch (error) {
        if (error instanceof Unavailable) return { state: "unavailable" }
        throw error
      }
      const answer: Record<string, MeiboPerson | "unknown"> = {}
      for (const id of wanted) answer[id] = people.get(id)?.value ?? "unknown"
      return { state: "ok", people: answer }
    },

    async searchPeople(raw) {
      const text = peopleSearchText(raw)
      if (text === null) return { state: "ok", matches: [] }
      const known = searches.get(text)
      if (fresh(known)) return { state: "ok", matches: known.value }
      try {
        const visible = await members()
        const params = new URLSearchParams({ q: text, lifecycle: "active", first: "50" })
        const page = await read(principalPage, `/v1/principals?${params}`)
        const candidates = (page?.edges ?? [])
          .map((edge) => edge.node)
          .filter(
            (view) =>
              (view.kind === "person" || view.kind === "agent" || view.kind === "service") &&
              visible.has(view.principal_id),
          )
          .slice(0, MAX_PEOPLE_MATCHES)
        const found: PersonMatch[] = []
        await pooled(candidates, concurrency, async (view) => {
          const link = await read(
            credentialLink,
            `/v1/principals/${encodeURIComponent(view.principal_id)}/credential`,
          )
          if (!link || !isShomeiSubject(link.shomei_sub)) return
          const cached = people.get(link.shomei_sub)
          const named = fresh(cached) ? cached.value : await person(link.shomei_sub, visible)
          if (!fresh(cached)) people.set(link.shomei_sub, keep(named))
          if (named !== "unknown") found.push({ subject: link.shomei_sub, person: named })
        })
        const matches = found.toSorted((a, b) =>
          a.person.displayName.localeCompare(b.person.displayName),
        )
        searches.set(text, keep(matches))
        return { state: "ok", matches }
      } catch (error) {
        if (error instanceof Unavailable) return { state: "unavailable" }
        throw error
      }
    },

    async teams() {
      if (fresh(teamList)) return { state: "ok", teams: teamList.value }
      try {
        const visible = await members()
        const listed = await paged(principalPage, "/v1/principals", {
          kind: "team",
          lifecycle: "active",
        })
        const value = (listed?.nodes ?? [])
          .filter((view) => view.kind === "team" && visible.has(view.principal_id))
          .map(teamOf)
          .toSorted((a, b) => a.displayName.localeCompare(b.displayName))
        teamList = keep(value)
        return { state: "ok", teams: value }
      } catch (error) {
        if (error instanceof Unavailable) return { state: "unavailable" }
        throw error
      }
    },

    async teamSelection(teamId) {
      return teamSelectionOf(await directory.teamSubjects(teamId))
    },

    async teamSubjects(teamId) {
      const known = subjects.get(teamId)
      if (fresh(known)) return known.value ?? { state: "not_found" }
      if (!PRINCIPAL_ID.test(teamId)) return { state: "not_found" }
      try {
        const visible = await members()
        const named = await team(teamId, visible)
        if (named === null) {
          subjects.set(teamId, keep(null))
          return { state: "not_found" }
        }
        // `expand=true` flattens nested teams into their own members.
        const roster = await paged(
          principalPage,
          `/v1/teams/${encodeURIComponent(teamId)}/members`,
          { expand: "true" },
        )
        const candidates = (roster?.nodes ?? []).filter(
          (view) => view.kind === "person" && visible.has(view.principal_id),
        )
        const unique = [...new Map(candidates.map((view) => [view.principal_id, view])).values()]
        const truncated = unique.length > MAX_TEAM_SUBJECTS || roster?.complete === false
        const found: string[] = []
        await pooled(unique.slice(0, MAX_TEAM_SUBJECTS), concurrency, async (view) => {
          const link = await read(
            credentialLink,
            `/v1/principals/${encodeURIComponent(view.principal_id)}/credential`,
          )
          if (link && isShomeiSubject(link.shomei_sub)) found.push(link.shomei_sub)
        })
        const value = { state: "ok" as const, team: named, subjects: found.toSorted(), truncated }
        subjects.set(teamId, keep(value))
        return value
      } catch (error) {
        if (error instanceof Unavailable) return { state: "unavailable" }
        throw error
      }
    },

    async avatar(principalId, ifNoneMatch) {
      if (!PRINCIPAL_ID.test(principalId)) return notFound()
      let upstream: Response
      try {
        const visible = await members()
        if (!visible.has(principalId)) return notFound()
        upstream = await request(
          `/v1/principals/${encodeURIComponent(principalId)}/avatar/content`,
          {
            headers: {
              accept: "image/png",
              ...(ifNoneMatch ? { "if-none-match": ifNoneMatch } : {}),
            },
          },
        )
      } catch (error) {
        if (error instanceof Unavailable) return unavailable()
        throw error
      }
      const etag = upstream.headers.get("etag")
      // Private: whoever reaches this UI is signed in through the operator's gateway.
      const headers: Record<string, string> = { "cache-control": "private, no-cache" }
      if (etag) headers.etag = etag
      if (upstream.status === 304) return new Response(null, { status: 304, headers })
      if (upstream.status === 404 || upstream.status === 403) return notFound()
      const type = upstream.headers.get("content-type")?.split(";")[0]?.trim()
      if (upstream.status !== 200 || type !== "image/png") return unavailable()
      return new Response(upstream.body, {
        status: 200,
        headers: { ...headers, "content-type": "image/png", "x-content-type-options": "nosniff" },
      })
    },
  }
  return directory
}
