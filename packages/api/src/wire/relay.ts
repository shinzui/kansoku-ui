import { z } from "zod"

export const pageInfo = z.object({
  hasNextPage: z.boolean(),
  hasPreviousPage: z.boolean(),
  startCursor: z.string().nullish(),
  endCursor: z.string().nullish(),
})
export type PageInfo = z.infer<typeof pageInfo>

export function connectionOf<Node extends z.ZodType>(node: Node) {
  return z.object({
    edges: z.array(z.object({ node, cursor: z.string() })),
    pageInfo,
  })
}

export interface RelayConnection<Node> {
  edges: { node: Node; cursor: string }[]
  pageInfo: PageInfo
}
