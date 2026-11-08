import { parseDate } from "@internationalized/date"
import { QueryClient } from "@tanstack/react-query"
import {
  createMemoryHistory,
  createRootRouteWithContext,
  createRoute,
  createRouter,
} from "@tanstack/react-router"
import { afterEach, expect, it, vi } from "vitest"

import { Route as ReportsRoute } from "@/routes/_shell/reports"
import { Route as HealthRoute } from "@/routes/_shell/reports/health"
import { Route as WebRoute } from "@/routes/_shell/reports/index"

import { resolveReport } from "./report-context"
import { reportPeriodPolicy, reportSearchSchema } from "./search"

const runMetric = vi.hoisted(() =>
  vi.fn(async () => ({ ok: true, data: { metric: "test", points: [] } })),
)
vi.mock("@/server/kansoku", () => ({ runMetric, getActiveConnectionId: async () => "default" }))
afterEach(() => {
  vi.useRealTimers()
  runMetric.mockClear()
})

it("an actual retained parent route load refreshes its UTC date and its child's prefetch after midnight", async () => {
  vi.useFakeTimers({ toFake: ["Date"] })
  vi.setSystemTime(new Date("2026-11-08T23:59:59Z"))
  const queryClient = new QueryClient()
  const root = createRootRouteWithContext<{ queryClient: QueryClient }>()()
  const beforeLoad = ReportsRoute.options.beforeLoad as () => { today: string }
  const parentLoader = ReportsRoute.options.loader as {
    staleReloadMode: "blocking"
    handler: (args: { context: { today: string } }) => { today: string }
  }
  const healthLoader = HealthRoute.options.loader as (args: unknown) => Promise<void>
  const webLoader = WebRoute.options.loader as (args: unknown) => Promise<void>
  const reports = createRoute({
    getParentRoute: () => root,
    path: "reports",
    beforeLoad: () => beforeLoad(),
    loader: {
      staleReloadMode: parentLoader.staleReloadMode,
      handler: ({ context }) => parentLoader.handler({ context }),
    },
    shouldReload: ReportsRoute.options.shouldReload === true,
    validateSearch: reportSearchSchema,
  })
  const health = createRoute({
    getParentRoute: () => reports,
    path: "health",
    loaderDeps: ({ search }) => search,
    loader: (args) => healthLoader(args),
  })
  const web = createRoute({
    getParentRoute: () => reports,
    path: "/",
    loaderDeps: ({ search }) => search,
    loader: (args) => webLoader(args),
  })
  const history = createMemoryHistory({
    initialEntries: ["/reports/health?from=2026-11-08&to=2026-11-09"],
  })
  const router = createRouter({
    routeTree: root.addChildren([reports.addChildren([health, web])]),
    history,
    context: { queryClient },
  })
  await router.load()
  const before = router.state.matches.find((match) => (match.routeId as string) === reports.id)!
    .loaderData as {
    today: string
  }
  expect(before.today).toBe("2026-11-08")
  vi.setSystemTime(new Date("2026-11-09T00:00:01Z"))
  await router.navigate({
    to: "/reports",
    search: { from: "2026-11-08", to: "2026-11-09" },
  } as never)
  const after = router.state.matches.find((match) => (match.routeId as string) === reports.id)!
    .loaderData as {
    today: string
  }
  expect(after.today).toBe("2026-11-09")
  const resolved = resolveReport(
    { from: "2026-11-08", to: "2026-11-09" },
    parseDate(after.today),
    reportPeriodPolicy("/reports"),
  )
  expect(resolved.notice).toBeUndefined()
  expect(resolved.current.to.toString()).toBe("2026-11-09")
  await router.navigate({
    to: "/reports/health",
    search: { from: "2026-11-09", to: "2026-11-10" },
  } as never)
  const latest = router.state.matches.find((match) => (match.routeId as string) === reports.id)!
    .loaderData as {
    today: string
  }
  expect(latest.today).toBe("2026-11-09")
  const calls = runMetric.mock.calls as unknown as [
    { data: { query: { from: string; to: string } } },
  ][]
  expect(
    calls.some(
      ([args]) => args.data.query.from === "2026-11-09" && args.data.query.to === "2026-11-10",
    ),
  ).toBe(true)
  queryClient.clear()
})
