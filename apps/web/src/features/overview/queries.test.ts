import { parseDate } from "@internationalized/date"
import { toWireParams, validateBounds } from "@kansoku-ui/api"
import { describe, expect, it } from "vitest"

import { OVERVIEW_PANELS, OVERVIEW_TILES, overviewRange, sumByGroup } from "./queries"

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

describe("the overview's queries", () => {
  const queries = [
    ...OVERVIEW_TILES.map((tile) => tile.query(current)),
    ...OVERVIEW_PANELS.map((panel) => panel.query(current)),
  ]

  it.each(queries.map((query) => [query.route, query] as const))(
    "%s is within kansoku's bounds",
    (_, query) => {
      expect(validateBounds(query, today)).toEqual({ ok: true })
    },
  )

  it("asks for what each tile shows", () => {
    const params = (id: string) =>
      toWireParams(OVERVIEW_TILES.find((tile) => tile.id === id)?.query(current) as never)
    expect(params("bounce-rate").get("measure")).toBe("bounce_rate")
    expect(params("users").get("window")).toBe("calendar")
    expect(params("revenue").get("timeGrain")).toBe("day")
  })
})

describe("sumByGroup", () => {
  it("makes one unbucketed point per group", () => {
    const result = sumByGroup({
      metric: "acquisition",
      points: [
        { bucket: "2026-10-01", group: { channel: "direct" }, value: 2 },
        { bucket: "2026-11-01", group: { channel: "direct" }, value: 3 },
        { bucket: "2026-10-01", group: { channel: "email" }, value: 1 },
      ],
    })
    expect(result.points).toEqual([
      { bucket: null, group: { channel: "direct" }, value: 5 },
      { bucket: null, group: { channel: "email" }, value: 1 },
    ])
  })
})
