import {
  type CohortDefinition,
  type CustomDefinition,
  KansokuError,
  type MetricQuery,
  normalizeQuery,
  toSearch,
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
  listCohortMembers,
  listCohorts,
  listConnections,
  listDefinitions,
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

export const definitionQuery = (connectionId: string, id: string) =>
  queryOptions({
    queryKey: [...connectionKey(connectionId), "definitions", "detail", id],
    queryFn: async () => unwrap(await getDefinition({ data: { connectionId, id } })),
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
