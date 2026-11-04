import { describe, expect, it } from "vitest"

import { parseLayoutCookies } from "./layout-cookies"

describe("parseLayoutCookies", () => {
  it("defaults when absent or malformed", () => {
    const defaults = { rightSidebarOpen: true, rightSidebarWidth: 360, sheetWidth: 480 }
    expect(parseLayoutCookies(undefined, undefined)).toEqual(defaults)
    expect(parseLayoutCookies("{nope", "abc")).toEqual(defaults)
    expect(parseLayoutCookies('{"open":"yes","width":"wide"}', undefined)).toEqual(defaults)
  })

  it("reads and clamps stored values", () => {
    expect(parseLayoutCookies('{"open":false,"width":360}', "500")).toEqual({
      rightSidebarOpen: false,
      rightSidebarWidth: 360,
      sheetWidth: 500,
    })
    expect(parseLayoutCookies('{"open":true,"width":9000}', "1").rightSidebarWidth).toBe(640)
    expect(parseLayoutCookies('{"open":true,"width":10}', "1").rightSidebarWidth).toBe(280)
    expect(parseLayoutCookies(undefined, "1").sheetWidth).toBe(360)
  })
})
