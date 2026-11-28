import { parseDate } from "@internationalized/date"
import { expect, it } from "vitest"

import { isMcpPartial, resolveMcpSelection } from "./search"

it("starts with complete UTC days and keeps the dates of a partial bookmark", () => {
  const today = parseDate("2026-11-28")
  const next = today.add({ days: 1 })
  expect(resolveMcpSelection({}, today)).toEqual({ from: "2026-10-29", to: "2026-11-28" })
  const selection = {
    from: "2026-11-28",
    to: "2026-11-29",
    server: "docs",
    period: "today",
  } as const
  expect(isMcpPartial(selection, today)).toBe(true)
  expect(isMcpPartial(selection, next)).toBe(false)
  expect(resolveMcpSelection(selection, next)).toEqual({
    from: selection.from,
    to: selection.to,
    server: selection.server,
  })
  expect(resolveMcpSelection({ ...selection, period: undefined }, today)).toBeUndefined()
})
