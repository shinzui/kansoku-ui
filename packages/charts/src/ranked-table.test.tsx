import type { MetricResult } from "@kansoku-ui/api"
import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { composeResults, METRIC_PART_KEY } from "./compose"
import { RankedTable, rankedRows, shareWidth } from "./ranked-table"

const reduced = (values: [string | null, number][]): MetricResult => ({
  metric: "m",
  points: values.map(([route, value]) => ({ bucket: null, group: { route }, value })),
})

const COLUMNS = [
  { label: "Sessions", valueKind: "count" as const },
  { label: "Bounce rate", valueKind: "ratio" as const },
]

const composed = composeResults(
  [
    {
      id: "sessions",
      label: "Sessions",
      result: reduced([
        ["/docs", 40],
        ["/", 100],
        [null, 5],
      ]),
    },
    {
      id: "bounce",
      label: "Bounce rate",
      result: reduced([
        ["/", 0.25],
        ["/pricing", 0.5],
      ]),
    },
  ],
  METRIC_PART_KEY,
)

describe("rankedRows", () => {
  it("joins parts on the dimension and sorts by the first column, absent last", () => {
    expect(rankedRows(composed, "route", COLUMNS)).toEqual([
      { value: "/", cells: [100, 0.25] },
      { value: "/docs", cells: [40, null] },
      { value: null, cells: [5, null] },
      { value: "/pricing", cells: [null, 0.5] },
    ])
  })
})

describe("shareWidth", () => {
  it("is the value's share of the largest, bounded and zero when absent", () => {
    expect(shareWidth(50, 200)).toBe(25)
    expect(shareWidth(200, 200)).toBe(100)
    expect(shareWidth(null, 200)).toBe(0)
    expect(shareWidth(3, 0)).toBe(0)
  })
})

describe("RankedTable", () => {
  it("formats each column by its kind and shows absent values as a dash", () => {
    render(<RankedTable result={composed} dimension="route" columns={COLUMNS} ariaLabel="Pages" />)
    const rows = screen.getAllByTestId("ranked-row")
    expect(rows).toHaveLength(4)
    expect(rows[0]?.textContent).toBe("/10025.0%")
    expect(rows[1]?.textContent).toBe("/docs40—")
    expect(rows[2]?.textContent).toContain("(missing)")
    const bars = screen.getAllByTestId("share-bar")
    expect((bars[0] as HTMLElement).style.width).toBe("100%")
    expect((bars[1] as HTMLElement).style.width).toBe("40%")
  })

  it("marks selected rows and can sort by value instead of by count", () => {
    const sizes = composeResults(
      [
        {
          id: "u",
          label: "Users",
          result: reduced([
            ["250", 10],
            [null, 90],
            ["12", 40],
          ]),
        },
      ],
      METRIC_PART_KEY,
    )
    render(
      <RankedTable
        result={sizes}
        dimension="route"
        columns={[{ label: "Users", valueKind: "count" }]}
        isSelected={(value) => value === "12"}
        rowOrder={(left, right) =>
          left === null || right === null
            ? Number(left === null) - Number(right === null)
            : Number(left) - Number(right)
        }
        ariaLabel="Sizes"
      />,
    )
    const rows = screen.getAllByTestId("ranked-row")
    expect(rows.map((row) => row.textContent)).toEqual(["1240", "25010", "(missing)90"])
    expect(rows[0]?.getAttribute("data-active")).toBe("true")
    expect(rows[1]?.hasAttribute("data-active")).toBe(false)
    expect(screen.getByLabelText("Filtered to")).toBeTruthy()
  })

  it("shows the first rows and reveals the rest", () => {
    const many = composeResults(
      [
        {
          id: "s",
          label: "Sessions",
          result: reduced(Array.from({ length: 12 }, (_, i) => [`/p${i}`, 100 - i] as const)),
        },
      ],
      METRIC_PART_KEY,
    )
    render(
      <RankedTable
        result={many}
        dimension="route"
        columns={[COLUMNS[0] as (typeof COLUMNS)[number]]}
        valueLabel={(value) => `page ${value}`}
        ariaLabel="Pages"
      />,
    )
    expect(screen.getAllByTestId("ranked-row")).toHaveLength(8)
    expect(screen.getAllByTestId("ranked-row")[0]?.textContent).toContain("page /p0")
    fireEvent.click(screen.getByRole("button", { name: "Show all 12" }))
    expect(screen.getAllByTestId("ranked-row")).toHaveLength(12)
  })
})
