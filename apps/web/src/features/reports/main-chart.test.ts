import { describe, expect, it } from "vitest"

import { defaultMeasure } from "./main-chart"

describe("the main chart's default measure", () => {
  it("is visitors, or the first measure the filters allow", () => {
    expect(defaultMeasure([])).toBe("visitors")
    expect(defaultMeasure([{ dimension: "device_class", value: "mobile" }])).toBe("visitors")
    expect(defaultMeasure([{ dimension: "channel", value: "email" }])).toBe("sessions")
    expect(defaultMeasure([{ dimension: "route", value: "/pricing" }])).toBe("visitors")
  })
})
