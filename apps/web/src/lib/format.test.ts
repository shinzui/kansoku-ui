import { parseDate } from "@internationalized/date"
import { describe, expect, it } from "vitest"

import {
  formatBucket,
  formatDateRange,
  formatDuration,
  formatNumber,
  formatPercent,
  formatRelativeTime,
} from "./format"

describe("formatNumber", () => {
  it("groups below ten thousand and compacts from there", () => {
    expect(formatNumber(1234)).toBe("1,234")
    expect(formatNumber(0.3456)).toBe("0.35")
    expect(formatNumber(12_345)).toBe("12.3K")
    expect(formatNumber(1_500_000)).toBe("1.5M")
    expect(formatNumber(12_345, { compact: false })).toBe("12,345")
    expect(formatNumber(Number.NaN)).toBe("—")
  })
})

describe("formatPercent", () => {
  it("treats its input as a ratio", () => {
    expect(formatPercent(0.1234)).toBe("12.3%")
    expect(formatPercent(1, 0)).toBe("100%")
  })
})

describe("formatDuration", () => {
  it("uses the documented shapes", () => {
    expect(formatDuration(42)).toBe("42s")
    expect(formatDuration(190)).toBe("3m 10s")
    expect(formatDuration(7500)).toBe("2h 05m")
  })
})

describe("formatBucket", () => {
  it("formats each grain in UTC", () => {
    expect(formatBucket("2026-07-01 14:00:00", "hour")).toBe("14:00")
    expect(formatBucket("2026-07-01", "day")).toBe("Jul 1")
    expect(formatBucket("2026-07-01", "week")).toBe("Wk of Jul 1")
    expect(formatBucket("2026-07-01", "month")).toBe("Jul 2026")
    expect(formatBucket(null, undefined)).toBe("All time")
  })
})

describe("formatDateRange", () => {
  it("renders the half-open range inclusively", () => {
    expect(formatDateRange("2026-07-01", "2026-08-01")).toBe("Jul 1 – Jul 31, 2026")
    expect(formatDateRange(parseDate("2026-07-01"), parseDate("2026-07-02"))).toBe("Jul 1, 2026")
    expect(formatDateRange("2025-12-01", "2026-02-01")).toBe("Dec 1, 2025 – Jan 31, 2026")
  })
})

describe("formatRelativeTime", () => {
  const now = new Date("2026-07-01T12:00:00Z")
  const ago = (seconds: number) => new Date(now.getTime() - seconds * 1000)

  it("uses the documented shapes", () => {
    expect(formatRelativeTime(ago(2), now)).toBe("just now")
    expect(formatRelativeTime(ago(30), now)).toBe("30 s ago")
    expect(formatRelativeTime(ago(180), now)).toBe("3 min ago")
    expect(formatRelativeTime(ago(7200), now)).toBe("2 h ago")
    expect(formatRelativeTime(ago(259_200), now)).toBe("3 d ago")
  })
})
