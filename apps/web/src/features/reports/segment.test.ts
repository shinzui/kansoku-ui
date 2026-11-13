import { describe, expect, it } from "vitest"

import type { ReportDimension, ReportFilter } from "./search"
import {
  reportSearchOf,
  segmentBreakdowns,
  segmentOf,
  segmentSearchSchema,
  TAB_PATHS,
  withFilter,
} from "./segment"

const ids = (dimension: ReportDimension, value: string | null) => {
  const filter: ReportFilter = { dimension, value }
  return segmentBreakdowns(dimension, [filter]).map(
    (breakdown) => `${breakdown.id}:${breakdown.views.map((view) => view.id).join(",")}`,
  )
}

describe("the Health tab as a segment's return", () => {
  it("parses tab=health and maps it to its path", () => {
    const search = segmentSearchSchema.parse({
      dimension: "route",
      value: "/pricing",
      tab: "health",
    })
    expect(segmentOf(search)?.tab).toBe("health")
    expect(TAB_PATHS.health).toBe("/reports/health")
  })
})

describe("the segment search", () => {
  it("reads the dimension, the value and the tab to return to", () => {
    const search = segmentSearchSchema.parse({
      dimension: "channel",
      value: "organic_search",
      tab: "marketing",
      from: "2026-10-01",
    })
    expect(segmentOf(search)).toEqual({
      filter: { dimension: "channel", value: "organic_search" },
      tab: "marketing",
    })
    expect(reportSearchOf(search)).toEqual({
      from: "2026-10-01",
      to: undefined,
      filter: undefined,
      measure: undefined,
    })
  })

  it("keeps a null value, defaults the tab, and names no segment without a dimension", () => {
    expect(
      segmentOf(segmentSearchSchema.parse({ dimension: "referrer_host", value: null })),
    ).toEqual({ filter: { dimension: "referrer_host", value: null }, tab: "web" })
    expect(segmentOf(segmentSearchSchema.parse({ value: "x" }))).toBeNull()
    expect(segmentOf(segmentSearchSchema.parse({ dimension: "nonsense", value: "x" }))).toBeNull()
  })
})

describe("withFilter", () => {
  it("adds a filter, replacing one on the same dimension", () => {
    const filters: ReportFilter[] = [
      { dimension: "channel", value: "direct" },
      { dimension: "device_class", value: "mobile" },
    ]
    expect(withFilter(filters, { dimension: "channel", value: "organic_search" })).toEqual([
      { dimension: "device_class", value: "mobile" },
      { dimension: "channel", value: "organic_search" },
    ])
    expect(withFilter([], { dimension: "route", value: "/pricing" })).toEqual([
      { dimension: "route", value: "/pricing" },
    ])
  })

  it("never exceeds the filter limit", () => {
    const dimensions: ReportDimension[] = [
      "channel",
      "referrer_host",
      "utm_source",
      "utm_medium",
      "utm_campaign",
      "entry_page",
      "route",
      "country_code",
    ]
    const full = dimensions.map((dimension) => ({ dimension, value: "x" }))
    const next = withFilter(full, { dimension: "device_class", value: "mobile" })
    expect(next).toHaveLength(8)
    expect(next.at(-1)).toEqual({ dimension: "device_class", value: "mobile" })
  })
})

describe("segmentBreakdowns", () => {
  it("keeps every breakdown for a source but its own grouping", () => {
    expect(ids("channel", "organic_search")).toEqual([
      "sites:site",
      "pages:top,entry,exit",
      "locations:country",
      "devices:device,browser,os",
      "sources:referrer,utm-source,utm-medium,utm-campaign,landing",
    ])
  })

  it("drops the landing-page views on an entry-page segment", () => {
    expect(ids("entry_page", "/pricing")).toEqual([
      "sites:site",
      "pages:top,exit",
      "locations:country",
      "devices:device,browser,os",
      "channels:channel",
      "sources:referrer,utm-source,utm-medium,utm-campaign",
    ])
  })

  it("keeps every breakdown but the device's own view for a visit dimension", () => {
    expect(ids("device_class", "mobile")).toEqual([
      "sites:site",
      "pages:top,entry,exit",
      "locations:country",
      "devices:browser,os",
      "channels:channel",
      "sources:referrer,utm-source,utm-medium,utm-campaign,landing",
    ])
  })

  it("keeps only page-view breakdowns for a page", () => {
    expect(ids("route", "/pricing")).toEqual([
      "sites:site",
      "locations:country",
      "devices:device,browser,os",
    ])
  })

  it("keeps every breakdown but the Sites panel for a site", () => {
    expect(ids("host", "docs.example.com")).toEqual([
      "pages:top,entry,exit",
      "locations:country",
      "devices:device,browser,os",
      "channels:channel",
      "sources:referrer,utm-source,utm-medium,utm-campaign,landing",
    ])
  })
})
