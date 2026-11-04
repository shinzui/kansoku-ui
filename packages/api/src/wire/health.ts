import { z } from "zod"

/** `/health/live` and `/health/ready`: exactly these fields, HTTP 503 when `status` is `failed`. */
export const health = z.object({
  status: z.string(),
  check: z.string(),
  failingSince: z.string().nullable(),
})
export type Health = z.infer<typeof health>
