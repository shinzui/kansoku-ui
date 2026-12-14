import {
  type AnalysisInput,
  type AnalysisKind,
  type CohortDefinition,
  type CustomDefinition,
  KansokuError,
  type MetricQuery,
  normalizeQuery,
  type SavedAnalysis,
  type SavedMetric,
  toSearch,
  type UserDirectoryInput,
  type UserEventsInput,
  type UserHostsInput,
} from "@kansoku-ui/api"
import { type QueryClient, queryOptions, useMutation, useQueryClient } from "@tanstack/react-query"

import {
  createAnalysis,
  createCohort,
  createDefinition,
  deleteAnalysis,
  deleteCohort,
  deleteDefinition,
  getAnalysis,
  getCohort,
  getCohortSize,
  getDefinition,
  getHealth,
  getSchemaCatalog,
  getUser,
  getUserCounts,
  listAnalyses,
  listCohortMembers,
  listCohorts,
  listConnections,
  listDefinitions,
  listUserEvents,
  listUserHosts,
  listUsers,
  listUsersByName,
  type PageInput,
  replaceAnalysis,
  replaceCohortMembers,
  runMetric,
  runTeamMetric,
  snapshotMeiboTeamCohort,
  updateCohort,
  updateDefinition,
} from "@/server/kansoku"
import {
  describeMeiboTeam,
  listMeiboTeams,
  lookupPeople,
  meiboStatus,
  searchMeiboPeople,
} from "@/server/meibo"

import { unwrap } from "./result"

/** Every key starts here, so caches never mix accounts. */
export const connectionKey = (connectionId: string) => ["kansoku", connectionId] as const

/** Permanent problems are guidance, not something to retry (kansoku ADR-9). */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (error instanceof KansokuError && !error.retryable) return false
  // A missing resource, a missing route and a stale revision answer the same way every time.
  if (error instanceof KansokuError && [404, 405, 409].includes(error.status)) return false
  return failureCount < 2
}

export const metricQuery = (connectionId: string, query: MetricQuery) =>
  queryOptions({
    queryKey: [...connectionKey(connectionId), "metric", normalizeQuery(query)],
    queryFn: async () =>
      unwrap(await runMetric({ data: { connectionId, query: toSearch(query) } })),
    staleTime: 60_000,
  })

/**
 * A metric for one Meibo team: the server adds the members (ADR-17). A `team_unavailable` error
 * means the figure cannot be exact for this team, and the page says so instead.
 */
export const teamMetricQuery = (connectionId: string, query: MetricQuery, team: string) =>
  queryOptions({
    queryKey: [...connectionKey(connectionId), "team-metric", team, normalizeQuery(query)],
    queryFn: async () =>
      unwrap(await runTeamMetric({ data: { connectionId, query: toSearch(query), team } })),
    staleTime: 60_000,
    retry: false,
  })

export const cohortsQuery = (connectionId: string, page: PageInput = {}) =>
  queryOptions({
    queryKey: [...connectionKey(connectionId), "cohorts", "list", page],
    queryFn: async () => unwrap(await listCohorts({ data: { connectionId, page } })),
  })

export const cohortQuery = (connectionId: string, id: string) =>
  queryOptions({
    queryKey: [...connectionKey(connectionId), "cohorts", "detail", id],
    queryFn: async () => unwrap(await getCohort({ data: { connectionId, id } })),
  })

export const cohortMembersQuery = (
  connectionId: string,
  id: string,
  args: { from: string; to: string; page?: PageInput },
) =>
  queryOptions({
    queryKey: [...connectionKey(connectionId), "cohorts", "members", id, args],
    queryFn: async () =>
      unwrap(
        await listCohortMembers({
          data: { connectionId, id, from: args.from, to: args.to, page: args.page ?? {} },
        }),
      ),
  })

export const cohortSizeQuery = (
  connectionId: string,
  id: string,
  args: { from: string; to: string },
) =>
  queryOptions({
    queryKey: [...connectionKey(connectionId), "cohorts", "size", id, args],
    queryFn: async () =>
      unwrap(await getCohortSize({ data: { connectionId, id, from: args.from, to: args.to } })),
  })

export const definitionsQuery = (connectionId: string, page: PageInput = {}) =>
  queryOptions({
    queryKey: [...connectionKey(connectionId), "definitions", "list", page],
    queryFn: async () => unwrap(await listDefinitions({ data: { connectionId, page } })),
  })

/** kansoku's largest page of definitions, and how many pages `allDefinitionsQuery` follows. */
export const DEFINITIONS_PAGE_SIZE = 100
export const MAX_DEFINITION_PAGES = 10

/**
 * Every saved metric of the account, page after page (at most ten pages of a hundred). Its key is
 * under "definitions", so the definition mutations invalidate it with the paged lists.
 */
export const allDefinitionsQuery = (connectionId: string) =>
  queryOptions({
    queryKey: [...connectionKey(connectionId), "definitions", "all"],
    queryFn: async (): Promise<SavedMetric[]> => {
      const all: SavedMetric[] = []
      let after: string | undefined
      for (let index = 0; index < MAX_DEFINITION_PAGES; index += 1) {
        const page: PageInput =
          after === undefined
            ? { first: DEFINITIONS_PAGE_SIZE }
            : { first: DEFINITIONS_PAGE_SIZE, after }
        // oxlint-disable-next-line eslint/no-await-in-loop -- each page needs the previous cursor
        const result = unwrap(await listDefinitions({ data: { connectionId, page } }))
        all.push(...result.edges.map((edge) => edge.node))
        if (!result.pageInfo.hasNextPage || !result.pageInfo.endCursor) break
        after = result.pageInfo.endCursor
      }
      return all
    },
    staleTime: 60_000,
  })

export const definitionQuery = (connectionId: string, id: string) =>
  queryOptions({
    queryKey: [...connectionKey(connectionId), "definitions", "detail", id],
    queryFn: async () => unwrap(await getDefinition({ data: { connectionId, id } })),
  })

/** Every analyses key of a connection starts here; each analyses mutation invalidates it. */
export const analysesKey = (connectionId: string) =>
  [...connectionKey(connectionId), "analyses"] as const

export const analysesQuery = (connectionId: string, page: PageInput = {}, kind?: AnalysisKind) =>
  queryOptions({
    queryKey: [...analysesKey(connectionId), "list", page, kind ?? null],
    queryFn: async () =>
      unwrap(
        await listAnalyses({
          data: { connectionId, page, ...(kind === undefined ? {} : { kind }) },
        }),
      ),
  })

/** kansoku's largest page, and how many pages `allAnalysesQuery` follows (IR-19's 1,000 limit). */
export const ANALYSES_PAGE_SIZE = 100
export const MAX_ANALYSIS_PAGES = 10

/** The whole library, most recently updated first. */
export const allAnalysesQuery = (connectionId: string) =>
  queryOptions({
    queryKey: [...analysesKey(connectionId), "all"],
    queryFn: async (): Promise<SavedAnalysis[]> => {
      const all: SavedAnalysis[] = []
      let after: string | undefined
      for (let index = 0; index < MAX_ANALYSIS_PAGES; index += 1) {
        const page: PageInput =
          after === undefined ? { first: ANALYSES_PAGE_SIZE } : { first: ANALYSES_PAGE_SIZE, after }
        // oxlint-disable-next-line eslint/no-await-in-loop -- each page needs the previous cursor
        const result = unwrap(await listAnalyses({ data: { connectionId, page } }))
        all.push(...result.edges.map((edge) => edge.node))
        if (!result.pageInfo.hasNextPage || !result.pageInfo.endCursor) break
        after = result.pageInfo.endCursor
      }
      return all
    },
    staleTime: 30_000,
  })

export const analysisQuery = (connectionId: string, id: string) =>
  queryOptions({
    queryKey: [...analysesKey(connectionId), "detail", id],
    queryFn: async () => unwrap(await getAnalysis({ data: { connectionId, id } })),
  })

/**
 * The users whose directory name starts with the page's search text, under its other filters
 * (ADR-17). Asked only when the text could name a person; the answer is `off` without a directory.
 */
export const usersByNameQuery = (connectionId: string, input: UserDirectoryInput) => {
  const text = input.search?.trim() ?? ""
  return queryOptions({
    queryKey: [...connectionKey(connectionId), "users", "by-name", input],
    queryFn: async () => unwrap(await listUsersByName({ data: { connectionId, input, text } })),
    staleTime: 60_000,
    enabled: couldNamePeople(text),
  })
}

/** One directory page; the input is kansoku's `/users` selection (EP-29). */
export const usersQuery = (
  connectionId: string,
  { page = {}, team, ...input }: UserDirectoryInput & { page?: PageInput; team?: string },
) =>
  queryOptions({
    queryKey: [...connectionKey(connectionId), "users", "list", input, page, team ?? null],
    queryFn: async () =>
      unwrap(
        await listUsers({
          data: { connectionId, input, page, ...(team === undefined ? {} : { team }) },
        }),
      ),
    staleTime: 60_000,
  })

/** Shōmei-shaped analytics IDs: the only ones the directory is ever asked about (ADR-17). */
const SHOMEI_SUBJECT = /^user_[0-9a-hjkmnp-tv-z]{26}$/

/**
 * Who analytics IDs are in the Meibo directory. Not per connection: the directory is the
 * server's. Disabled when no ID could name a person, so other products' users cost nothing.
 */
export const peopleQuery = (ids: readonly string[]) => {
  const wanted = [...new Set(ids.filter((id) => SHOMEI_SUBJECT.test(id)))].toSorted().slice(0, 500)
  return queryOptions({
    queryKey: ["meibo", "people", wanted],
    queryFn: () => lookupPeople({ data: { ids: wanted } }),
    staleTime: 60_000,
    enabled: wanted.length > 0,
  })
}

/**
 * Whether typed text could name a person: two or more characters and not itself a Shōmei
 * subject. The server applies Meibo's own rules (`peopleSearchText`) on top.
 */
export function couldNamePeople(text: string): boolean {
  const trimmed = text.trim()
  return [...trimmed].length >= 2 && !SHOMEI_SUBJECT.test(trimmed)
}

/** Directory members found by name; never asked for text that could not name one. */
export const peopleSearchQuery = (text: string) => {
  const trimmed = text.trim().toLowerCase()
  return queryOptions({
    queryKey: ["meibo", "search", trimmed],
    queryFn: () => searchMeiboPeople({ data: { text: trimmed } }),
    staleTime: 60_000,
    enabled: couldNamePeople(trimmed),
  })
}

/** Whether the server has a directory configured; it never asks Meibo. */
export const meiboStatusQuery = () =>
  queryOptions({
    queryKey: ["meibo", "status"],
    queryFn: () => meiboStatus(),
    staleTime: Number.POSITIVE_INFINITY,
  })

export const meiboTeamQuery = (team: string) =>
  queryOptions({
    queryKey: ["meibo", "team", team],
    queryFn: () => describeMeiboTeam({ data: { team } }),
    staleTime: 60_000,
  })

export const meiboTeamsQuery = () =>
  queryOptions({
    queryKey: ["meibo", "teams"],
    queryFn: () => listMeiboTeams(),
    staleTime: 60_000,
  })

export const userQuery = (connectionId: string, userId: string) =>
  queryOptions({
    queryKey: [...connectionKey(connectionId), "users", "profile", userId],
    queryFn: async () => unwrap(await getUser({ data: { connectionId, userId } })),
    staleTime: 60_000,
  })

export const userEventsQuery = (
  connectionId: string,
  userId: string,
  { page = {}, ...args }: UserEventsInput & { page?: PageInput },
) =>
  queryOptions({
    queryKey: [...connectionKey(connectionId), "users", "events", userId, args, page],
    queryFn: async () =>
      unwrap(await listUserEvents({ data: { connectionId, userId, ...args, page } })),
    staleTime: 60_000,
  })

/** A user's site list; keyed apart from the history so a site selection never refetches it. */
export const userHostsQuery = (connectionId: string, userId: string, args: UserHostsInput) =>
  queryOptions({
    queryKey: [...connectionKey(connectionId), "users", "hosts", userId, args],
    queryFn: async () => unwrap(await listUserHosts({ data: { connectionId, userId, ...args } })),
    staleTime: 60_000,
  })

export const userCountsQuery = (connectionId: string, range: { from: string; to: string }) =>
  queryOptions({
    queryKey: [...connectionKey(connectionId), "users", "counts", range],
    queryFn: async () => unwrap(await getUserCounts({ data: { connectionId, ...range } })),
    staleTime: 60_000,
  })

export const schemaCatalogQuery = (connectionId: string) =>
  queryOptions({
    queryKey: [...connectionKey(connectionId), "schema-catalog"],
    queryFn: async () => unwrap(await getSchemaCatalog({ data: { connectionId } })),
    staleTime: 5 * 60_000,
  })

export const healthQuery = (connectionId: string) =>
  queryOptions({
    queryKey: [...connectionKey(connectionId), "health"],
    queryFn: async () => unwrap(await getHealth({ data: { connectionId } })),
    staleTime: 0,
    refetchInterval: 30_000,
  })

export const connectionsQuery = () =>
  queryOptions({
    queryKey: ["connections"],
    queryFn: () => listConnections(),
    staleTime: 5 * 60_000,
  })

/** The footer's refresh-all: everything cached for this account. */
export function invalidateConnection(queryClient: QueryClient, connectionId: string) {
  return queryClient.invalidateQueries({ queryKey: connectionKey(connectionId) })
}

function useCohortMutation<Variables, Result>(
  connectionId: string,
  mutationFn: (variables: Variables) => Promise<Result>,
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: [...connectionKey(connectionId), "cohorts"] }),
  })
}

function useDefinitionMutation<Variables, Result>(
  connectionId: string,
  mutationFn: (variables: Variables) => Promise<Result>,
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: [...connectionKey(connectionId), "definitions"] }),
  })
}

export const useCreateCohort = (connectionId: string) =>
  useCohortMutation(connectionId, async (definition: CohortDefinition) =>
    unwrap(await createCohort({ data: { connectionId, definition } })),
  )

export const useUpdateCohort = (connectionId: string) =>
  useCohortMutation(
    connectionId,
    async ({ id, definition }: { id: string; definition: CohortDefinition }) =>
      unwrap(await updateCohort({ data: { connectionId, id, definition } })),
  )

export const useDeleteCohort = (connectionId: string) =>
  useCohortMutation(connectionId, async (id: string) =>
    unwrap(await deleteCohort({ data: { connectionId, id } })),
  )

export const useReplaceCohortMembers = (connectionId: string) =>
  useCohortMutation(connectionId, async ({ id, userIds }: { id: string; userIds: string[] }) =>
    unwrap(await replaceCohortMembers({ data: { connectionId, id, userIds } })),
  )

/** Copies a Meibo team into its static cohort, or refreshes it (ADR-17). */
export const useSnapshotTeamCohort = (connectionId: string) =>
  useCohortMutation(connectionId, async (team: string) =>
    unwrap(await snapshotMeiboTeamCohort({ data: { connectionId, team } })),
  )

export const useCreateDefinition = (connectionId: string) =>
  useDefinitionMutation(connectionId, async (definition: CustomDefinition) =>
    unwrap(await createDefinition({ data: { connectionId, definition } })),
  )

export const useUpdateDefinition = (connectionId: string) =>
  useDefinitionMutation(
    connectionId,
    async ({ id, definition }: { id: string; definition: CustomDefinition }) =>
      unwrap(await updateDefinition({ data: { connectionId, id, definition } })),
  )

export const useDeleteDefinition = (connectionId: string) =>
  useDefinitionMutation(connectionId, async (id: string) =>
    unwrap(await deleteDefinition({ data: { connectionId, id } })),
  )

function useAnalysisMutation<Variables, Result>(
  connectionId: string,
  mutationFn: (variables: Variables) => Promise<Result>,
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    // A conflict or a deletion also means the cached list is stale.
    onSettled: () => queryClient.invalidateQueries({ queryKey: analysesKey(connectionId) }),
  })
}

export const useCreateAnalysis = (connectionId: string) =>
  useAnalysisMutation(connectionId, async (input: AnalysisInput) =>
    unwrap(await createAnalysis({ data: { connectionId, input } })),
  )

/** Replaces an analysis; `revision` is the one last read, and a stale one fails with 409. */
export const useReplaceAnalysis = (connectionId: string) =>
  useAnalysisMutation(
    connectionId,
    async ({ id, input, revision }: { id: string; input: AnalysisInput; revision: string }) =>
      unwrap(await replaceAnalysis({ data: { connectionId, id, input, revision } })),
  )

export const useDeleteAnalysis = (connectionId: string) =>
  useAnalysisMutation(connectionId, async ({ id, revision }: { id: string; revision: string }) =>
    unwrap(await deleteAnalysis({ data: { connectionId, id, revision } })),
  )
