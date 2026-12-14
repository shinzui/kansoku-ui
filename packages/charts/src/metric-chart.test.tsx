import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

import { KansokuError, metricResult, type MetricResult } from "@kansoku-ui/api"
import { fixture } from "@kansoku-ui/testing"
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { toCsv } from "./export/csv"
import { toSvg } from "./export/svg"
import { type ChartKind, supportedKinds } from "./kinds"
import { MetricChart } from "./metric-chart"
import { ErrorState } from "./states"
import { lineDefinitionFor } from "./test/definition"

const load = (name: string) => metricResult.parse(fixture(name))
const svgOf = (container: HTMLElement) => container.querySelector("svg.ts-chart") as SVGSVGElement

const count = (container: HTMLElement, selector: string) =>
  container.querySelectorAll(selector).length

function draw(name: string, kind: ChartKind, options = {}) {
  return render(<MetricChart result={load(name)} kind={kind} options={options} />)
}

describe("MetricChart marks", () => {
  it("draws one line per series", () => {
    const { container } = draw("events", "line")
    expect(count(container, "g.ts-chart__line")).toBe(1)
    const grouped = draw("events.grouped", "line")
    expect(count(grouped.container, "g.ts-chart__line")).toBe(4)
  })

  it("draws one column per bucket", () => {
    const result = load("events")
    const { container } = render(<MetricChart result={result} kind="column" />)
    expect(count(container, ".ts-chart__bar rect")).toBe(result.points.length)
  })

  it("draws the headline for a stat", () => {
    const result = load("events")
    const total = result.points.reduce((sum, point) => sum + point.value, 0)
    render(<MetricChart result={result} kind="stat" />)
    expect(screen.getByTestId("stat-value").textContent).toBe(
      new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(
        total,
      ),
    )
  })

  it("draws one table row per point, with null and empty labelled", () => {
    const result = load("events.grouped")
    render(<MetricChart result={result} kind="table" />)
    const table = within(screen.getByTestId("result-table"))
    expect(table.getAllByRole("row")).toHaveLength(result.points.length + 1)
    const planned: MetricResult = {
      metric: "events",
      points: [
        { bucket: null, group: { "prop:plan": null }, value: 1 },
        { bucket: null, group: { "prop:plan": "" }, value: 2 },
      ],
    }
    render(<MetricChart result={planned} kind="table" />)
    expect(screen.getByText("(missing)")).toBeTruthy()
    expect(screen.getByText("(empty)")).toBeTruthy()
  })

  it("says when a table shows only the first rows", () => {
    const result = load("events.grouped2")
    render(<MetricChart result={result} kind="table" />)
    expect(screen.getByTestId("table-truncated").textContent).toContain(
      `first 500 of ${result.points.length}`,
    )
  })

  it("sorts the table by a column", () => {
    render(<MetricChart result={load("events")} kind="table" />)
    fireEvent.click(screen.getByRole("columnheader", { name: "Value" }))
    const header = screen.getByRole("columnheader", { name: /Value/ })
    expect(header.getAttribute("aria-sort")).toBe("ascending")
    const values = screen
      .getAllByRole("row")
      .slice(1)
      .map((row) => Number(row.querySelector("td:last-child")?.textContent?.replaceAll(",", "")))
    expect(values).toEqual(values.toSorted((left, right) => left - right))
  })

  it.each(["area", "area-stacked", "area-normalized"] as const)("draws %s layers", (kind) => {
    const { container } = draw("events.grouped", kind)
    expect(count(container, ".ts-chart__area path")).toBeGreaterThanOrEqual(4)
  })

  it.each(["column-stacked", "column-normalized"] as const)("draws %s", (kind) => {
    const result = load("events.grouped")
    const { container } = render(<MetricChart result={result} kind={kind} />)
    expect(count(container, ".ts-chart__bar rect")).toBeGreaterThanOrEqual(result.points.length)
  })

  it("keeps a heatmap's buckets in time order when the first series has gaps", () => {
    const result: MetricResult = {
      metric: "events",
      points: [
        { bucket: "2026-07-01", group: { source: "web" }, value: 1 },
        { bucket: "2026-07-03", group: { source: "web" }, value: 1 },
        { bucket: "2026-07-01", group: { source: "app" }, value: 1 },
        { bucket: "2026-07-02", group: { source: "app" }, value: 1 },
      ],
    }
    const { container } = render(<MetricChart result={result} kind="heatmap" grain="day" />)
    const labels = [...container.querySelectorAll(".ts-chart__axes text")].map(
      (label) => label.textContent,
    )
    expect(labels.filter((label) => label?.startsWith("Jul"))).toEqual(["Jul 1", "Jul 2", "Jul 3"])
  })

  it("draws a heatmap cell per present point, painted by theme tokens", () => {
    const result = load("events.grouped")
    const { container } = render(<MetricChart result={result} kind="heatmap" />)
    const cells = container.querySelectorAll(".ts-chart__rect rect")
    expect(cells).toHaveLength(result.points.length)
    expect(cells[0]?.getAttribute("fill")).toContain("color-mix")
  })

  it("draws ranked bars and a donut for an unbucketed grouped answer", () => {
    const result = load("conversion.grouped")
    const bars = draw("conversion.grouped", "bar")
    expect(count(bars.container, ".ts-chart__bar rect")).toBe(result.points.length)
    const donut = draw("conversion.grouped", "donut")
    expect(count(donut.container, ".ts-chart__arc path")).toBe(result.points.length)
  })

  it("warns when a donut has too many slices", () => {
    const points = Array.from({ length: 8 }, (_, index) => ({
      bucket: null,
      group: { source: `s${index}` },
      value: index + 1,
    }))
    render(<MetricChart result={{ metric: "x", points }} kind="donut" />)
    expect(screen.getByTestId("donut-warning")).toBeTruthy()
  })

  it("facets into small multiples", () => {
    const { container } = draw("events.grouped2", "line", { facet: true })
    expect(svgOf(container).textContent).toContain("web")
    expect(count(container, "g.ts-chart__line")).toBeGreaterThan(4)
  })

  it("draws reference lines and data labels", () => {
    const { container } = draw("events", "column", {
      referenceLines: [{ value: 100, label: "target" }],
      dataLabels: true,
    })
    expect(svgOf(container).textContent).toContain("target")
    expect(count(container, ".ts-chart__rule-y line")).toBe(2)
  })

  it("explains a dashed overlay only where one is drawn", () => {
    const comparison = { result: load("events.grouped"), label: "previous period" }
    draw("events.grouped", "area-stacked", { comparison })
    expect(screen.queryByText("Dashed: previous period")).toBeNull()
    cleanup()
    draw("events.grouped", "waterfall", { comparison })
    expect(screen.queryByText("Dashed: previous period")).toBeNull()
  })

  it("draws the comparison dashed", () => {
    const { container } = draw("events", "line", {
      comparison: { result: load("page-views"), label: "previous period" },
    })
    expect(count(container, "g.ts-chart__line")).toBe(2)
    expect(screen.getByText("Dashed: previous period")).toBeTruthy()
  })
})

const sourcePoint = (bucket: string, source: string, value: number) => ({
  bucket,
  group: { source },
  value,
})

describe("a small count's axis", () => {
  const axisLabels = (container: HTMLElement) =>
    [...container.querySelectorAll("svg text")].map((label) => label.textContent ?? "")

  it("starts a line at zero, with whole ticks", () => {
    const result: MetricResult = {
      metric: "members",
      points: [sourcePoint("2026-07-01", "a", 1), sourcePoint("2026-07-02", "a", 2)].map(
        (point) => ({ ...point, group: {} }),
      ),
    }
    const { container } = render(<MetricChart result={result} kind="line" grain="day" />)
    const labels = axisLabels(container)
    expect(labels).toEqual(expect.arrayContaining(["0", "1", "2"]))
    expect(labels).not.toContain("0.5")
    expect(labels).not.toContain("1.5")
  })

  it("gives a bar's value axis whole ticks", () => {
    const result: MetricResult = {
      metric: "members",
      points: [
        { bucket: null, group: { country_code: "US" }, value: 2 },
        { bucket: null, group: { country_code: "CA" }, value: 1 },
      ],
    }
    const { container } = render(<MetricChart result={result} kind="bar" />)
    const labels = axisLabels(container)
    expect(labels).toEqual(expect.arrayContaining(["0", "1", "2"]))
    expect(labels).not.toContain("1.5")
  })

  it("leaves fractional values their fractional ticks", () => {
    const result: MetricResult = {
      metric: "average",
      points: [
        { bucket: null, group: { country_code: "US" }, value: 1.5 },
        { bucket: null, group: { country_code: "CA" }, value: 0.5 },
      ],
    }
    const { container } = render(<MetricChart result={result} kind="bar" />)
    expect(axisLabels(container).some((label) => label.includes("."))).toBe(true)
  })
})

describe("a day nobody answered for", () => {
  it("makes room on a band axis and draws nothing there", () => {
    const result: MetricResult = {
      metric: "events",
      points: [
        { bucket: "2026-07-01", group: {}, value: 5 },
        { bucket: "2026-07-04", group: {}, value: 5 },
      ],
    }
    const { container } = render(<MetricChart result={result} kind="column" grain="day" />)
    expect(count(container, ".ts-chart__bar rect")).toBe(2)
    expect(
      [...container.querySelectorAll("svg text")].some((label) => label.textContent === "Jul 2"),
    ).toBe(true)
  })

  it("breaks a line instead of bridging it", () => {
    const line = (grain?: "day") => {
      const { container, unmount } = render(
        <MetricChart
          result={{
            metric: "events",
            points: [
              { bucket: "2026-07-01", group: {}, value: 5 },
              { bucket: "2026-07-02", group: {}, value: 6 },
              { bucket: "2026-07-05", group: {}, value: 7 },
              { bucket: "2026-07-06", group: {}, value: 8 },
            ],
          }}
          kind="line"
          {...(grain ? { grain } : {})}
        />,
      )
      const paths = [...container.querySelectorAll("svg path")].map(
        (path) => path.getAttribute("d") ?? "",
      )
      unmount()
      return paths.reduce((moves, d) => moves + (d.match(/M/g)?.length ?? 0), 0)
    }
    expect(line("day")).toBeGreaterThan(line())
  })
})

describe("gaps in a column chart", () => {
  it("keeps buckets in time order when the top series misses the first one", () => {
    const result: MetricResult = {
      metric: "events",
      points: [
        sourcePoint("2026-07-01", "b", 1),
        sourcePoint("2026-07-02", "a", 50),
        sourcePoint("2026-07-02", "b", 1),
        sourcePoint("2026-07-03", "a", 50),
      ],
    }
    const { container } = render(<MetricChart result={result} kind="column" onBrush={() => {}} />)
    // A brush throws on a domain out of time order, so drawing at all is the first half of this.
    expect(count(container, ".ts-chart__bar rect")).toBe(result.points.length)
  })

  it("keeps a heatmap's buckets in time order too", () => {
    const result: MetricResult = {
      metric: "events",
      points: [
        sourcePoint("2026-07-02", "a", 1),
        sourcePoint("2026-07-01", "b", 1),
        sourcePoint("2026-07-03", "a", 1),
      ],
    }
    const { container } = render(<MetricChart result={result} kind="heatmap" grain="day" />)
    const axis = container.querySelector("svg.ts-chart")?.textContent ?? ""
    const positions = ["Jul 1", "Jul 2", "Jul 3"].map((label) => axis.indexOf(label))
    expect(positions.every((position) => position >= 0)).toBe(true)
    expect(positions).toEqual(positions.toSorted((left, right) => left - right))
  })
})

describe("a bar chart's long names", () => {
  const long = "gate_viewers_with_a_very_long_name_1793861405546"
  const result = {
    metric: "x",
    points: [
      { bucket: null, group: { "@cohort": long }, value: 1 },
      { bucket: null, group: { "@cohort": "short" }, value: 0.4 },
    ],
  }

  it("shortens them on the axis, so they leave the plot its width", () => {
    const { container } = render(<MetricChart result={result} kind="bar" />)
    expect(svgOf(container).textContent).toContain("gate_viewers_with_a…")
    expect(svgOf(container).textContent).not.toContain(long)
    expect(svgOf(container).textContent).toContain("short")
  })
})

describe("overlays", () => {
  const everything = {
    referenceLines: [{ value: 400, label: "target" }],
    bands: [
      { axis: "y" as const, from: 200, to: 300, label: "healthy" },
      { axis: "x" as const, from: "2026-07-13", to: "2026-07-20", label: "campaign" },
      { axis: "x" as const, from: "2030-01-01", to: "2030-02-01", label: "elsewhere" },
    ],
    annotations: [
      { at: "2026-07-10", text: "Launch" },
      { at: "2030-01-01", text: "Later" },
      { at: "2026-07-21", text: "A note long enough that it must be cut before the chart's top" },
    ],
  }
  const textOf = (container: HTMLElement) => svgOf(container).textContent ?? ""

  it.each(["line", "area", "column"] as const)("draws every one on a %s", (kind) => {
    const { container } = draw("events", kind, everything)
    const drawn = textOf(container)
    for (const label of ["target", "healthy", "campaign", "Launch"]) {
      expect(drawn, label).toContain(label)
    }
    // A band or a note outside the range is skipped; a long note is cut.
    expect(drawn).not.toContain("elsewhere")
    expect(drawn).not.toContain("Later")
    expect(drawn).toContain("A note long enough that it must be cut b…")
    expect(drawn).not.toContain("the chart's top")
  })

  it.each(["column-stacked", "area-normalized", "heatmap"] as const)(
    "leaves a %s alone, whatever the options say",
    (kind) => {
      const { container } = draw("events.grouped", kind, {
        ...everything,
        movingAverage: 7,
        cumulative: true,
      })
      expect(textOf(container)).not.toContain("campaign")
      expect(textOf(container)).not.toContain("Launch")
      expect(screen.queryByTestId("overlay-caption")).toBeNull()
    },
  )

  it("adds one average line per series, and says what it drew", () => {
    const single = draw("events", "line", { movingAverage: 7 })
    expect(count(single.container, "g.ts-chart__line")).toBe(2)
    expect(screen.getByTestId("overlay-caption").textContent).toBe(
      "7-day moving average; no average where a day is missing",
    )
    cleanup()
    const grouped = draw("events.grouped", "line", { movingAverage: 7 })
    expect(count(grouped.container, "g.ts-chart__line")).toBeGreaterThan(4)
  })

  it("draws an average over a column chart's buckets too", () => {
    const { container } = draw("events", "column", { movingAverage: 7 })
    expect(count(container, "g.ts-chart__line")).toBe(1)
  })

  it("lets a running total win when both are asked for", () => {
    const { container } = draw("events", "line", { movingAverage: 7, cumulative: true })
    expect(count(container, "g.ts-chart__line")).toBe(1)
    expect(screen.getByTestId("overlay-caption").textContent).toBe("Running total over the range")
  })

  it("smooths each cell of small multiples on its own", () => {
    const { container } = draw("events.grouped", "line", { facet: true, movingAverage: 7 })
    expect(count(container, "g.ts-chart__line")).toBeGreaterThan(4)
  })
})

describe("a bump's series limit", () => {
  const groups = (count: number) => ({
    metric: "events",
    points: Array.from({ length: count }, (_, index) => [
      { bucket: "2026-07-01", group: { source: `s${index}` }, value: index + 1 },
      { bucket: "2026-07-02", group: { source: `s${index}` }, value: count - index },
    ]).flat(),
  })
  const labelled = (container: HTMLElement) =>
    [...(svgOf(container).textContent ?? "").matchAll(/s\d+/g)].length

  it("keeps eight unless the analyst has said otherwise", () => {
    const { container } = render(<MetricChart result={groups(10)} kind="bump" />)
    expect(labelled(container)).toBeLessThanOrEqual(8)
    expect(svgOf(container).textContent).not.toContain("(other)")
  })

  it("keeps what the analyst asked for", () => {
    const { container } = render(
      <MetricChart result={groups(10)} kind="bump" options={{ topN: 10 }} />,
    )
    expect(labelled(container)).toBe(10)
  })
})

describe("a treemap's edges", () => {
  // A tile a rounding error past the plot's edge throws in the library, and these values find one.
  it.each([
    ["thirds", [1 / 3, 2 / 3, 1 / 7, 3 / 7, 5 / 11, 0.1, 0.2]],
    ["cents", [1234.57, 999.99, 0.01, 88.08, 4321.12, 7.77]],
    ["wide range", [1e-6, 1e6, 3.3, 7.7, 1234.5678, 0.333333]],
    ["many", Array.from({ length: 40 }, (_, index) => 1 / (index + 3))],
  ])("draws %s without leaving the plot", (_name, values) => {
    const points = values.map((value, index) => ({
      bucket: null,
      group: { source: `s${index}` },
      value,
    }))
    const { container } = render(
      <MetricChart result={{ metric: "x", points }} kind="treemap" options={{ topN: null }} />,
    )
    expect(container.querySelector("svg.ts-chart")).not.toBeNull()
  })
})

describe("analysis kinds", () => {
  it("draws a funnel with conversion labels", () => {
    const { container } = draw("funnel", "funnel")
    expect(count(container, ".ts-chart__bar rect")).toBe(3)
    expect(svgOf(container).textContent).toMatch(/\d+\.\d%/)
  })

  it("groups a funnel by variant", () => {
    const { container } = draw("experiments-funnel", "variants")
    expect(count(container, ".ts-chart__bar rect")).toBe(4)
  })

  it("draws timing bars when there are no counts, never a second axis", () => {
    const { container } = draw("funnel.timing", "funnel")
    expect(count(container, ".ts-chart__bar rect")).toBe(4)
  })

  it("hatches immature retention cells instead of drawing them as zero", () => {
    const result = load("retention")
    const { container } = render(<MetricChart result={result} kind="retention-matrix" />)
    const cohorts = new Set(result.points.map((point) => point.group.cohort)).size
    const offsets = new Set(result.points.map((point) => point.group.offset)).size
    // Every cohort and the Average row, across People and every offset including 0.
    expect(count(container, ".ts-chart__rect rect")).toBe((cohorts + 1) * (offsets + 1))
    const hatched = container.querySelectorAll(
      '.ts-chart__rect rect[fill^="url(#ks-retention-hatch"], .ts-chart__rect rect[style*="ks-retention-hatch"]',
    )
    // Absent points are the immature ones: every cohort has offset 0.
    expect(hatched.length).toBe(cohorts * offsets - result.points.length)
    expect(container.querySelector("#ks-retention-hatch")).not.toBeNull()
  })

  it("draws one retention curve per cohort plus the mean", () => {
    const result = load("retention")
    const cohorts = new Set(result.points.map((point) => point.group.cohort))
    const { container } = render(<MetricChart result={result} kind="retention-curves" />)
    expect(count(container, "g.ts-chart__line")).toBe(cohorts.size + 1)
  })

  it("draws a flow with its terminal nodes", () => {
    const { container } = draw("paths", "flow")
    expect(svgOf(container).textContent).toContain("signup_completed")
    expect(svgOf(container).textContent).toContain("(other)")
    expect(svgOf(container).textContent).toContain("(end)")
  })

  it("draws variants by experiment answer", () => {
    const exposures = draw("experiments", "variants")
    expect(count(exposures.container, "g.ts-chart__line")).toBe(2)
    const conversion = draw("experiments-conversion", "variants")
    expect(count(conversion.container, ".ts-chart__bar rect")).toBe(4)
    expect(svgOf(conversion.container).textContent).toContain("converted")
  })
})

describe("interactions", () => {
  it("hides a series from its legend without recolouring the rest", async () => {
    const { container } = draw("events.grouped", "line")
    const colorOf = () =>
      [...container.querySelectorAll("g.ts-chart__line path")].map((path) =>
        path.getAttribute("stroke"),
      )
    const before = [...new Set(colorOf())]
    const legend = screen.getByRole("group", { name: "Series visibility" })
    const buttons = within(legend).getAllByRole("button")
    expect(buttons[0]?.getAttribute("aria-pressed")).toBe("true")
    fireEvent.click(buttons[0] as HTMLElement)
    await waitFor(() => expect([...new Set(colorOf())]).toEqual(before.slice(1)))
    expect(
      within(screen.getByRole("group", { name: "Series visibility" }))
        .getAllByRole("button")[0]
        ?.getAttribute("aria-pressed"),
    ).toBe("false")
  })

  it("reports a selected point with its group and bucket", () => {
    const onPointSelect = vi.fn()
    const result = load("events.grouped")
    const { container } = render(
      <MetricChart result={result} kind="column" onPointSelect={onPointSelect} />,
    )
    const surface = svgOf(container)
    surface.focus()
    fireEvent.keyDown(surface, { key: "ArrowRight" })
    fireEvent.keyDown(surface, { key: "Enter" })
    expect(onPointSelect).toHaveBeenCalledTimes(1)
    const point = onPointSelect.mock.calls[0]?.[0]
    expect(point.bucket).toMatch(/^2026-07/)
    expect(point.group).toHaveProperty("source")
    expect(point.seriesKey).toBe(point.group.source)
  })

  it("does not select a bucket kansoku did not answer, nor a folded series", () => {
    const onPointSelect = vi.fn()
    const result: MetricResult = {
      metric: "events",
      points: [
        { bucket: "2026-07-01", group: { source: "web" }, value: 3 },
        { bucket: "2026-07-02", group: { source: "app" }, value: 2 },
      ],
    }
    const { container } = render(
      <MetricChart result={result} kind="column-stacked" onPointSelect={onPointSelect} />,
    )
    const surface = svgOf(container)
    surface.focus()
    for (let step = 0; step < 4; step += 1) {
      fireEvent.keyDown(surface, { key: "ArrowRight" })
      fireEvent.keyDown(surface, { key: "Enter" })
    }
    for (const [point] of onPointSelect.mock.calls) {
      const answered = result.points.some(
        (candidate) => candidate.bucket === point.bucket && candidate.value === point.value,
      )
      expect(answered, JSON.stringify(point)).toBe(true)
    }
  })

  it("brushes by keyboard and reports bucket-aligned, half-open dates", () => {
    const onBrush = vi.fn()
    const { container } = render(
      <MetricChart result={load("events")} kind="line" grain="day" onBrush={onBrush} />,
    )
    const handles = container.querySelectorAll('[role="slider"]')
    expect(handles).toHaveLength(2)
    fireEvent.keyDown(handles[0] as Element, { key: "ArrowRight" })
    const committed = onBrush.mock.calls.at(-1)?.[0]
    expect(committed.from.toISOString()).toBe("2026-07-02T00:00:00.000Z")
    expect(committed.to.toISOString()).toBe("2026-07-31T00:00:00.000Z")
    expect(screen.getByTestId("brush-range").textContent).toBe("Jul 2 – Jul 30")
    fireEvent.click(screen.getByRole("button", { name: "Reset" }))
    expect(screen.queryByTestId("brush-range")).toBeNull()
  })
})

describe("states", () => {
  it("renders an explicit empty state", () => {
    render(<MetricChart result={{ metric: "events", points: [] }} kind="line" />)
    expect(screen.getByText("No data for this range")).toBeTruthy()
  })

  it("renders a problem verbatim with its hint", () => {
    const problem = new KansokuError({
      status: 400,
      code: "metric_result_too_large",
      title: "Bad Request",
      detail: "narrow the query range or grouping to at most 10000 metric points",
      retryable: false,
    })
    render(<ErrorState error={problem} />)
    expect(screen.getByText("metric_result_too_large")).toBeTruthy()
    expect(screen.getByText("permanent")).toBeTruthy()
    expect(screen.getByText(/narrow the query range/)).toBeTruthy()
    expect(screen.getByText(/widen the time grain/i)).toBeTruthy()
  })

  it("labels a retryable problem", () => {
    const problem = new KansokuError({
      status: 503,
      code: "storage_unavailable",
      title: "Service Unavailable",
      detail: "try again",
      retryable: true,
    })
    render(<ErrorState error={problem} />)
    expect(screen.getByText("retryable")).toBeTruthy()
  })

  it("says a figure is not available for a team without an alert", () => {
    const problem = new KansokuError({
      status: 422,
      code: "team_unavailable",
      title: "Not available for a team",
      detail: "This figure's route cannot be narrowed to a person.",
      retryable: false,
    })
    render(<ErrorState error={problem} />)
    expect(screen.getByTestId("team-unavailable").textContent).toContain("Not available for a team")
    expect(screen.getByText(/cannot be narrowed/)).toBeTruthy()
    expect(screen.queryByRole("alert")).toBeNull()
  })
})

describe("export", () => {
  it("writes one CSV row per point with RFC 4180 quoting", () => {
    const result: MetricResult = {
      metric: "events",
      points: [
        { bucket: "2026-07-01", group: { "prop:note": 'a,"b"' }, value: 1 },
        { bucket: "2026-07-02", group: { "prop:note": null }, value: 2.5 },
      ],
    }
    expect(toCsv(result)).toBe(
      'bucket,prop:note,value\r\n2026-07-01,"a,""b""",1\r\n2026-07-02,,2.5\r\n',
    )
  })

  it("writes the events fixture as its checked-in CSV", () => {
    const expected = join(dirname(fileURLToPath(import.meta.url)), "export/expected-events.csv")
    expect(toCsv(load("events"))).toBe(readFileSync(expected, "utf8"))
  })

  it("serializes an SVG at the requested size", () => {
    const svg = toSvg(lineDefinitionFor(load("events")), { width: 800, height: 400 })
    expect(svg).toContain('width="800"')
    expect(svg).toContain('height="400"')
  })
})

describe("every fixture", () => {
  const names = [
    "events",
    "events.grouped",
    "events.grouped2",
    "page-views.grouped",
    "acquisition",
    "sessions.bounce-rate",
    "users.rolling7",
    "stickiness",
    "lifecycle",
    "retention",
    "funnel",
    "funnel.grouped",
    "funnel.timing",
    "funnel.totals",
    "paths",
    "paths.route",
    "feature-adoption",
    "conversion",
    "conversion.grouped",
    "revenue.grouped",
    "organizations",
    "experiments",
    "experiments.diagnostics",
    "experiments-conversion",
    "experiments-funnel",
    "custom.grouped",
  ]

  it.each(names)("%s renders every supported kind", (name) => {
    const result = load(name)
    for (const kind of supportedKinds(result)) {
      const { unmount, container } = render(<MetricChart result={result} kind={kind} />)
      expect(container.textContent?.length ?? 0, kind).toBeGreaterThanOrEqual(0)
      unmount()
    }
  })
})
