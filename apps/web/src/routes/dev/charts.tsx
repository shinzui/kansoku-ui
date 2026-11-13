import { metricResult } from "@kansoku-ui/api"
import {
  type ChartKind,
  MetricChart,
  PreviewChart,
  RankedTable,
  supportedKinds,
  toCsv,
} from "@kansoku-ui/charts"
import { createFileRoute, notFound } from "@tanstack/react-router"
import { useMemo } from "react"

import { type FixtureOf, SCENARIOS, type Scenario } from "./-scenarios"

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
    scenario: typeof search.scenario === "string" ? search.scenario : undefined,
  }),
  component: Gallery,
})

/** Retention fixtures recorded with a cohort period, which a chart cannot tell from the answer. */
const PERIOD_OF: Record<string, "week" | "month"> = {
  "retention.weekly": "week",
  "retention.monthly": "month",
}

const fixtureOf: FixtureOf = (name) => {
  const found = METRIC_FILES.find((file) => file.name === name)
  if (!found) throw new Error(`No fixture named ${name}`)
  return found.result
}

/** `?kind=` draws the same input another way, so a scenario's table is one parameter away. */
function ScenarioFigure({ scenario, kind }: { scenario: Scenario; kind: ChartKind | undefined }) {
  const built = useMemo(() => scenario.build(fixtureOf), [scenario])
  const header = toCsv(built.result).split("\r\n")[0]
  return (
    <figure data-testid={`scenario:${scenario.name}`} className="flex min-w-0 flex-col gap-1">
      <figcaption className="text-xs text-muted-foreground">
        {scenario.name} <span data-testid="scenario-csv-header">{header}</span>
      </figcaption>
      {built.preview && kind === undefined ? (
        // A card-sized frame, as on the Insights page.
        <div className="w-64 rounded-xl border bg-card p-3">
          <PreviewChart result={built.result} preview={built.preview} ariaLabel={scenario.name} />
        </div>
      ) : built.ranked && kind === undefined ? (
        <RankedTable
          result={built.result}
          dimension={built.ranked.dimension}
          columns={built.ranked.columns}
          {...(built.ranked.valueHeader ? { valueHeader: built.ranked.valueHeader } : {})}
          ariaLabel={scenario.name}
        />
      ) : (
        <MetricChart
          result={built.result}
          kind={kind ?? built.kind}
          {...(built.options ? { options: built.options } : {})}
          {...(built.grain ? { grain: built.grain } : {})}
          {...(built.query ? { query: built.query } : {})}
        />
      )}
    </figure>
  )
}

/** Every kind over every fixture: the contract check between the fake's shapes and the charts. */
function Gallery() {
  const { fixture, kind, scenario } = Route.useSearch()
  const selected = useMemo(
    () =>
      scenario === undefined
        ? METRIC_FILES.filter(({ name }) => fixture === undefined || name === fixture)
        : [],
    [fixture, scenario],
  )
  const scenarios = useMemo(
    () =>
      SCENARIOS.filter(({ name }) =>
        scenario === undefined ? fixture === undefined : name === scenario,
      ),
    [fixture, scenario],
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
                  <MetricChart
                    result={result}
                    kind={candidate}
                    grain="day"
                    {...(PERIOD_OF[name] ? { options: { retentionPeriod: PERIOD_OF[name] } } : {})}
                  />
                </figure>
              ))}
          </div>
        </section>
      ))}
      {scenarios.length > 0 ? (
        <section aria-labelledby="scenarios" className="flex flex-col gap-4">
          <h2 id="scenarios" className="text-sm font-medium">
            Scenarios
          </h2>
          <div className="grid gap-4 lg:grid-cols-2">
            {scenarios.map((one) => (
              <ScenarioFigure key={one.name} scenario={one} kind={scenario ? kind : undefined} />
            ))}
          </div>
        </section>
      ) : null}
    </main>
  )
}
