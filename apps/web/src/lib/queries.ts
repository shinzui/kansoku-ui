import {
  type CohortDefinition,
  type CustomDefinition,
  KansokuError,
  type MetricQuery,
  normalizeQuery,
  type SavedMetric,
  toSearch,
  type UserDirectoryInput,
  type UserEventsInput,
} from "@kansoku-ui/api"
import { type QueryClient, queryOptions, useMutation, useQueryClient } from "@tanstack/react-query"

import {
  createCohort,
  createDefinition,
  deleteCohort,
  deleteDefinition,
  getCohort,
  getCohortSize,
  getDefinition,
  getHealth,
  getSchemaCatalog,
  getUser,
  getUserCounts,
  listCohortMembers,
  listCohorts,
  listConnections,
  listDefinitions,
  listUserEvents,
  listUsers,
  type PageInput,
  replaceCohortMembers,
  runMetric,
  updateCohort,
  updateDefinition,
} from "@/server/kansoku"

import { unwrap } from "./result"

/** Every key starts here, so caches never mix accounts. */
export const connectionKey = (connectionId: string) => ["kansoku", connectionId] as const

/** Permanent problems are guidance, not something to retry (kansoku ADR-9). */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (error instanceof KansokuError && !error.retryable) return false
  return failureCount < 2
}

export const metricQuery = (connectionId: string, query: MetricQuery) =>
  queryOptions({
    queryKey: [...connectionKey(connectionId), "metric", normalizeQuery(query)],
    queryFn: async () =>
      unwrap(await runMetric({ data: { connectionId, query: toSearch(query) } })),
    staleTime: 60_000,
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

/** One directory page; the input is kansoku's `/users` selection (EP-29). */
export const usersQuery = (
  connectionId: string,
  { page = {}, ...input }: UserDirectoryInput & { page?: PageInput },
) =>
  queryOptions({
    queryKey: [...connectionKey(connectionId), "users", "list", input, page],
    queryFn: async () => unwrap(await listUsers({ data: { connectionId, input, page } })),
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
