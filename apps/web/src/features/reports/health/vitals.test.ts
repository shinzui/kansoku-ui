import { parseDate } from "@internationalized/date"
import type { MetricResult } from "@kansoku-ui/api"
import { toWireParams, validateBounds } from "@kansoku-ui/api"
import { describe, expect, it } from "vitest"

import { NOT_BOT } from "./errors"
import {
  MIN_PAGE_SAMPLES,
  rateVital,
  SLOWEST_PAGES,
  VITAL_FIGURES,
  vitalCaption,
  vitalQuery,
  VITALS,
} from "./vitals"

const period = { from: parseDate("2026-10-01"), to: parseDate("2026-10-31") }
const today = parseDate("2026-11-06")
const vital = (id: string) => VITALS.find((candidate) => candidate.id === id) ?? VITALS[0]!

const byRoute = (values: Record<string, number>): MetricResult => ({
  metric: "m",
  points: Object.entries(values).map(([route, value]) => ({
    bucket: null,
    group: { route },
    value,
  })),
})

describe("rateVital", () => {
  it("rates each vital at its published boundaries", () => {
    expect(rateVital(vital("LCP"), 2500)).toBe("good")
    expect(rateVital(vital("LCP"), 2501)).toBe("needs-improvement")
    expect(rateVital(vital("LCP"), 4000)).toBe("needs-improvement")
    expect(rateVital(vital("LCP"), 4001)).toBe("poor")
    expect(rateVital(vital("INP"), 200)).toBe("good")
    expect(rateVital(vital("INP"), 501)).toBe("poor")
    expect(rateVital(vital("CLS"), 0.1)).toBe("good")
    expect(rateVital(vital("CLS"), 0.26)).toBe("poor")
    expect(rateVital(vital("FCP"), 1800)).toBe("good")
    expect(rateVital(vital("TTFB"), 1801)).toBe("poor")
    expect(rateVital(vital("LCP"), null)).toBeNull()
  })

  it("names the rating and the samples in the caption", () => {
    expect(vitalCaption(vital("LCP"), 2800, 1204)).toBe("Needs improvement · 1,204 samples")
    expect(vitalCaption(vital("CLS"), 0.05, 1)).toBe("Good · 1 sample")
    expect(vitalCaption(vital("LCP"), null, 0)).toBe("No samples")
  })
})

describe("vitalQuery", () => {
  it("pairs a p75 with a count of exactly the samples it used", () => {
    const options = { grain: "none" as const, groupBy: ["route" as const] }
    const p75 = vitalQuery(period, [], vital("LCP"), { ...options, measure: "p75" })
    const samples = vitalQuery(period, [], vital("LCP"), { ...options, measure: "samples" })
    const wire = toWireParams(p75)
    expect(wire.get("aggregation")).toBe("percentile")
    expect(wire.get("property")).toBe("value")
    expect(wire.get("quantile")).toBe("0.75")
    expect(wire.getAll("filter")).toEqual(
      expect.arrayContaining([
        '{"dimension":"prop:metric","op":"eq","value":"LCP"}',
        '{"dimension":"prop:value","op":"set"}',
      ]),
    )
    const { aggregation, property, quantile, ...rest } = p75 as typeof p75 & {
      aggregation?: string
      property?: string
      quantile?: number
    }
    expect([aggregation, property, quantile]).toEqual(["percentile", "value", 0.75])
    expect(samples).toEqual({ ...rest, aggregation: "count" })
    expect(p75.filters).toContainEqual(NOT_BOT)
  })

  it("asks for each tile's headline over the whole range, within kansoku's bounds", () => {
    for (const figure of VITAL_FIGURES) {
      const queries = figure.queries(period, [], "day")
      expect(queries.map((query) => query.timeGrain)).toEqual(["day", "none", "none"])
      for (const query of queries) expect(validateBounds(query, today)).toEqual({ ok: true })
    }
  })
})

describe("the slowest pages", () => {
  it("leave out pages with fewer than five samples, in both columns", () => {
    const view = SLOWEST_PAGES.views[0]!
    const p75 = byRoute({ "/": 3100, "/docs": 2200, "/careers": 9000 })
    const samples = byRoute({ "/": 12, "/docs": MIN_PAGE_SAMPLES, "/careers": 4 })
    const [first, second] = view.columns
    const routes = (result: MetricResult) => result.points.map((point) => point.group.route)
    expect(routes(first!.reduce([p75, samples]))).toEqual(["/", "/docs"])
    expect(routes(second!.reduce([samples]))).toEqual(["/", "/docs"])
    expect(SLOWEST_PAGES.views.map((candidate) => candidate.columns[0]?.label)).toEqual([
      "LCP p75",
      "INP p75",
      "CLS p75",
    ])
  })
})
