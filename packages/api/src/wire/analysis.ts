import { z } from "zod"

/**
 * Saved analyses (kansoku's IR-19, mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-19).
 * Until kansoku delivers the resource, these schemas follow the request's proposal; every
 * assumption about its shape lives here, in the client's `analyses` methods and in the fake.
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

export const savedAnalysis = analysisInput.extend({
  id: z.string(),
  /** Opaque; changes on every successful replace. Replace and delete send the one last read. */
  revision: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type SavedAnalysis = z.infer<typeof savedAnalysis>

/** The problem codes the resource answers with, beside the generic ones. */
export const ANALYSIS_PROBLEMS = {
  notFound: "analysis_not_found",
  conflict: "revision_conflict",
  limit: "analysis_limit",
  invalid: "invalid_analysis",
} as const
