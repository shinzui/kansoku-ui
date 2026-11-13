import { analysisKind } from "@kansoku-ui/api"
import { z } from "zod"

/** `/insights`' search parameters: the text filter and the kind toggle. */
export const insightsSearchSchema = z.object({
  q: z.string().max(200).optional().catch(undefined),
  kind: analysisKind.optional().catch(undefined),
})
export type InsightsSearch = z.infer<typeof insightsSearchSchema>
