import { schemaCatalog } from "@kansoku-ui/api"
import { fixture } from "@kansoku-ui/testing"
import { describe, expect, it } from "vitest"

import { matchesCatalogSearch } from "./catalog-table"
import { allPropertyDimensions, catalogRows, propertyDimensionStatus } from "./dimensions"

const catalog = schemaCatalog.parse(fixture("schema-catalog"))

const property = (name: string, type: string) => ({ name, type, required: false })
const versions = (...lists: { name: string; type: string; required: boolean }[][]) => ({
  versions: lists.map((properties, index) => ({ version: index + 1, note: "", properties })),
})

describe("propertyDimensionStatus", () => {
  it("marks a scalar declared in every version usable, including when one version lacks it", () => {
    expect(propertyDimensionStatus(versions([], [property("plan", "string")]))).toEqual({
      plan: "usable",
    })
  })

  it("marks a type disagreement incompatible and a non-scalar as such", () => {
    expect(
      propertyDimensionStatus(versions([property("x", "string")], [property("x", "number")])),
    ).toEqual({ x: "incompatible" })
    expect(propertyDimensionStatus(versions([property("x", "array")]))).toEqual({ x: "non-scalar" })
  })

  it("reads kansoku's catalog", () => {
    expect(allPropertyDimensions(catalog).page_view).toEqual(["url"])
    expect(allPropertyDimensions(catalog).payment_completed?.toSorted()).toEqual(["amount", "plan"])
  })
})

describe("catalogRows", () => {
  it("lists every event with its latest version", () => {
    const rows = catalogRows(catalog)
    expect(rows).toHaveLength(12)
    expect(rows.find((row) => row.name === "identify")).toMatchObject({
      latestVersion: 2,
      versions: 2,
      properties: 6,
    })
  })

  it("searches by event and by property name", () => {
    const rows = catalogRows(catalog)
    const names = (search: string) =>
      rows.filter((row) => matchesCatalogSearch(row, search)).map((row) => row.name)
    expect(names("page")).toEqual(["page_leave", "page_view"])
    expect(names("durationMs")).toEqual(["page_leave"])
    expect(names("")).toHaveLength(12)
  })
})
