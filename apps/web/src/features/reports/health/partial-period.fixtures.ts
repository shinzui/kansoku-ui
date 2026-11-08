import { type MetricQuery, type MetricResult, metricResult } from "@kansoku-ui/api"

export interface DiagnosticEvent {
  day: string
  person: string
  session: string
  name: string
  dimensions: Record<string, string | number | boolean | null>
}

export function diagnostics(day = "2026-11-08"): DiagnosticEvent[] {
  const event = (name: string, person: string, page: string, extra = {}): DiagnosticEvent => ({
    day,
    person,
    session: `${day}-${person}`,
    name,
    dimensions: {
      is_bot: person === "bot",
      route: page,
      device_class: person === "desktop" ? "desktop" : "mobile",
      "session:channel": "organic_search",
      channel: name === "page_view" ? "organic_search" : "direct",
      "prop:message": "Failed to fetch",
      "prop:type": "TypeError",
      ...extra,
    },
  })
  return [
    event("page_view", "human", "/five"),
    event("page_view", "desktop", "/four"),
    event("page_view", "quiet", "/five"),
    event("page_view", "bot", "/bot"),
    event("client_error", "human", "/five"),
    event("client_error", "human", "/five"),
    event("client_error", "desktop", "/four"),
    ...Array.from({ length: 10 }, () => event("client_error", "bot", "/bot")),
    ...[100, 200, 300, 400, 500].map((value) =>
      event("web_vital", "human", "/five", { "prop:metric": "LCP", "prop:value": value }),
    ),
    ...[1000, 2000, 3000, 4000].map((value) =>
      event("web_vital", "desktop", "/four", { "prop:metric": "LCP", "prop:value": value }),
    ),
    ...Array.from({ length: 10 }, () =>
      event("web_vital", "bot", "/bot", { "prop:metric": "LCP", "prop:value": 99999 }),
    ),
  ]
}

/** An event oracle: dates, bot rules, filters, uniqueness and percentiles affect the answer. */
export function answerDiagnostics(query: MetricQuery, events: DiagnosticEvent[]): MetricResult {
  const from = query.from.toString()
  const to = query.to.toString()
  let selected = events.filter((event) => event.day >= from && event.day < to)
  if (query.route === "sessions") {
    const sessions = new Map<string, DiagnosticEvent[]>()
    for (const event of selected)
      sessions.set(event.session, [...(sessions.get(event.session) ?? []), event])
    selected = [...sessions.values()]
      .filter(
        (session) =>
          !session.some((event) => event.dimensions.is_bot) &&
          (!query.containsEvent ||
            session.some((event) => query.containsEvent?.includes(event.name))),
      )
      .map((session) => session[0]!)
  } else if (query.route === "custom") {
    selected = selected.filter((event) => query.events?.includes(event.name))
  } else throw new Error(`Unexpected diagnostic route ${query.route}`)
  selected = selected.filter((event) =>
    query.filters.every((group) =>
      group.terms.some((term) => {
        const value = event.dimensions[term.dimension]
        if (term.op === "eq") return value === term.value
        if (term.op === "set") return value !== null && value !== undefined
        if (term.op === "unset") return value === null || value === undefined
        throw new Error(`Unexpected fixture operator ${term.op}`)
      }),
    ),
  )
  const groups = new Map<
    string,
    { bucket: string | null; group: Record<string, string | null>; events: DiagnosticEvent[] }
  >()
  for (const event of selected) {
    const bucket =
      query.timeGrain === "none"
        ? null
        : query.timeGrain === "month"
          ? `${event.day.slice(0, 7)}-01`
          : event.day
    const group = Object.fromEntries(
      (query.groupBy ?? []).map((dimension) => [
        dimension,
        event.dimensions[dimension] === undefined ? null : String(event.dimensions[dimension]),
      ]),
    )
    const key = JSON.stringify([bucket, group])
    const entry = groups.get(key) ?? { bucket, group, events: [] }
    entry.events.push(event)
    groups.set(key, entry)
  }
  return metricResult.parse({
    metric: "diagnostics",
    points: [...groups.values()].map(({ bucket, group, events: samples }) => {
      let value = samples.length
      if (query.route === "custom" && query.aggregation === "unique_count")
        value = new Set(samples.map((event) => event.person)).size
      if (query.route === "custom" && query.aggregation === "percentile") {
        const values = samples
          .map((event) => Number(event.dimensions[`prop:${query.property}`]))
          .toSorted((a, b) => a - b)
        const index = (values.length - 1) * (query.quantile ?? 0.75)
        const low = Math.floor(index)
        value = values[low]! + (values[Math.ceil(index)]! - values[low]!) * (index - low)
      }
      return { bucket, group, value }
    }),
  })
}
