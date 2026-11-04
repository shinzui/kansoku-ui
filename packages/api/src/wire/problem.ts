import { z } from "zod"

/** RFC 9457 problem document, kansoku's shape for every failure except Relay pagination faults. */
export const problemDetails = z.object({
  type: z.string(),
  title: z.string(),
  status: z.number().int(),
  detail: z.string(),
  code: z.string(),
  retryable: z.boolean(),
})
export type ProblemDetails = z.infer<typeof problemDetails>

/** The 400 body of a Relay pagination fault on a list route. */
export const relayPageError = z.object({
  code: z.string(),
  message: z.string(),
  retryable: z.boolean(),
  parameter: z.string().nullish(),
})
export type RelayPageError = z.infer<typeof relayPageError>
