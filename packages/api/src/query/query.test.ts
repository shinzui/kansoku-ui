import { CalendarDate, parseDate } from "@internationalized/date"
import { describe, expect, it } from "vitest"

import { validateBounds } from "./bounds"
import { formatDimension, isSessionDimension, parseDimension, userFilterGroup } from "./dimensions"
import { filterGroupToGrammar, filterGroupToJson, parseFilterGrammar } from "./filters"
import { acceptsSessionDimensions, METRIC_ROUTES, type MetricQuery } from "./model"
import { normalizeQuery } from "./normalize"
import { isPercentileQuery, percentileLabel, QUANTILE_PRESETS } from "./percentile"
import { rangePresets } from "./presets"
import {
  alignRetentionQuery,
  DEFAULT_RETENTION_OFFSETS,
  MAX_RETENTION_PERIOD_OFFSET,
  periodStart,
} from "./retention-period"
import { fromSearch, metricQuerySearchSchema, toSearch } from "./search"
import { toWireParams } from "./wire"

const july = { from: parseDate("2026-07-01"), to: parseDate("2026-08-01") }
const today = new CalendarDate(2026, 11, 4)

function problemsOf(query: MetricQuery): string[] {
  const result = validateBounds(query, today)
  return result.ok ? [] : result.problems.map((problem) => problem.field)
}

describe("toWireParams", () => {
  it("serializes the guide's filtered revenue example", () => {
    const params = toWireParams({
      ...july,
      route: "revenue",
      groupBy: ["source_service", "prop:plan"],
      filters: [
        { terms: [{ dimension: "prop:amount", op: "gt", value: 0 }] },
        { terms: [{ dimension: "prop:plan", op: "in", value: ["pro", "enterprise"] }] },
      ],
    })
    const expected = new URLSearchParams()
    expected.set("from", "2026-07-01")
    expected.set("to", "2026-08-01")
    expected.set("groupBy", "source_service,prop:plan")
    expected.append("filter", '{"dimension":"prop:amount","op":"gt","value":0}')
    expected.append("filter", '{"dimension":"prop:plan","op":"in","value":["pro","enterprise"]}')
    expect(params.toString()).toBe(expected.toString())
    expect(params.toString()).toContain("groupBy=source_service%2Cprop%3Aplan&filter=")
  })

  it("serializes the guide's paths example with a CSV exclude", () => {
    const params = toWireParams({
      ...july,
      route: "paths",
      filters: [],
      start: "signup_completed",
      steps: 4,
      top: 5,
      exclude: ["page_view", "page_leave"],
    })
    expect(params.toString()).toBe(
      "from=2026-07-01&to=2026-08-01&start=signup_completed&steps=4&top=5&exclude=page_view%2Cpage_leave",
    )
  })

  it("repeats a funnel's exclude and joins its steps with commas", () => {
    const params = toWireParams({
      ...july,
      route: "funnel",
      filters: [],
      steps: ["signup_started", "signup_completed"],
      window: 86_400,
      exclude: ["a", "b"],
    })
    expect(params.get("steps")).toBe("signup_started,signup_completed")
    expect(params.getAll("exclude")).toEqual(["a", "b"])
  })

  it("never sends a grain the route rejects", () => {
    const params = toWireParams({ ...july, route: "conversion", filters: [], timeGrain: "day" })
    expect(params.has("timeGrain")).toBe(false)
  })

  it("encodes an OR group as one filter parameter", () => {
    const params = toWireParams({
      ...july,
      route: "events",
      filters: [
        {
          terms: [
            { dimension: "source", op: "eq", value: "web" },
            { dimension: "source", op: "eq", value: "app" },
          ],
        },
      ],
    })
    expect(params.getAll("filter")).toEqual([
      '{"or":[{"dimension":"source","op":"eq","value":"web"},{"dimension":"source","op":"eq","value":"app"}]}',
    ])
  })

  it("omits the operand of set and unset", () => {
    const json = filterGroupToJson({ terms: [{ dimension: "user:plan", op: "set", value: "x" }] })
    expect(json).toEqual({ dimension: "user:plan", op: "set" })
  })
})

describe("filter grammar", () => {
  it.each([
    "prop:plan:eq:pro|prop:plan:eq:enterprise",
    "source:eq:web",
    "cohort:eq:3fa85f64-5717-4562-b3fc-2c963f66afa6",
    "organization:eq:workspace_123",
    "user:company_size:gt:2",
    "user:plan:set",
    'prop:plan:in:["pro","enterprise"]',
    'prop:code:eq:"123"',
    "session:channel:eq:organic_search",
    "session:country_code:unset",
  ])("round-trips %s", (text) => {
    expect(filterGroupToGrammar(parseFilterGrammar(text))).toBe(text)
  })

  it("reads shorthand operands as kansoku does", () => {
    expect(parseFilterGrammar("user:company_size:gt:2").terms[0]?.value).toBe(2)
    expect(parseFilterGrammar('prop:code:eq:"123"').terms[0]?.value).toBe("123")
    expect(parseFilterGrammar("host:eq:a:b").terms[0]?.value).toBe("a:b")
    expect(parseFilterGrammar("prop:paid:eq:true").terms[0]?.value).toBe(true)
  })

  it("uses the JSON form when an operand contains a pipe, and reads it back", () => {
    const group = { terms: [{ dimension: "prop:note", op: "eq" as const, value: "a|b" }] }
    const text = filterGroupToGrammar(group)
    expect(text.startsWith("{")).toBe(true)
    expect(parseFilterGrammar(text)).toEqual(group)
  })

  it("rejects text that is not a filter", () => {
    expect(() => parseFilterGrammar("nonsense")).toThrow(/dimension:op:value/)
  })
})

describe("dimensions", () => {
  it("parses the five namespaces", () => {
    for (const text of ["event_name", "channel", "prop:plan", "user:plan", "org:seats"]) {
      const parsed = parseDimension(text)
      expect(parsed.ok && formatDimension(parsed.parsed)).toBe(text)
    }
    expect(parseDimension("cohort:3fa85f64-5717-4562-b3fc-2c963f66afa6").ok).toBe(true)
  })

  it("rejects unknown names, empty names, and non-UUID cohorts", () => {
    for (const text of ["sorce", "prop:", "cohort:not-a-uuid", "other:thing"]) {
      expect(parseDimension(text).ok).toBe(false)
    }
  })

  it("parses the session attributes kansoku accepts, and no others", () => {
    for (const text of ["session:channel", "session:entry_page", "session:is_bot"]) {
      const parsed = parseDimension(text)
      expect(parsed.ok && parsed.parsed).toEqual({ kind: "session", name: text.slice(8) })
      expect(parsed.ok && formatDimension(parsed.parsed)).toBe(text)
    }
    for (const text of ["session:", "session:prop:plan", "session:organization"]) {
      expect(parseDimension(text).ok).toBe(false)
    }
    expect(isSessionDimension("session:channel")).toBe(true)
    expect(isSessionDimension("channel")).toBe(false)
  })

  it("accepts session dimensions only on page views, users and custom", () => {
    const accepting = METRIC_ROUTES.filter(acceptsSessionDimensions)
    expect(accepting).toEqual(["page-views", "users", "custom"])
  })
})

const filterOn = (dimension: string) => ({
  terms: [{ dimension, op: "eq" as const, value: "x" }],
})

describe("validateBounds", () => {
  const base: MetricQuery = { ...july, route: "events", filters: [] }

  it("accepts a valid query", () => {
    expect(validateBounds(base, today)).toEqual({ ok: true })
  })

  it("rejects a 367-day range and an empty range", () => {
    expect(problemsOf({ ...base, to: july.from.add({ days: 367 }) })).toEqual(["range"])
    expect(problemsOf({ ...base, to: july.from })).toEqual(["range"])
    expect(problemsOf({ ...base, to: july.from.add({ days: 366 }) })).toEqual([])
  })

  it("applies the closed-day rule to users but not to events", () => {
    const after = { from: today.subtract({ days: 7 }), to: today.add({ days: 1 }) }
    expect(problemsOf({ route: "users", filters: [], ...after })).toEqual(["range"])
    expect(problemsOf({ route: "events", filters: [], ...after })).toEqual([])
    expect(problemsOf({ route: "users", filters: [], ...after, to: today })).toEqual([])
  })

  it("accepts the whole range only where kansoku totals it", () => {
    expect(problemsOf({ ...base, route: "page-views", timeGrain: "none" })).toEqual([])
    expect(
      problemsOf({ ...base, route: "acquisition", measure: "users", timeGrain: "none" }),
    ).toEqual([])
    expect(
      problemsOf({
        ...base,
        route: "custom",
        events: ["page_view"],
        aggregation: "unique_count",
        timeGrain: "none",
      }),
    ).toEqual([])
    expect(problemsOf({ ...base, route: "retention", timeGrain: "none" })).toEqual(["timeGrain"])
    expect(problemsOf({ ...base, route: "users", window: "rolling7", timeGrain: "none" })).toEqual([
      "timeGrain",
    ])
  })

  it("sends timeGrain=none where the route takes it, and never elsewhere", () => {
    const users = toWireParams({ ...july, route: "users", filters: [], timeGrain: "none" })
    expect(users.get("timeGrain")).toBe("none")
    const funnel = toWireParams({
      ...july,
      route: "funnel",
      filters: [],
      steps: ["a"],
      timeGrain: "none",
    })
    expect(funnel.has("timeGrain")).toBe(false)
  })

  it("requires conversion events exactly for the conversion measures", () => {
    const acquisition: MetricQuery = { ...base, route: "acquisition", measure: "converted_users" }
    expect(problemsOf(acquisition)).toEqual(["conversionEvents"])
    expect(problemsOf({ ...acquisition, conversionEvents: ["user_registered"] })).toEqual([])
    expect(problemsOf({ ...acquisition, conversionEvents: ["Sign Up"] })).toEqual([
      "conversionEvents",
    ])
    expect(
      problemsOf({ ...base, route: "acquisition", measure: "users", conversionEvents: ["a"] }),
    ).toEqual(["conversionEvents"])
    const params = toWireParams({
      ...acquisition,
      conversionEvents: ["user_registered", "payment_completed"],
      timeGrain: "none",
    })
    expect(params.get("conversionEvents")).toBe("user_registered,payment_completed")
    expect(params.get("measure")).toBe("converted_users")
  })

  it("selects sessions by contained events within kansoku's limits", () => {
    const sessions: MetricQuery = { ...base, route: "sessions", containsEvent: ["client_error"] }
    expect(problemsOf(sessions)).toEqual([])
    expect(toWireParams(sessions).get("containsEvent")).toBe("client_error")
    expect(
      toWireParams({ ...sessions, containsEvent: ["client_error", "web_vital"] }).get(
        "containsEvent",
      ),
    ).toBe("client_error,web_vital")
    expect(toWireParams({ ...sessions, containsEvent: [] }).has("containsEvent")).toBe(false)
    expect(problemsOf({ ...sessions, containsEvent: ["Client Error"] })).toEqual(["containsEvent"])
    expect(problemsOf({ ...sessions, containsEvent: Array(20).fill("a") })).toEqual([])
    expect(problemsOf({ ...sessions, containsEvent: Array(21).fill("a") })).toEqual([
      "containsEvent",
    ])
    expect(normalizeQuery({ ...sessions, containsEvent: ["b", "a"] })).toEqual(
      normalizeQuery({ ...sessions, containsEvent: ["a", "b"] }),
    )
    const search = metricQuerySearchSchema.parse(JSON.parse(JSON.stringify(toSearch(sessions))))
    expect(fromSearch(search)).toEqual(sessions)
  })

  it("rejects grains the route does not take", () => {
    expect(problemsOf({ ...base, route: "retention", timeGrain: "week" })).toEqual(["timeGrain"])
    expect(problemsOf({ ...base, route: "experiments", timeGrain: "hour" })).toEqual(["timeGrain"])
    expect(problemsOf({ ...base, route: "conversion", timeGrain: "day" })).toEqual(["timeGrain"])
    expect(problemsOf({ ...base, route: "users", window: "rolling7", timeGrain: "week" })).toEqual([
      "timeGrain",
    ])
  })

  it("enforces the filter bounds", () => {
    const term = { dimension: "source", op: "eq" as const, value: "web" }
    const nine = Array.from({ length: 9 }, () => ({ terms: [term] }))
    expect(problemsOf({ ...base, filters: nine })).toContain("filters")
    expect(problemsOf({ ...base, filters: [{ terms: nine.map(() => term) }] })).toContain("filters")
    const mixedIn = { dimension: "source", op: "in" as const, value: ["a", 1] }
    expect(problemsOf({ ...base, filters: [{ terms: [mixedIn] }] })).toContain("filters")
    const huge = { dimension: "source", op: "eq" as const, value: "x".repeat(1025) }
    expect(problemsOf({ ...base, filters: [{ terms: [huge] }] })).toContain("filters")
    const unsetTerm = { dimension: "source", op: "unset" as const }
    expect(problemsOf({ ...base, filters: [{ terms: [unsetTerm] }] })).toEqual([])
    expect(problemsOf({ ...base, filters: [{ terms: [{ ...term, op: "gt" }] }] })).toContain(
      "filters",
    )
  })

  it("enforces funnel, retention, and path options", () => {
    expect(problemsOf({ ...base, route: "funnel", steps: [] })).toContain("steps")
    expect(problemsOf({ ...base, route: "funnel", steps: Array(21).fill("a") })).toContain("steps")
    expect(problemsOf({ ...base, route: "funnel", steps: ["a"], exclude: ["a"] })).toContain(
      "exclude",
    )
    expect(problemsOf({ ...base, route: "retention", days: [0] })).toContain("days")
    expect(problemsOf({ ...base, route: "paths" })).toContain("start")
    expect(problemsOf({ ...base, route: "paths", by: "route" })).toEqual([])
    expect(problemsOf({ ...base, route: "paths", start: "a", steps: 11 })).toContain("steps")
  })

  it("refuses event filters on a strict funnel, and keeps user and cohort ones", () => {
    const strict = { ...base, route: "funnel" as const, steps: ["a"], mode: "strict" as const }
    expect(problemsOf({ ...strict, filters: [filterOn("source")] })).toEqual(["filters"])
    expect(problemsOf({ ...strict, filters: [filterOn("user:plan"), filterOn("cohort")] })).toEqual(
      [],
    )
    expect(problemsOf({ ...strict, mode: "sequential", filters: [filterOn("source")] })).toEqual([])
  })

  it("validates experiment names", () => {
    const route = "experiments/conversion" as const
    expect(problemsOf({ ...base, route, experiment: "", event: "a" })).toEqual(["experiment"])
    expect(problemsOf({ ...base, route, experiment: "Bad Name", event: "a" })).toEqual([
      "experiment",
    ])
    expect(problemsOf({ ...base, route, experiment: "checkout_copy", event: "" })).toEqual([
      "event",
    ])
    expect(problemsOf({ ...base, route: "experiments", experiment: "Bad Name" })).toEqual([
      "experiment",
    ])
    expect(problemsOf({ ...base, route: "experiments" })).toEqual([])
  })

  it("enforces custom definitions", () => {
    expect(problemsOf({ ...base, route: "custom" })).toEqual(
      expect.arrayContaining(["events", "aggregation"]),
    )
    expect(problemsOf({ ...base, route: "custom", events: ["a"], aggregation: "sum" })).toContain(
      "property",
    )
    expect(problemsOf({ ...base, route: "custom", metric: "m", events: ["a"] })).toContain("metric")
    expect(problemsOf({ ...base, route: "custom", metric: "m" })).toEqual([])
  })

  it("rejects property grouping where it is unsupported", () => {
    expect(problemsOf({ ...base, route: "conversion", groupBy: ["prop:plan"] })).toEqual([
      "groupBy",
    ])
    expect(problemsOf({ ...base, route: "experiments", groupBy: ["source"] })).toEqual(["groupBy"])
    expect(problemsOf({ ...base, route: "experiments", groupBy: ["user:plan"] })).toEqual([])
  })
})

describe("search mirror", () => {
  it("round-trips a query through JSON and the schema", () => {
    const query: MetricQuery = {
      ...july,
      route: "funnel",
      filters: [{ terms: [{ dimension: "source", op: "eq", value: "web" }] }],
      groupBy: ["prop:plan"],
      steps: ["a", "b"],
      mode: "strict",
    }
    const parsed = metricQuerySearchSchema.parse(JSON.parse(JSON.stringify(toSearch(query))))
    const back = fromSearch(parsed)
    expect(back.from.toString()).toBe("2026-07-01")
    expect(toWireParams(back).toString()).toBe(toWireParams(query).toString())
  })

  it("rejects an impossible date and an unknown route", () => {
    const base = { from: "2026-02-31", to: "2026-03-01", route: "events" }
    expect(metricQuerySearchSchema.safeParse(base).success).toBe(false)
    const unknownRoute = { from: "2026-02-01", to: "2026-03-01", route: "nope" }
    expect(metricQuerySearchSchema.safeParse(unknownRoute).success).toBe(false)
  })

  it("rejects an unknown dimension", () => {
    const search = { from: "2026-02-01", to: "2026-03-01", route: "events", groupBy: ["sorce"] }
    expect(metricQuerySearchSchema.safeParse(search).success).toBe(false)
  })
})

describe("normalizeQuery", () => {
  it("makes equal questions identical regardless of key order and spelled-out defaults", () => {
    const plain: MetricQuery = { ...july, route: "retention", filters: [] }
    const spelled: MetricQuery = {
      filters: [],
      cohort: "window",
      mode: "on",
      days: [1, 7, 14, 30],
      timeGrain: "day",
      includeBots: false,
      route: "retention",
      to: july.to,
      from: july.from,
    }
    expect(JSON.stringify(normalizeQuery(plain))).toBe(JSON.stringify(normalizeQuery(spelled)))
    expect(normalizeQuery({ ...plain, mode: "on_or_after" })).toHaveProperty("mode")
  })
})

const preset = (id: string) => rangePresets.find((candidate) => candidate.id === id)
const text = (range: { from: CalendarDate; to: CalendarDate } | undefined) =>
  `${range?.from.toString()}..${range?.to.toString()}`

describe("rangePresets", () => {
  it("computes the documented half-open ranges", () => {
    expect(text(preset("last-7-days")?.range(today, false))).toBe("2026-10-28..2026-11-04")
    expect(text(preset("this-month")?.range(today, false))).toBe("2026-11-01..2026-11-05")
    expect(text(preset("this-month")?.range(today, true))).toBe("2026-11-01..2026-11-04")
    expect(text(preset("last-month")?.range(today, true))).toBe("2026-10-01..2026-11-01")
    expect(text(preset("year-to-date")?.range(today, false))).toBe("2026-01-01..2026-11-05")
  })

  it("never produces an empty closed-day range on the first of the month", () => {
    const first = new CalendarDate(2026, 11, 1)
    expect(text(preset("this-month")?.range(first, true))).toBe("2026-10-31..2026-11-01")
  })
})

describe("percentiles", () => {
  const p75: MetricQuery = {
    ...july,
    route: "custom",
    filters: [],
    events: ["web_vital"],
    aggregation: "percentile",
    property: "value",
    quantile: 0.75,
  }

  it("sends the aggregation, property and quantile", () => {
    const params = toWireParams(p75)
    expect(params.get("aggregation")).toBe("percentile")
    expect(params.get("property")).toBe("value")
    expect(params.get("quantile")).toBe("0.75")
    expect(params.toString()).toContain("aggregation=percentile&property=value&quantile=0.75")
  })

  it("accepts a complete percentile and explains what an incomplete one lacks", () => {
    expect(problemsOf(p75)).toEqual([])
    expect(problemsOf({ ...p75, property: undefined })).toEqual(["property"])
    expect(problemsOf({ ...p75, quantile: undefined })).toEqual(["quantile"])
    expect(problemsOf({ ...p75, quantile: 0 })).toEqual(["quantile"])
    expect(problemsOf({ ...p75, quantile: 1 })).toEqual(["quantile"])
    expect(problemsOf({ ...p75, aggregation: "sum" })).toEqual(["quantile"])
    expect(
      problemsOf({ ...july, route: "custom", filters: [], metric: "lcp_p75", quantile: 0.75 }),
    ).toEqual(["metric"])
    expect(
      problemsOf({
        ...p75,
        aggregation: "ratio",
        quantile: undefined,
        denominatorEvents: ["page_view"],
        denominatorAggregation: "percentile",
      }),
    ).toContain("denominatorAggregation")
  })

  it("keeps two quantiles apart in the query key", () => {
    expect(JSON.stringify(normalizeQuery(p75))).not.toBe(
      JSON.stringify(normalizeQuery({ ...p75, quantile: 0.95 })),
    )
  })

  it("refuses a quantile outside (0, 1) in an explorer URL", () => {
    const search = toSearch(p75)
    expect(metricQuerySearchSchema.safeParse(search).success).toBe(true)
    expect(metricQuerySearchSchema.safeParse({ ...search, quantile: 1.5 }).success).toBe(false)
    expect(fromSearch(metricQuerySearchSchema.parse(search))).toMatchObject({ quantile: 0.75 })
  })

  it("names a quantile as a percentile without float noise", () => {
    expect(percentileLabel(0.75)).toBe("p75")
    expect(percentileLabel(0.9)).toBe("p90")
    expect(percentileLabel(0.999)).toBe("p99.9")
    expect(percentileLabel(0.5)).toBe("p50")
    expect(percentileLabel(0.07)).toBe("p7")
    expect(QUANTILE_PRESETS.map(percentileLabel)).toEqual(["p50", "p75", "p90", "p95", "p99"])
  })

  it("recognizes an ad-hoc percentile only", () => {
    expect(isPercentileQuery(p75)).toBe(true)
    expect(isPercentileQuery({ ...p75, aggregation: "average", quantile: undefined })).toBe(false)
    expect(isPercentileQuery({ ...july, route: "custom", filters: [], metric: "x" })).toBe(false)
  })
})

describe("the user_id filter (kansoku IR-18)", () => {
  const events = (filters: MetricQuery["filters"], route: MetricQuery["route"] = "events") =>
    ({ ...july, route, timeGrain: "day", filters }) as MetricQuery

  it("accepts eq, neq and in on the routes kansoku documents", () => {
    for (const route of ["events", "page-views", "users", "sessions", "acquisition"] as const) {
      expect(problemsOf(events([userFilterGroup("user-001")], route))).toEqual([])
    }
    const list = { dimension: "user_id", op: "in" as const, value: ["a", "b"] }
    expect(problemsOf(events([{ terms: [list] }]))).toEqual([])
  })

  it("refuses other operators, non-text or empty IDs, and lists over twenty", () => {
    const term = (op: "contains" | "eq" | "in", value: unknown) =>
      events([{ terms: [{ dimension: "user_id", op, value } as never] }])
    expect(problemsOf(term("contains", "a"))).toEqual(["filters"])
    expect(problemsOf(term("eq", 123))).toEqual(["filters"])
    expect(problemsOf(term("eq", ""))).toEqual(["filters"])
    const many = Array.from({ length: 21 }, (_, index) => `u${index}`)
    expect(problemsOf(term("in", many))).toEqual(["filters"])
  })

  it("is a problem on routes that reject it", () => {
    expect(problemsOf(events([userFilterGroup("user-001")], "retention"))).toContain("filters")
  })

  it("round-trips IDs with colons, bars and digits through the grammar", () => {
    for (const id of ["user-1:a", "a@b.c", "a|b", "123"]) {
      const group = userFilterGroup(id)
      expect(parseFilterGrammar(filterGroupToGrammar(group))).toEqual(group)
    }
  })

  it("is never a grouping dimension", () => {
    expect(parseDimension("user_id").ok).toBe(false)
  })
})

describe("retention periods (kansoku's IR-20)", () => {
  const weekly: MetricQuery = {
    route: "retention",
    from: parseDate("2026-06-01"),
    to: parseDate("2026-07-31"),
    filters: [],
    period: "week",
    days: [1, 2],
    startEvent: "signup_completed",
    returnEvent: "document_created",
    returnFilters: [{ terms: [{ dimension: "prop:plan", op: "eq", value: "pro" }] }],
  }

  it("finds a period's first day", () => {
    const wednesday = parseDate("2026-06-03")
    expect(periodStart(wednesday, "week").toString()).toBe("2026-06-01")
    expect(periodStart(wednesday, "month").toString()).toBe("2026-06-01")
    expect(periodStart(wednesday, "day").toString()).toBe("2026-06-03")
    expect(periodStart(parseDate("2026-06-07"), "week").toString()).toBe("2026-06-01")
  })

  it("aligns only weekly and monthly retention queries", () => {
    const unaligned = { ...weekly, from: parseDate("2026-06-03") }
    expect(alignRetentionQuery(unaligned).from.toString()).toBe("2026-06-01")
    const daily = { ...unaligned, period: "day" as const }
    expect(alignRetentionQuery(daily)).toBe(daily)
    const events: MetricQuery = { route: "events", ...july, filters: [] }
    expect(alignRetentionQuery(events)).toBe(events)
  })

  it("sends the period, both events and each side's filters", () => {
    const params = toWireParams(weekly)
    expect(params.get("period")).toBe("week")
    expect(params.get("days")).toBe("1,2")
    expect(params.get("startEvent")).toBe("signup_completed")
    expect(params.get("returnEvent")).toBe("document_created")
    expect(params.getAll("returnFilter")).toEqual([
      JSON.stringify({ dimension: "prop:plan", op: "eq", value: "pro" }),
    ])
    expect(params.getAll("startFilter")).toEqual([])
  })

  it("never sends a day period, so an older kansoku keeps answering", () => {
    const daily: MetricQuery = { route: "retention", ...july, filters: [], days: [1, 7] }
    const before = toWireParams(daily).toString()
    expect(toWireParams({ ...daily, period: "day" }).toString()).toBe(before)
    expect(before).not.toContain("period")
    expect(normalizeQuery({ ...daily, period: "day" })).toEqual(normalizeQuery(daily))
  })

  it("bounds offsets per period, aligns the start, and keeps people out of side filters", () => {
    const today = parseDate("2026-11-12")
    const messages = (query: MetricQuery) => {
      const result = validateBounds(query, today)
      return result.ok ? [] : result.problems.map((problem) => problem.message)
    }
    expect(messages(weekly)).toEqual([])
    expect(messages({ ...weekly, days: [53] })).toContain(
      "Retention offsets are between 1 and 52 weeks.",
    )
    expect(messages({ ...weekly, from: parseDate("2026-06-03") })).toContain(
      "Weekly cohorts start on a Monday.",
    )
    expect(
      messages({
        ...weekly,
        startFilters: [{ terms: [{ dimension: "cohort", op: "eq", value: "c1" }] }],
      }),
    ).toContain("Choose cohorts and traits under Filters on both events.")
    expect(
      messages({
        ...weekly,
        returnFilters: [{ terms: [{ dimension: "user_id", op: "eq", value: "u1" }] }],
      }),
    ).toContain("Choose cohorts and traits under Filters on both events.")
    const group = (value: string) => ({ terms: [{ dimension: "country_code", op: "eq", value }] })
    const five = ["a", "b", "c", "d", "e"].map(group) as MetricQuery["filters"]
    expect(messages({ ...weekly, filters: five, returnFilters: five })).toContain(
      "At most 8 filter groups are supported across both events.",
    )
    expect(messages({ ...weekly, filters: five, returnFilters: five.slice(0, 3) })).toEqual([])
    expect(MAX_RETENTION_PERIOD_OFFSET).toEqual({ day: 365, week: 52, month: 12 })
  })

  it("drops only the offsets kansoku defaults to for the query's period", () => {
    const of = (period: "day" | "week" | "month", days: number[]) =>
      JSON.stringify(normalizeQuery({ ...weekly, period, days }))
    expect(of("week", [1, 7, 14, 30])).not.toBe(
      JSON.stringify(normalizeQuery({ ...weekly, period: "week", days: undefined })),
    )
    expect(of("week", [1, 2, 4, 8])).toBe(
      JSON.stringify(normalizeQuery({ ...weekly, days: undefined })),
    )
    expect(of("month", [1, 3, 6, 12])).not.toContain("days")
    expect(of("day", [1, 7, 14, 30])).not.toContain("days")
    expect(DEFAULT_RETENTION_OFFSETS.week).toEqual([1, 2, 4, 8])
  })

  it("round-trips the new fields through the search form", () => {
    const search = toSearch(weekly)
    expect(metricQuerySearchSchema.parse(search)).toMatchObject({
      period: "week",
      startEvent: "signup_completed",
      returnFilters: [{ terms: [{ dimension: "prop:plan" }] }],
    })
    expect(fromSearch(metricQuerySearchSchema.parse(search))).toMatchObject({ period: "week" })
  })
})
