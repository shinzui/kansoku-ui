import { z } from "zod"

/**
 * Saved analyses (kansoku's IR-19, mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-19),
 * as kansoku delivered them (`docs/api/openapi.json`, `/analyses`): revisions are integers, create
 * and delete answer 200, and the problem codes are below. Every assumption about the shape lives
 * here, in the client's `analyses` methods and in the fake.
 */
export const ANALYSIS_LIMITS = {
  /** Characters of a trimmed name. */
  name: 120,
  /** Characters of a description. */
  description: 500,
  /** Bytes of the document serialized as JSON. */
  document: 32_768,
  /** Analyses one account holds. */
  count: 1000,
} as const

/** Any JSON value; a document is stored and returned as an equal JSON value. */
export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue }
export type JsonObject = { [key: string]: JsonValue }

export const jsonValue: z.ZodType<JsonValue> = z.lazy(() =>
  z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.null(),
    z.array(jsonValue),
    z.record(z.string(), jsonValue),
  ]),
)
export const jsonObject: z.ZodType<JsonObject> = z.record(z.string(), jsonValue)

/** The closed set of kinds; trends open as the Explorer's metric tabs. */
export const analysisKind = z.enum(["trends", "funnel", "retention"])
export type AnalysisKind = z.infer<typeof analysisKind>

/** What a create or a replace sends; kansoku stores `document` without interpreting it. */
export const analysisInput = z.object({
  name: z.string(),
  description: z.string().nullish(),
  kind: analysisKind,
  documentVersion: z.number().int().positive(),
  document: jsonObject,
})
export type AnalysisInput = z.infer<typeof analysisInput>

/**
 * kansoku sends a revision as a positive integer; the UI keeps it as opaque text (it is stored in
 * tab links and compared for equality only), and the client turns it back into a number to send.
 */
const revision = z.union([z.string(), z.number().int()]).transform(String)

export const savedAnalysis = analysisInput.extend({
  id: z.string(),
  /** Opaque; changes on every successful replace. Replace and delete send the one last read. */
  revision,
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type SavedAnalysis = z.infer<typeof savedAnalysis>

/** The problem codes the resource answers with, beside the generic ones. */
export const ANALYSIS_PROBLEMS = {
  notFound: "analysis_not_found",
  conflict: "analysis_revision_conflict",
  limit: "analysis_limit_reached",
  invalid: "invalid_analysis",
} as const
