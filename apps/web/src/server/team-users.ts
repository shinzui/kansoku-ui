import {
  type KansokuClient,
  KansokuError,
  type PageArgs,
  type UserDirectoryInput,
  type UserSummary,
} from "@kansoku-ui/api"
import type { MeiboDirectory, MeiboTeam } from "@kansoku-ui/api/server"

/**
 * The Users directory narrowed to a Meibo team (ADR-17). Kansoku's `/users` takes no user-ID
 * filter and must not learn about teams, so the server asks `/users` once per member subject,
 * with `search` set to the subject and every other page filter unchanged, keeps exact matches,
 * and orders the union as kansoku orders a page. The answer is one page: at most
 * `MAX_TEAM_SUBJECTS` members, which the directory marks `truncated` when the team has more.
 */
export interface TeamUsersPage {
  edges: { node: UserSummary; cursor: string }[]
  pageInfo: { hasNextPage: false; hasPreviousPage: false; startCursor: null; endCursor: null }
  team: MeiboTeam & { truncated: boolean }
}

const directoryUnavailable = () =>
  new KansokuError({
    status: 503,
    code: "directory_unavailable",
    title: "Directory unavailable",
    detail: "The Meibo directory could not be read, so the team filter cannot be applied.",
    retryable: true,
  })

/** kansoku's order: the chosen timestamp descending, null last, then the ID ascending. */
function compareUsers(order: UserDirectoryInput["order"]) {
  const at = (user: UserSummary) =>
    (order ?? "last_seen") === "last_seen" ? user.lastSeenAt : user.firstSeenAt
  return (left: UserSummary, right: UserSummary) => {
    const a = at(left)
    const b = at(right)
    if (a !== b) {
      if (a === null) return 1
      if (b === null) return -1
      return a < b ? 1 : -1
    }
    return left.userId < right.userId ? -1 : left.userId > right.userId ? 1 : 0
  }
}

/**
 * The kansoku users among `subjects`, under every other page filter: one `/users` request per
 * subject, `search` set to it, exact matches kept, in kansoku's page order.
 */
async function usersOf(
  client: KansokuClient,
  filters: Omit<UserDirectoryInput, "search">,
  subjects: readonly string[],
  concurrency: number,
): Promise<UserSummary[]> {
  const found: UserSummary[] = []
  let next = 0
  const lane = async () => {
    while (next < subjects.length) {
      const subject = subjects[next++] as string
      // oxlint-disable-next-line eslint/no-await-in-loop -- each lane takes its next subject in turn
      const page = await client.users.list({ ...filters, search: subject, first: 5 })
      found.push(...page.edges.map((edge) => edge.node).filter((user) => user.userId === subject))
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, subjects.length) }, lane))
  return found.toSorted(compareUsers(filters.order))
}

/**
 * The users the page's search names (ADR-17): `off` without a directory, `unavailable` when it
 * could not be read, in which case the page keeps kansoku's own matches. Otherwise the
 * directory's members whose name starts with the text, that kansoku lists under every other
 * page filter. The search text itself is not sent to kansoku.
 */
export type UsersByNameAnswer =
  | { state: "off" }
  | { state: "unavailable" }
  | { state: "ok"; users: UserSummary[] }

export async function listUsersByName(
  client: KansokuClient,
  directory: MeiboDirectory | null,
  input: UserDirectoryInput,
  text: string,
  concurrency = 8,
): Promise<UsersByNameAnswer> {
  if (directory === null) return { state: "off" }
  const answer = await directory.searchPeople(text)
  if (answer.state !== "ok") return { state: "unavailable" }
  const { search: _search, ...filters } = input
  const subjects = [...new Set(answer.matches.map((match) => match.subject))]
  return { state: "ok", users: await usersOf(client, filters, subjects, concurrency) }
}

export async function listTeamUsers(
  client: KansokuClient,
  directory: MeiboDirectory | null,
  input: UserDirectoryInput & PageArgs,
  teamId: string,
  concurrency = 8,
): Promise<TeamUsersPage> {
  if (directory === null) {
    throw new KansokuError({
      status: 400,
      code: "directory_off",
      title: "No directory",
      detail: "This server has no Meibo directory, so it cannot filter by team.",
      retryable: false,
    })
  }
  const answer = await directory.teamSubjects(teamId)
  if (answer.state === "not_found") {
    throw new KansokuError({
      status: 404,
      code: "team_not_found",
      title: "Team not found",
      detail: "The directory has no such team in this organization.",
      retryable: false,
    })
  }
  if (answer.state !== "ok") throw directoryUnavailable()
  const { first: _first, after: _after, last: _last, before: _before, search, ...filters } = input
  const needle = search?.toLowerCase()
  // The page's own ID search still applies, to the subjects themselves.
  const subjects = answer.subjects.filter(
    (subject) => needle === undefined || subject.toLowerCase().includes(needle),
  )
  const rows = await usersOf(client, filters, subjects, concurrency)
  return {
    edges: rows.map((node) => ({ node, cursor: node.userId })),
    pageInfo: { hasNextPage: false, hasPreviousPage: false, startCursor: null, endCursor: null },
    team: { ...answer.team, truncated: answer.truncated },
  }
}
