import { type CalendarDate, parseDate } from "@internationalized/date"
import { mcpBreakdownBy, mcpLabel, type McpSelection, type PageArgs } from "@kansoku-ui/api"
import { z } from "zod"

export const mcpSearch = z.object({
  from: z.string().optional().catch(undefined),
  to: z.string().optional().catch(undefined),
  period: z.literal("today").optional().catch(undefined),
  server: z.string().optional().catch(undefined),
  by: mcpBreakdownBy.optional().catch(undefined),
  tool: mcpLabel.optional().catch(undefined),
  toolServer: mcpLabel.optional().catch(undefined),
  sessionsAfter: z.string().optional().catch(undefined),
  sessionsBefore: z.string().optional().catch(undefined),
  timelineAfter: z.string().optional().catch(undefined),
  timelineBefore: z.string().optional().catch(undefined),
})
export type McpSearch = z.infer<typeof mcpSearch>

const isoDate = z.iso.date()
const DAY_MS = 86_400_000

export function resolveMcpSelection(
  search: McpSearch,
  today: CalendarDate,
): McpSelection | undefined {
  const todayText = today.toString()
  const from =
    search.from ?? (search.period === "today" ? todayText : today.subtract({ days: 30 }).toString())
  const to =
    search.to ?? (search.period === "today" ? today.add({ days: 1 }).toString() : todayText)
  if (!isoDate.safeParse(from).success || !isoDate.safeParse(to).success) return
  const days = (Date.parse(to) - Date.parse(from)) / DAY_MS
  const partial =
    search.period === "today" && from === todayText && to === today.add({ days: 1 }).toString()
  if (days < 1 || days > 366 || (parseDate(to).compare(today) > 0 && !partial)) return
  if (search.server && !mcpLabel.safeParse(search.server).success) return
  return { from, to, server: search.server || undefined }
}

export function mcpPageArgs(after?: string, before?: string): PageArgs {
  if (before) return { last: 20, before }
  return { first: 20, ...(after ? { after } : {}) }
}

export function isMcpPartial(search: McpSearch, today: CalendarDate): boolean {
  return resolveMcpSelection(search, today)?.to === today.add({ days: 1 }).toString()
}
