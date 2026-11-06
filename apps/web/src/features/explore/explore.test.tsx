import { parseDate } from "@internationalized/date"
import { type FilterGroup, schemaCatalog, toWireParams, validateBounds } from "@kansoku-ui/api"
import { fixture } from "@kansoku-ui/testing"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { getSchemaCatalog, listCohorts } from "@/server/kansoku"

import { DateRangeControl, presetIdOf } from "./date-range-control"
import { scopedProperties, selectedEventsOf } from "./dimensions"
import { EventPicker } from "./event-picker"
import { changeOp, FilterEditor, operatorsFor, parseScalar } from "./filter-editor"
import { decodePointRef, encodePointRef } from "./point-ref"
import { filtersForPoint } from "./point-sheet"
import { stateForRoute } from "./query-panel"
import { rangeFromBrush, stepGrainDown } from "./result-panel"
import { COVERED_ROUTES, grainsFor, routeCapabilities, valueKindFor } from "./routes"
import { type MetricTabState, metricTabSearchSchema, queryOfState } from "./search"
import { previousPeriod } from "./use-metric-result"

vi.mock("@/server/kansoku", () => ({
  getSchemaCatalog: vi.fn(),
  listCohorts: vi.fn(),
  listDefinitions: vi.fn(),
  runMetric: vi.fn(),
  getCohort: vi.fn(),
  getCohortSize: vi.fn(),
  getDefinition: vi.fn(),
  getHealth: vi.fn(),
  listCohortMembers: vi.fn(),
  listConnections: vi.fn(),
  setActiveConnection: vi.fn(),
  replaceCohortMembers: vi.fn(),
  createCohort: vi.fn(),
  updateCohort: vi.fn(),
  deleteCohort: vi.fn(),
  createDefinition: vi.fn(),
  updateDefinition: vi.fn(),
  deleteDefinition: vi.fn(),
}))
vi.mock("@/lib/connection", () => ({
  useConnection: () => ({
    active: { id: "default", name: "Default", host: "h" },
    all: [],
    switchTo: vi.fn(),
  }),
}))

const catalog = schemaCatalog.parse(fixture("schema-catalog"))
const today = parseDate("2026-11-04")

function withClient(node: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return <QueryClientProvider client={client}>{node}</QueryClientProvider>
}

beforeEach(() => {
  vi.mocked(getSchemaCatalog).mockResolvedValue({ ok: true, data: catalog })
  vi.mocked(listCohorts).mockResolvedValue({
    ok: true,
    data: { edges: [], pageInfo: { hasNextPage: false, hasPreviousPage: false } },
  })
})
afterEach(cleanup)

const names = (events: string[]) =>
  scopedProperties(catalog, events).map((property) => property.name)

describe("selectedEventsOf and scopedProperties", () => {
  it("reads the scope from a route's implied event or a positive event-name filter", () => {
    expect(selectedEventsOf({ route: "page-views", filters: [] }, ["page_view"])).toEqual([
      "page_view",
    ])
    const filters: FilterGroup[] = [
      { terms: [{ dimension: "event_name", op: "in", value: ["a", "b"] }] },
    ]
    expect(selectedEventsOf({ route: "events", filters }, undefined)).toEqual(["a", "b"])
  })

  it("is unscoped when a mixed group or a negative term cannot narrow it", () => {
    const mixed: FilterGroup[] = [
      {
        terms: [
          { dimension: "event_name", op: "eq", value: "a" },
          { dimension: "source", op: "eq", value: "web" },
        ],
      },
    ]
    expect(selectedEventsOf({ route: "events", filters: mixed }, undefined)).toEqual([])
    const negative: FilterGroup[] = [
      { terms: [{ dimension: "event_name", op: "neq", value: "a" }] },
    ]
    expect(selectedEventsOf({ route: "events", filters: negative }, undefined)).toEqual([])
  })

  it("offers properties declared across every selected event", () => {
    expect(names(["payment_completed"]).toSorted()).toEqual(["amount", "plan"])
    expect(names(["payment_completed", "subscription_started"]).toSorted()).toEqual([
      "amount",
      "plan",
    ])
    expect(names(["payment_completed", "page_view"])).toEqual([])
    expect(names([])).toEqual([])
  })

  it("does not establish a dimension from conflicting declarations", () => {
    const conflicting = {
      ...catalog,
      events: {
        a: {
          versions: [
            { version: 1, note: "", properties: [{ name: "x", type: "string", required: false }] },
          ],
        },
        b: {
          versions: [
            { version: 1, note: "", properties: [{ name: "x", type: "number", required: false }] },
          ],
        },
      },
    }
    expect(scopedProperties(conflicting, ["a", "b"])).toEqual([])
  })
})

describe("filter terms", () => {
  it("restricts operators by type", () => {
    expect(operatorsFor("source", "string")).toEqual([
      "eq",
      "neq",
      "in",
      "contains",
      "set",
      "unset",
    ])
    expect(operatorsFor("prop:amount", "number")).toContain("gt")
    expect(operatorsFor("prop:amount", "number")).not.toContain("contains")
    expect(operatorsFor("is_bot", "boolean")).toEqual(["eq", "neq", "set", "unset"])
    expect(operatorsFor("cohort", "string")).toEqual(["eq", "neq"])
  })

  it("parses text as the dimension's scalar type", () => {
    expect(parseScalar("3", "number")).toBe(3)
    expect(parseScalar("x", "number")).toBe("x")
    expect(parseScalar("3", "string")).toBe("3")
    expect(parseScalar("true", "boolean")).toBe(true)
  })

  it("keeps the operand across operators, and drops it for set and unset", () => {
    const term = { dimension: "prop:plan", op: "eq" as const, value: "pro" }
    expect(changeOp(term, "in", "string")).toEqual({ ...term, op: "in", value: ["pro"] })
    expect(changeOp({ ...term, op: "in", value: ["pro", "team"] }, "eq", "string").value).toBe(
      "pro",
    )
    expect(changeOp(term, "unset", "string")).toEqual({ dimension: "prop:plan", op: "unset" })
    expect(changeOp({ ...term, value: "3" }, "gt", "string").value).toBe(3)
  })
})

describe("FilterEditor", () => {
  it("adds a group, emits typed tokens for in, and removes a token", () => {
    const onChange = vi.fn()
    const group: FilterGroup = {
      terms: [{ dimension: "prop:plan", op: "in", value: ["pro"] }],
    }
    render(
      withClient(
        <FilterEditor value={[group]} onChange={onChange} selectedEvents={["payment_completed"]} />,
      ),
    )
    const input = screen.getByLabelText("Filter values")
    fireEvent.change(input, { target: { value: "team, enterprise" } })
    fireEvent.keyDown(input, { key: "Enter" })
    expect(onChange).toHaveBeenLastCalledWith([
      { terms: [{ dimension: "prop:plan", op: "in", value: ["pro", "team", "enterprise"] }] },
    ])
    fireEvent.click(screen.getByRole("button", { name: "Remove pro" }))
    expect(onChange).toHaveBeenLastCalledWith([
      { terms: [{ dimension: "prop:plan", op: "in", value: [] }] },
    ])
  })

  it("disables adding past the eight-by-eight bound", () => {
    const term = { dimension: "source", op: "eq" as const, value: "web" }
    const eight = Array.from({ length: 8 }, () => ({
      terms: Array.from({ length: 8 }, () => term),
    }))
    render(withClient(<FilterEditor value={eight} onChange={vi.fn()} selectedEvents={[]} />))
    expect(screen.getByRole("button", { name: /Add filter/ }).hasAttribute("disabled")).toBe(true)
    for (const button of screen.getAllByRole("button", { name: /Add OR/ })) {
      expect(button.hasAttribute("disabled")).toBe(true)
    }
  })

  it("refuses an invalid term with an inline message", () => {
    const bad: FilterGroup = { terms: [{ dimension: "prop:amount", op: "gt", value: "abc" }] }
    render(withClient(<FilterEditor value={[bad]} onChange={vi.fn()} selectedEvents={[]} />))
    expect(screen.getByRole("alert").textContent).toContain("needs a number")
  })

  it("adds and removes alternatives", () => {
    const onChange = vi.fn()
    const group: FilterGroup = { terms: [{ dimension: "source", op: "eq", value: "web" }] }
    render(withClient(<FilterEditor value={[group]} onChange={onChange} selectedEvents={[]} />))
    fireEvent.click(screen.getByRole("button", { name: /Add OR/ }))
    expect(onChange.mock.lastCall?.[0][0].terms).toHaveLength(2)
    fireEvent.click(screen.getByRole("button", { name: "Remove filter" }))
    expect(onChange).toHaveBeenLastCalledWith([])
  })
})

describe("EventPicker", () => {
  it("lists the catalog and toggles a selection", async () => {
    const onChange = vi.fn()
    render(withClient(<EventPicker value={["page_view"]} onChange={onChange} multiple />))
    const list = within(await screen.findByRole("list", { name: "Event list" }))
    const payment = await list.findByRole("button", { name: "payment_completed" })
    fireEvent.click(payment)
    expect(onChange).toHaveBeenLastCalledWith(["page_view", "payment_completed"])
    expect(list.getByRole("button", { name: "page_view" }).getAttribute("aria-pressed")).toBe(
      "true",
    )
  })

  it("filters by search and offers an unregistered name when allowed", async () => {
    const onChange = vi.fn()
    render(withClient(<EventPicker value={[]} onChange={onChange} allowCustom />))
    await screen.findByRole("button", { name: "page_view" })
    fireEvent.change(screen.getByLabelText("Event"), { target: { value: "signup_started" } })
    expect(screen.queryByRole("button", { name: "page_view" })).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Use signup_started" }))
    expect(onChange).toHaveBeenLastCalledWith(["signup_started"])
  })
})

describe("DateRangeControl", () => {
  it("recognizes presets and explains a closed-day route", () => {
    const value = { from: "2026-10-28", to: "2026-11-04", timeGrain: "day" as const }
    expect(presetIdOf(value, today, false)).toBe("last-7-days")
    expect(presetIdOf({ from: "2026-10-27", to: "2026-11-04" }, today, false)).toBeNull()
    render(withClient(<DateRangeControl route="users" value={value} onChange={vi.fn()} />))
    expect(screen.getByTestId("closed-day-note").textContent).toContain("complete days")
  })

  it("emits typed dates", () => {
    const onChange = vi.fn()
    const value = { from: "2026-07-01", to: "2026-08-01", timeGrain: "day" as const }
    render(withClient(<DateRangeControl route="events" value={value} onChange={onChange} />))
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-07-05" } })
    expect(onChange).toHaveBeenLastCalledWith({ ...value, from: "2026-07-05" })
    expect(screen.getByTestId("range-summary").textContent).toBe("Jul 1 – Jul 31, 2026")
  })

  it("names the whole range as a grain", () => {
    const value = { from: "2026-07-01", to: "2026-08-01", timeGrain: "none" as const }
    render(
      withClient(<DateRangeControl route="users" value={value} onChange={vi.fn()} wholeRange />),
    )
    expect(screen.getByRole("button", { name: /Time grain/ }).textContent).toContain("Whole range")
  })

  it("hides the grain for a route that takes none", () => {
    const value = { from: "2026-07-01", to: "2026-08-01" }
    render(withClient(<DateRangeControl route="conversion" value={value} onChange={vi.fn()} />))
    expect(screen.queryByRole("button", { name: /Time grain/ })).toBeNull()
  })
})

describe("routes", () => {
  it("narrows grains", () => {
    expect(grainsFor("conversion")).toEqual([])
    expect(grainsFor("stickiness")).toEqual(["day"])
    expect(grainsFor("users")).toContain("hour")
    expect(grainsFor("users", "rolling7")).toEqual(["day"])
  })

  it("formats by route and measure", () => {
    expect(valueKindFor("sessions", "bounce_rate")).toBe("ratio")
    expect(valueKindFor("acquisition", "conversion_rate")).toBe("ratio")
    expect(valueKindFor("acquisition", "converted_users")).toBe("count")
    expect(valueKindFor("sessions", "average_duration_seconds")).toBe("seconds")
    expect(valueKindFor("sessions", undefined)).toBe("count")
    expect(valueKindFor("revenue", undefined)).toBe("amount")
  })

  const base: MetricTabState = {
    route: "events",
    from: "2026-07-01",
    to: "2026-08-01",
    timeGrain: "week",
    filters: [{ terms: [{ dimension: "source", op: "eq", value: "web" }] }],
    kind: "column",
  }

  /** The wire parameters of the query the explorer builds for each covered route. */
  const EXPECTED: Record<string, string> = {
    events: "from=2026-07-01&to=2026-08-01&timeGrain=week",
    "page-views": "from=2026-07-01&to=2026-08-01&timeGrain=week",
    acquisition: "from=2026-07-01&to=2026-08-01&timeGrain=week&groupBy=channel",
    sessions: "from=2026-07-01&to=2026-08-01&timeGrain=week",
    users: "from=2026-07-01&to=2026-08-01&timeGrain=week",
    stickiness: "from=2026-07-01&to=2026-08-01&timeGrain=day",
    lifecycle: "from=2026-07-01&to=2026-08-01&timeGrain=day",
    "feature-adoption": "from=2026-07-01&to=2026-08-01&timeGrain=week&groupBy=prop%3Afeature",
    conversion: "from=2026-07-01&to=2026-08-01",
    revenue: "from=2026-07-01&to=2026-08-01&timeGrain=week",
    organizations: "from=2026-07-01&to=2026-08-01&timeGrain=week",
    custom: "from=2026-07-01&to=2026-08-01&timeGrain=week",
  }

  it.each(COVERED_ROUTES)("builds %s with its documented parameters", (route) => {
    const state = stateForRoute(base, route)
    const params = toWireParams(queryOfState(state))
    params.delete("filter")
    expect(params.toString()).toBe(EXPECTED[route])
    expect(routeCapabilities[route].label.length).toBeGreaterThan(0)
  })

  it("carries filters and range across a route change, and drops route options", () => {
    const users: MetricTabState = { ...base, route: "users", window: "rolling7", kind: undefined }
    const events = stateForRoute(users, "events")
    expect(events.filters).toEqual(base.filters)
    expect("window" in events).toBe(false)
  })

  it("drops visit filters on a route that does not take them", () => {
    const visit = { terms: [{ dimension: "session:channel", op: "eq" as const, value: "email" }] }
    const pages: MetricTabState = {
      ...base,
      route: "page-views",
      filters: [...base.filters, visit],
      kind: undefined,
    }
    expect(stateForRoute(pages, "users").filters).toEqual([...base.filters, visit])
    expect(stateForRoute(pages, "sessions").filters).toEqual(base.filters)
  })

  it("clamps a range to today for closed-day routes", () => {
    const future: MetricTabState = { ...base, to: "2999-01-01" }
    const users = stateForRoute(future, "users")
    expect(users.to < "2999-01-01").toBe(true)
  })
})

describe("the tab state", () => {
  it("keeps chart options out of the query", () => {
    const state: MetricTabState = {
      route: "events",
      from: "2026-07-01",
      to: "2026-08-01",
      filters: [],
      kind: "column",
      compare: true,
      hidden: ["web"],
    }
    const query = queryOfState(state)
    expect(query).not.toHaveProperty("kind")
    expect(query).not.toHaveProperty("compare")
    expect(toWireParams(query).has("kind")).toBe(false)
  })

  it("round-trips through the search schema", () => {
    const search = {
      route: "users",
      from: "2026-07-01",
      to: "2026-08-01",
      filters: [],
      window: "rolling7",
      kind: "area",
      hidden: ["a"],
      facet: true,
      compare: false,
    }
    expect(metricTabSearchSchema.parse(search)).toEqual(search)
    expect(metricTabSearchSchema.safeParse({ ...search, kind: "pie" }).success).toBe(false)
    expect(metricTabSearchSchema.safeParse({ ...search, route: "nope" }).success).toBe(false)
  })

  it("is refused by the bounds when invalid, so nothing is sent", () => {
    const state: MetricTabState = {
      route: "events",
      from: "2024-01-01",
      to: "2026-01-01",
      filters: [],
    }
    expect(validateBounds(queryOfState(state), today).ok).toBe(false)
  })
})

describe("interaction helpers", () => {
  it("turns a brush into a day-aligned half-open range", () => {
    const hourly = rangeFromBrush(
      new Date("2026-07-02T05:00:00Z"),
      new Date("2026-07-03T06:00:00Z"),
    )
    expect(hourly).toEqual({ from: "2026-07-02", to: "2026-07-04" })
    const daily = rangeFromBrush(new Date("2026-07-02T00:00:00Z"), new Date("2026-07-05T00:00:00Z"))
    expect(daily).toEqual({ from: "2026-07-02", to: "2026-07-05" })
  })

  it("steps the grain down when a range is no longer than one bucket", () => {
    expect(stepGrainDown("week", { from: "2026-07-01", to: "2026-07-05" })).toBe("day")
    expect(stepGrainDown("month", { from: "2026-07-01", to: "2026-07-15" })).toBe("week")
    expect(stepGrainDown("month", { from: "2026-07-01", to: "2026-07-04" })).toBe("day")
    expect(stepGrainDown("day", { from: "2026-07-01", to: "2026-07-02" })).toBeNull()
    expect(stepGrainDown("week", { from: "2026-07-01", to: "2026-08-01" })).toBeNull()
  })

  it("shifts a comparison back by the range's own length", () => {
    const query = queryOfState({
      route: "events",
      from: "2026-07-08",
      to: "2026-07-15",
      filters: [],
    })
    const previous = previousPeriod(query)
    expect(previous.from.toString()).toBe("2026-07-01")
    expect(previous.to.toString()).toBe("2026-07-08")
  })

  it("makes a filter per dimension, unset for a missing value, skipping structural keys", () => {
    expect(
      filtersForPoint({ group: { source: "web", "prop:plan": null, measure: "ratio" } }),
    ).toEqual([
      { terms: [{ dimension: "source", op: "eq", value: "web" }] },
      { terms: [{ dimension: "prop:plan", op: "unset" }] },
    ])
  })

  it("round-trips a point reference holding colons", () => {
    const ref = encodePointRef("tab", "a:b · c", "2026-07-01 13:00:00")
    expect(decodePointRef(ref)).toEqual({
      tabId: "tab",
      seriesKey: "a:b · c",
      bucket: "2026-07-01 13:00:00",
    })
    expect(decodePointRef(encodePointRef("tab", "value", null))?.bucket).toBeNull()
  })
})
