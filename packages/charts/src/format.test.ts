import { describe, expect, it } from "vitest"

import { formatValue } from "./format"

describe("formatValue", () => {
  it("reads milliseconds below a second as ms, and from a second as seconds to two places", () => {
    expect(formatValue(0, "milliseconds")).toBe("0ms")
    expect(formatValue(849.6, "milliseconds")).toBe("850ms")
    expect(formatValue(999.4, "milliseconds")).toBe("999ms")
    expect(formatValue(1000, "milliseconds")).toBe("1.00s")
    expect(formatValue(2800, "milliseconds")).toBe("2.80s")
    expect(formatValue(12_345, "milliseconds")).toBe("12.35s")
    expect(formatValue(null, "milliseconds")).toBe("—")
  })

  it("reads a unitless score to two places", () => {
    expect(formatValue(0, "decimal")).toBe("0.00")
    expect(formatValue(0.081, "decimal")).toBe("0.08")
    expect(formatValue(0.25, "decimal")).toBe("0.25")
    expect(formatValue(1.5, "decimal")).toBe("1.50")
    expect(formatValue(null, "decimal")).toBe("—")
  })
})
