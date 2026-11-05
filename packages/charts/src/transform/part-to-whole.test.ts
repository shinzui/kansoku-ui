import { metricResult, type MetricResult } from "@kansoku-ui/api"
import { fixture } from "@kansoku-ui/testing"
import { describe, expect, it } from "vitest"

import { COHORT_PART_KEY, composeResults } from "../compose"
import { toCsv } from "../export/csv"
import { supportedKinds } from "../kinds"
import { contributionWaterfall, lifecycleWaterfall, toLifecycle, toTreemap } from "./part-to-whole"

const load = (name: string) => metricResult.parse(fixture(name))
const leavesOf = (nodes: ReturnType<typeof toTreemap>["nodes"]) =>
  nodes.filter((node) => node.value !== null)

describe("toTreemap", () => {
  it("makes a root and a leaf per group for one dimension, reduced over the range", () => {
    const result = load("events.grouped")
    const { nodes, total } = toTreemap(result, "sum")
    const leaves = leavesOf(nodes)
    expect(nodes[0]).toMatchObject({ id: "root", parentId: null })
    expect(leaves.map((leaf) => leaf.label).toSorted()).toEqual(["app", "service", "web", "worker"])
    expect(leaves.every((leaf) => leaf.parentId === "root")).toBe(true)
    expect(total).toBe(result.points.reduce((sum, point) => sum + point.value, 0))
    const shares = leaves.reduce((sum, leaf) => sum + leaf.share, 0)
    expect(shares).toBeCloseTo(1)
  })

  it("nests the second dimension inside the first, with ids from positions", () => {
    const { nodes } = toTreemap(load("events.grouped2"), "sum")
    const parents = nodes.filter((node) => node.parentId === "root")
    expect(parents.map((parent) => parent.label).toSorted()).toEqual([
      "app",
      "service",
      "web",
      "worker",
    ])
    const leaves = leavesOf(nodes)
    expect(leaves.every((leaf) => parents.some((parent) => parent.id === leaf.parentId))).toBe(true)
    expect(new Set(nodes.map((node) => node.id)).size).toBe(nodes.length)
    expect(leaves.every((leaf) => /^\d+\.\d+$/.test(leaf.id))).toBe(true)
  })

  it("keeps values a path delimiter would split, as ordinary labels", () => {
    const { nodes } = toTreemap(
      {
        metric: "x",
        points: [
          { bucket: null, group: { route: "/pricing/a.b" }, value: 2 },
          { bucket: null, group: { route: "/docs" }, value: 1 },
        ],
      },
      "sum",
    )
    expect(leavesOf(nodes).map((leaf) => leaf.label)).toEqual(["/pricing/a.b", "/docs"])
  })

  it("drops what an area cannot show, and says how many", () => {
    const { nodes, dropped } = toTreemap(
      {
        metric: "x",
        points: [
          { bucket: null, group: { source: "a" }, value: 2 },
          { bucket: null, group: { source: "b" }, value: 0 },
          { bucket: null, group: { source: "c" }, value: -1 },
        ],
      },
      "sum",
    )
    expect(leavesOf(nodes)).toHaveLength(1)
    expect(dropped).toBe(2)
  })

  it("folds past the limit into (other), keeping the largest", () => {
    const points = Array.from({ length: 5 }, (_, index) => ({
      bucket: null,
      group: { source: `s${index}` },
      value: index + 1,
    }))
    const { nodes, total } = toTreemap({ metric: "x", points }, "sum", 2)
    const leaves = leavesOf(nodes)
    expect(leaves.map((leaf) => leaf.label).toSorted()).toEqual(["(other)", "s3", "s4"])
    expect(leaves.find((leaf) => leaf.label === "(other)")?.value).toBe(6)
    expect(total).toBe(15)
  })
})

describe("toLifecycle", () => {
  const result = load("lifecycle")

  it("negates dormant for its place only, and keeps kansoku's count", () => {
    const { rows } = toLifecycle(result)
    const dormant = rows.filter((row) => row.status === "dormant")
    expect(dormant.length).toBeGreaterThan(0)
    expect(dormant.every((row) => row.value >= 0 && row.signed === -row.value)).toBe(true)
    const others = rows.filter((row) => row.status !== "dormant")
    expect(others.every((row) => row.signed === row.value)).toBe(true)
  })

  it("nets who joined against who left, with no returning users in it", () => {
    const { rows, net } = toLifecycle(result)
    const first = net[0]
    if (!first) throw new Error("no net")
    const on = (status: string) =>
      rows.find((row) => row.bucket === first.bucket && row.status === status)?.value ?? 0
    expect(first.net).toBe(on("new") + on("resurrecting") - on("dormant"))
    expect(net.map((row) => row.bucket)).toEqual(net.map((row) => row.bucket).toSorted())
  })

  it("never exports a negative: the table and the CSV are kansoku's", () => {
    expect(toCsv(result)).not.toContain(",-")
  })
})

describe("waterfalls", () => {
  it("walks lifecycle from new to the net change", () => {
    const result = load("lifecycle")
    const rows = lifecycleWaterfall(result)
    expect(rows.map((row) => [row.label, row.kind])).toEqual([
      ["New", "increase"],
      ["Resurrecting", "increase"],
      ["Dormant", "decrease"],
      ["Net change", "total"],
    ])
    const sum = (status: string) =>
      result.points
        .filter((point) => point.group.status === status)
        .reduce((total, point) => total + point.value, 0)
    const net = sum("new") + sum("resurrecting") - sum("dormant")
    expect(rows[3]?.end).toBe(net)
    expect(rows[2]?.end).toBe(net)
    expect(rows[3]?.start).toBe(0)
  })

  it("lands on the current total, having added every step to the previous one", () => {
    const rows = contributionWaterfall(load("events.grouped"), load("events.grouped.previous"))
    const [first] = rows
    const last = rows.at(-1)
    expect(first?.label).toBe("Previous")
    expect(last?.label).toBe("Current")
    const steps = rows.slice(1, -1)
    const added = steps.reduce((sum, row) => sum + row.delta, first?.end ?? 0)
    expect(added).toBe(last?.end)
    for (const [index, row] of steps.entries()) {
      expect(row.start).toBe(rows[index]?.end)
    }
    const current = load("events.grouped").points.reduce((sum, point) => sum + point.value, 0)
    expect(last?.end).toBe(current)
  })

  it("orders steps by the size of their change, down or up", () => {
    const steps = contributionWaterfall(
      load("events.grouped"),
      load("events.grouped.previous"),
    ).slice(1, -1)
    const sizes = steps.map((row) => Math.abs(row.delta))
    expect(sizes).toEqual(sizes.toSorted((left, right) => right - left))
    expect(steps.every((row) => row.kind === (row.delta >= 0 ? "increase" : "decrease"))).toBe(true)
  })

  it("treats a group one period lacks as zero there, so it still adds up", () => {
    const answer = (points: [string, number][]): MetricResult => ({
      metric: "events",
      points: points.map(([source, value]) => ({
        bucket: "2026-07-01",
        group: { source },
        value,
      })),
    })
    const rows = contributionWaterfall(
      answer([
        ["kept", 5],
        ["appeared", 3],
      ]),
      answer([
        ["kept", 4],
        ["gone", 2],
      ]),
    )
    expect(rows.map((row) => [row.label, row.delta])).toEqual([
      ["Previous", 6],
      ["appeared", 3],
      ["gone", -2],
      ["kept", 1],
      ["Current", 8],
    ])
  })

  it("folds the smallest changes, keeping the sum", () => {
    const answer = (scale: number): MetricResult => ({
      metric: "events",
      points: Array.from({ length: 5 }, (_, index) => ({
        bucket: "2026-07-01",
        group: { source: `s${index}` },
        value: (index + 1) * scale,
      })),
    })
    const rows = contributionWaterfall(answer(2), answer(1), 2)
    expect(rows.map((row) => row.label)).toEqual(["Previous", "s4", "s3", "(other)", "Current"])
    expect(rows.at(-2)?.end).toBe(rows.at(-1)?.end)
  })
})

describe("what is offered", () => {
  const composed = composeResults(
    [{ id: "a", label: "A", result: load("lifecycle") }],
    COHORT_PART_KEY,
  )

  it("keeps a lifecycle grouped by a dimension on today's kinds", () => {
    const grouped: MetricResult = {
      metric: "lifecycle",
      points: load("lifecycle").points.map((point) => ({
        ...point,
        group: { ...point.group, source: "web" },
      })),
    }
    const kinds = supportedKinds(grouped)
    expect(kinds).not.toContain("diverging")
    expect(kinds).not.toContain("waterfall")
    expect(kinds).toContain("line")
  })

  it("offers none of the three over a composed answer", () => {
    const kinds = supportedKinds(composed, undefined, { canCompare: true })
    for (const kind of ["treemap", "diverging", "waterfall"] as const) {
      expect(kinds).not.toContain(kind)
    }
  })

  it("offers a contribution waterfall only where the steps add up", () => {
    const events = load("events.grouped")
    const query = (fields: object) =>
      ({ ...fields, from: {}, to: {}, filters: [] }) as unknown as Parameters<
        typeof supportedKinds
      >[1]
    expect(supportedKinds(events, query({ route: "events" }), { canCompare: true })).toContain(
      "waterfall",
    )
    expect(supportedKinds(events, query({ route: "users" }), { canCompare: true })).not.toContain(
      "waterfall",
    )
    expect(supportedKinds(events, query({ route: "events" }))).not.toContain("waterfall")
  })

  it("offers a treemap for sizes, overlapping or not, but not for rates and durations", () => {
    const events = load("events.grouped")
    const query = (fields: object) =>
      ({ ...fields, from: {}, to: {}, filters: [] }) as unknown as Parameters<
        typeof supportedKinds
      >[1]
    expect(supportedKinds(events, query({ route: "users" }))).toContain("treemap")
    expect(
      supportedKinds(events, query({ route: "sessions", measure: "bounce_rate" })),
    ).not.toContain("treemap")
    expect(
      supportedKinds(events, query({ route: "sessions", measure: "average_duration_seconds" })),
    ).not.toContain("treemap")
    expect(supportedKinds(events, query({ route: "custom", aggregation: "ratio" }))).not.toContain(
      "treemap",
    )
    expect(supportedKinds(events, query({ route: "custom", metric: "saved" }))).not.toContain(
      "treemap",
    )
    expect(
      supportedKinds(load("conversion.grouped"), query({ route: "conversion" })),
    ).not.toContain("treemap")
  })
})
