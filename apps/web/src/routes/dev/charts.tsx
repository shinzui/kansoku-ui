import { metricResult } from "@kansoku-ui/api"
import { type ChartKind, MetricChart, supportedKinds, toCsv } from "@kansoku-ui/charts"
import { createFileRoute, notFound } from "@tanstack/react-router"
import { useMemo } from "react"

// A static `import.meta.env.DEV` guard lets the production build drop the fixtures entirely.
const fixtures: Record<string, unknown> = import.meta.env.DEV
  ? import.meta.glob("../../../../../packages/testing/fixtures/*.json", {
      eager: true,
      import: "default",
    })
  : {}

const METRIC_FILES = Object.entries(fixtures).flatMap(([path, body]) => {
  const parsed = metricResult.safeParse(body)
  const name = path.split("/").at(-1)?.replace(".json", "") ?? path
  return parsed.success ? [{ name, result: parsed.data }] : []
})

export const Route = createFileRoute("/dev/charts")({
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound()
  },
  validateSearch: (search: Record<string, unknown>) => ({
    fixture: typeof search.fixture === "string" ? search.fixture : undefined,
    kind: typeof search.kind === "string" ? (search.kind as ChartKind) : undefined,
  }),
  component: Gallery,
})

/** Every kind over every fixture: the contract check between the fake's shapes and the charts. */
function Gallery() {
  const { fixture, kind } = Route.useSearch()
  const selected = useMemo(
    () => METRIC_FILES.filter(({ name }) => fixture === undefined || name === fixture),
    [fixture],
  )
  return (
    <main className="flex flex-col gap-8 p-4">
      <h1 className="text-lg font-semibold">Chart gallery</h1>
      {selected.map(({ name, result }) => (
        <section key={name} aria-labelledby={`fixture-${name}`} className="flex flex-col gap-4">
          <h2 id={`fixture-${name}`} className="text-sm font-medium">
            {name} <span className="text-muted-foreground">({toCsv(result).length} CSV bytes)</span>
          </h2>
          <div className="grid gap-4 lg:grid-cols-2">
            {supportedKinds(result)
              .filter((candidate) => kind === undefined || candidate === kind)
              .map((candidate) => (
                <figure
                  key={candidate}
                  data-testid={`${name}:${candidate}`}
                  className="flex min-w-0 flex-col gap-1"
                >
                  <figcaption className="text-xs text-muted-foreground">{candidate}</figcaption>
                  <MetricChart result={result} kind={candidate} grain="day" />
                </figure>
              ))}
          </div>
        </section>
      ))}
    </main>
  )
}
