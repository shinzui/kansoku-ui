import { z } from "zod"

export const contractProperty = z.object({
  name: z.string(),
  type: z.string(),
  required: z.boolean(),
  description: z.string().nullish(),
  minLength: z.number().int().nullish(),
  minimum: z.number().nullish(),
  multipleOf: z.number().nullish(),
  pattern: z.string().nullish(),
})
export type ContractProperty = z.infer<typeof contractProperty>

export const versionedEventSchema = z.object({
  version: z.number().int(),
  note: z.string(),
  properties: z.array(contractProperty),
})
export type VersionedEventSchema = z.infer<typeof versionedEventSchema>

export const eventVersions = z.object({ versions: z.array(versionedEventSchema).min(1) })
export type EventVersions = z.infer<typeof eventVersions>

export const schemaCatalog = z.object({
  catalogVersion: z.number().int(),
  service: z.string(),
  identifierKinds: z.array(z.string()),
  events: z.record(z.string(), eventVersions),
})
export type SchemaCatalog = z.infer<typeof schemaCatalog>
