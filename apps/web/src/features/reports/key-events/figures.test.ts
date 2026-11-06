import { parseDate } from "@internationalized/date"
import { toWireParams, validateBounds } from "@kansoku-ui/api"
import { describe, expect, it } from "vitest"

import type { KeyEvent } from "./convention"
import { keyEventFigures } from "./figures"

const period = { from: parseDate("2026-10-01"), to: parseDate("2026-10-04") }
const today = parseDate("2026-11-06")

const keyEvent = (event: string, role: KeyEvent["role"]): KeyEvent => ({
  id: event,
  event,
  role,
  description: "",
  metricName: `key:${role}:${event}`,
})

const wire = (query: Parameters<typeof toWireParams>[0]) =>
  Object.fromEntries(toWireParams(query).entries())

const daily = (values: number[]) => ({
  metric: "custom",
  points: values.map((value, index) => ({ bucket: `2026-10-0${index + 1}`, group: {}, value })),
})

describe("keyEventFigures", () => {
  const figures = keyEventFigures([
    keyEvent("payment_completed", "conversion"),
    keyEvent("user_registered", "conversion"),
    keyEvent("feature_used", "important"),
  ])

  it("puts Converted first, then one tile per key event, all of the conversion population", () => {
    expect(figures.map((figure) => figure.id)).toEqual([
      "key-converted",
      "key-payment_completed",
      "key-user_registered",
      "key-feature_used",
    ])
    for (const figure of figures) expect(figure.population).toBe("conversion")
  })

  it("asks valid questions: an unbucketed ratio and daily unique people", () => {
    for (const figure of figures) {
      for (const query of figure.queries(period, [], "week")) {
        expect(validateBounds(query, today)).toEqual({ ok: true })
      }
    }
    const [converted, payment] = figures
    expect(wire(converted!.queries(period, [], "day")[0]!)).toMatchObject({
      events: "payment_completed,user_registered",
      aggregation: "ratio",
      denominatorEvents: "page_view",
    })
    expect(wire(payment!.queries(period, [], "day")[0]!)).toMatchObject({
      metric: "key:conversion:payment_completed",
    })
    expect(wire(payment!.queries(period, [], "day")[0]!)).not.toHaveProperty("timeGrain")
    expect(wire(payment!.queries(period, [], "week")[1]!)).toMatchObject({
      events: "payment_completed",
      aggregation: "unique_count",
    })
  })

  it("reads the ratio as the headline and the daily people as the series and caption", () => {
    const combined = figures[1]!.combine([
      { metric: "key", points: [{ bucket: null, group: {}, value: 0.125 }] },
      daily([40, 44, 48]),
    ])
    expect(combined.headline).toBe(0.125)
    expect(combined.series.points).toHaveLength(3)
    expect(combined.caption).toBe("of visitors · 44 people on an average day")
  })

  it("has no headline when kansoku answers nothing", () => {
    const combined = figures[0]!.combine([{ metric: "key", points: [] }, daily([])])
    expect(combined.headline).toBeNull()
    expect(combined.caption).toBe("of visitors reached a goal")
  })

  it("has no Converted tile without a conversion goal", () => {
    expect(keyEventFigures([keyEvent("feature_used", "important")]).map((f) => f.id)).toEqual([
      "key-feature_used",
    ])
    expect(keyEventFigures([])).toEqual([])
  })
})
