import { KansokuError, type MetricQuery, todayUtc } from "@kansoku-ui/api"
import { Button } from "@kansoku-ui/ui/components/button"
import { Card, CardContent, CardHeader, CardTitle } from "@kansoku-ui/ui/components/card"
import { useQuery } from "@tanstack/react-query"
import { createFileRoute, notFound } from "@tanstack/react-router"
import { useMemo } from "react"

import { useConnection } from "@/lib/connection"
import {
  healthQuery,
  metricQuery,
  userCountsQuery,
  userEventsQuery,
  userQuery,
  usersQuery,
} from "@/lib/queries"

export const Route = createFileRoute("/dev/api")({
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound()
  },
  component: DevApi,
})

function ErrorLine({ error }: { error: unknown }) {
  return error instanceof KansokuError ? (
    <p data-testid="problem">
      {error.code}: {error.detail}
    </p>
  ) : (
    <p data-testid="problem">{String(error)}</p>
  )
}

function DevApi() {
  const { active, all, switchTo } = useConnection()
  const health = useQuery(healthQuery(active.id))
  const query = useMemo<MetricQuery>(() => {
    const today = todayUtc()
    return {
      route: "events",
      from: today.subtract({ days: 7 }),
      to: today,
      timeGrain: "day",
      filters: [],
    }
  }, [])
  const events = useQuery(metricQuery(active.id, query))
  const lastThirty = useMemo(() => {
    const today = todayUtc()
    return { from: today.subtract({ days: 30 }).toString(), to: today.toString() }
  }, [])
  const counts = useQuery(userCountsQuery(active.id, lastThirty))
  const users = useQuery(usersQuery(active.id, { page: { first: 5 } }))
  const firstUser = users.data?.edges[0]?.node.userId
  const profile = useQuery({ ...userQuery(active.id, firstUser ?? ""), enabled: !!firstUser })
  const history = useQuery({
    ...userEventsQuery(active.id, firstUser ?? "", { page: { first: 5 } }),
    enabled: !!firstUser,
  })

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-4 p-8">
      <Card>
        <CardHeader>
          <CardTitle>Connections</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="flex flex-col gap-2">
            {all.map((connection) => (
              <li key={connection.id} className="flex items-center gap-2">
                <span>
                  {connection.name} — {connection.host}
                  {connection.id === active.id ? " (active)" : ""}
                </span>
                {connection.id === active.id ? null : (
                  <Button size="sm" variant="outline" onPress={() => void switchTo(connection.id)}>
                    Switch to {connection.name}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Health</CardTitle>
        </CardHeader>
        <CardContent>
          {health.error ? <ErrorLine error={health.error} /> : null}
          {health.data ? (
            <p data-testid="health">
              live: {health.data.live.state}, ready: {health.data.ready.state}
            </p>
          ) : null}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Events, last 7 days</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {events.error ? <ErrorLine error={events.error} /> : null}
          {events.data ? (
            <>
              <p data-testid="points">{events.data.points.length} points</p>
              <pre className="overflow-auto text-xs">
                {JSON.stringify(events.data.points.slice(0, 5), null, 2)}
              </pre>
            </>
          ) : null}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Users</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {Object.entries({ counts, users, profile, history }).map(([name, result]) =>
            result.error ? <ErrorLine key={name} error={result.error} /> : null,
          )}
          {counts.data ? (
            <p data-testid="dev-users-counts">
              last 30 days: {counts.data.identified} identified, {counts.data.anonymous} anonymous
            </p>
          ) : null}
          {users.data ? (
            <ul data-testid="dev-users-list" className="text-sm">
              {users.data.edges.map(({ node }) => (
                <li key={node.userId}>
                  {node.userId} — last seen {node.lastSeenAt ?? "never"}
                </li>
              ))}
            </ul>
          ) : null}
          {profile.data ? (
            <p data-testid="dev-user-profile">
              {profile.data.userId}: {profile.data.eventCount} events,{" "}
              {profile.data.stitchedAnonymousSubjects} stitched,{" "}
              {Object.keys(profile.data.traits).length} traits
            </p>
          ) : null}
          {history.data ? (
            <ul data-testid="dev-user-events" className="text-sm">
              {history.data.edges.map(({ node }) => (
                <li key={node.eventId}>
                  {node.occurredAt} {node.eventName}
                  {node.path ? ` ${node.path}` : ""}
                </li>
              ))}
            </ul>
          ) : null}
        </CardContent>
      </Card>
    </main>
  )
}
