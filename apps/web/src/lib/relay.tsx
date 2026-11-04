import { DEFAULT_RELAY_PAGE, MAX_RELAY_PAGE, type PageInfo } from "@kansoku-ui/api"
import { Button } from "@kansoku-ui/ui/components/button"
import { z } from "zod"

import type { PageInput } from "@/server/kansoku"

/** A Relay page in the URL: the cursor is shareable, and a reload stays on the page. */
export const relaySearchSchema = z.object({
  first: z.number().int().min(1).max(MAX_RELAY_PAGE).optional(),
  after: z.string().optional(),
  last: z.number().int().min(1).max(MAX_RELAY_PAGE).optional(),
  before: z.string().optional(),
})
export type RelaySearch = z.infer<typeof relaySearchSchema>

export function pageFromSearch(search: RelaySearch): PageInput {
  const { first, after, last, before } = search
  if (last !== undefined || before !== undefined) {
    return { last: last ?? DEFAULT_RELAY_PAGE, ...(before ? { before } : {}) }
  }
  return { first: first ?? DEFAULT_RELAY_PAGE, ...(after ? { after } : {}) }
}

export function PageControls({
  pageInfo,
  size,
  onPage,
}: {
  pageInfo: PageInfo
  size: number
  onPage: (search: RelaySearch) => void
}) {
  const { hasNextPage, hasPreviousPage, startCursor, endCursor } = pageInfo
  return (
    <div className="flex items-center gap-2" data-testid="page-controls">
      <Button
        size="xs"
        variant="outline"
        isDisabled={!hasPreviousPage || !startCursor}
        onPress={() => onPage({ last: size, before: startCursor ?? "" })}
      >
        Previous
      </Button>
      <Button
        size="xs"
        variant="outline"
        isDisabled={!hasNextPage || !endCursor}
        onPress={() => onPage({ first: size, after: endCursor ?? "" })}
      >
        Next
      </Button>
    </div>
  )
}
