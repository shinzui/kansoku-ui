import { describe, expect, it } from "vitest"

import { defaultMeasure } from "./main-chart"

describe("the main chart's default measure", () => {
  it("is visitors, which every report filter can narrow since kansoku's IR-9", () => {
    expect(defaultMeasure([])).toBe("visitors")
    expect(defaultMeasure([{ dimension: "device_class", value: "mobile" }])).toBe("visitors")
    expect(defaultMeasure([{ dimension: "channel", value: "email" }])).toBe("visitors")
    expect(defaultMeasure([{ dimension: "route", value: "/pricing" }])).toBe("visitors")
  })
})
