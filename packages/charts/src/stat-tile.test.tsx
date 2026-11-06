import type { MetricResult } from "@kansoku-ui/api"
import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { StatTile } from "./stat-tile"

const result = (points: [bucket: string, value: number][]): MetricResult => ({
  metric: "sessions",
  points: points.map(([bucket, value]) => ({ bucket, group: {}, value })),
})

describe("StatTile statHeadline", () => {
  const series = result([
    ["2026-10-01", 0.1],
    ["2026-10-02", 0.5],
  ])

  it("shows the given headline and its delta instead of reducing the series", () => {
    render(
      <StatTile
        result={series}
        title="Bounce rate"
        options={{
          valueKind: "ratio",
          statHeadline: { current: 0.4, previous: 0.5 },
          comparison: { result: series, label: "previous period" },
        }}
      />,
    )
    expect(screen.getByTestId("stat-value").textContent).toBe("40.0%")
    expect(screen.getByTestId("stat-delta").textContent).toBe("−20.0% vs previous period")
  })

  it("shows no delta until the previous headline is known", () => {
    render(
      <StatTile
        result={series}
        options={{ valueKind: "ratio", statHeadline: { current: 0.4, previous: null } }}
      />,
    )
    expect(screen.getByTestId("stat-value").textContent).toBe("40.0%")
    expect(screen.queryByTestId("stat-delta")).toBeNull()
  })
})
