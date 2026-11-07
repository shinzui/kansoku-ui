import { parseDate } from "@internationalized/date"
import { toWireParams, validateBounds } from "@kansoku-ui/api"
import type { MetricResult } from "@kansoku-ui/api"
import { describe, expect, it } from "vitest"

import { WEB_FIGURES } from "../reports/figures"
import {
  OVERVIEW_PANELS,
  OVERVIEW_TILES,
  overviewRange,
  overviewTileQueries,
  combineOverviewTile,
} from "./queries"

const today = parseDate("2026-11-04")
const { current, previous } = overviewRange(today)

describe("overviewRange", () => {
  it("is the last thirty closed days and the thirty before", () => {
    expect(current.from.toString()).toBe("2026-10-05")
    expect(current.to.toString()).toBe("2026-11-04")
    expect(previous.from.toString()).toBe("2026-09-05")
    expect(previous.to.toString()).toBe("2026-10-05")
  })
})

const params = (id: string) =>
  toWireParams(OVERVIEW_TILES.find((tile) => tile.id === id)?.query(current) as never)

describe("the overview's queries", () => {
  const queries = [
    ...OVERVIEW_TILES.flatMap((tile) =>
      [current, previous].flatMap((period) => overviewTileQueries(tile, period)),
    ),
    ...OVERVIEW_PANELS.map((panel) => panel.query(current)),
  ]

  it.each(queries.map((query) => [query.route, query] as const))(
    "%s is within kansoku's bounds",
    (_, query) => {
      expect(validateBounds(query, today)).toEqual({ ok: true })
    },
  )

  it("asks for what each tile shows", () => {
    expect(params("bounce-rate").get("measure")).toBe("bounce_rate")
    expect(params("users").get("window")).toBe("calendar")
    expect(params("revenue").get("timeGrain")).toBe("day")
  })
})

const series = (values: number[]): MetricResult => ({
  metric: "sessions",
  points: values.map((value, i) => ({
    bucket: `2026-10-${String(i + 1).padStart(2, "0")}`,
    group: {},
    value,
  })),
})
const bounce = OVERVIEW_TILES.find((tile) => tile.id === "bounce-rate")!

describe("Overview headline recipes", () => {
  it("shares the Sessions query while keeping the daily bounce query primary", () => {
    for (const period of [current, previous]) {
      const [rate, count] = overviewTileQueries(bounce, period)
      expect(toWireParams(rate!).get("timeGrain")).toBe("day")
      expect(toWireParams(rate!).get("measure")).toBe("bounce_rate")
      expect(toWireParams(count!).toString()).toBe(
        toWireParams(
          OVERVIEW_TILES.find((tile) => tile.id === "sessions")!.query(period),
        ).toString(),
      )
    }
  })

  it("weights unequal traffic, ignores zero-session days, and retains the daily series", () => {
    const rates = series([1, 0.5, 0])
    const counts = series([1, 100, 0])
    const combined = combineOverviewTile(bounce, [rates, counts])
    expect(combined.headline).toBeCloseTo(51 / 101, 10)
    expect(combined.series).toBe(rates)
    expect(combined.headline).toBe(
      WEB_FIGURES.find((figure) => figure.id === "bounce-rate")!.combine([rates, counts]).headline,
    )
    expect(
      combineOverviewTile(bounce, [rates, { ...counts, points: counts.points.toReversed() }])
        .headline,
    ).toBe(combined.headline)
    expect(
      combineOverviewTile(bounce, [series([1, 0.5, 0, 0, 0]), series([1, 100, 0, 0, 0])]).headline,
    ).toBe(combined.headline)
    expect(combineOverviewTile(bounce, [series([1, 0, 0]), series([1, 3, 0])]).headline).toBe(0.25)
  })

  it("counts true zero rates with traffic and keeps missing denominators absent", () => {
    expect(combineOverviewTile(bounce, [series([0]), series([5])]).headline).toBe(0)
    expect(combineOverviewTile(bounce, [series([1, 0]), series([1, 3])]).headline).toBe(0.25)
    for (const answers of [
      [],
      [series([1])],
      [series([1]), series([0])],
      [series([]), series([])],
      [series([1]), { ...series([1]), points: [{ bucket: "other", group: {}, value: 1 }] }],
    ]) {
      expect(combineOverviewTile(bounce, answers).headline).toBeNull()
    }
  })

  it("preserves sums and Active users' daily average", () => {
    for (const tile of OVERVIEW_TILES.filter((candidate) => candidate.id !== "bounce-rate")) {
      expect(overviewTileQueries(tile, current)).toHaveLength(1)
      expect(combineOverviewTile(tile, [series([1, 2, 6])]).headline).toBe(
        tile.id === "users" ? 3 : 9,
      )
    }
  })
})
