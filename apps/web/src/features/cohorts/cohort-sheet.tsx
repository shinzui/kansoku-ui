import { SheetDescription, SheetHeader, SheetTitle } from "@kansoku-ui/ui/components/sheet"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { useMemo } from "react"

import { useConnection } from "@/lib/connection"
import { formatNumber } from "@/lib/format"
import { links } from "@/lib/links"
import { cohortQuery, cohortSizeQuery } from "@/lib/queries"
import { registerSheet, type SheetProps } from "@/shell/right-sheet"

import { CohortDefinitionSummary } from "./cohort-detail"
import { defaultCohortRange } from "./range"

function CohortSheet({ entityRef }: SheetProps) {
  const { active } = useConnection()
  const range = useMemo(() => defaultCohortRange(), [])
  const { data: cohort } = useQuery(cohortQuery(active.id, entityRef))
  const size = useQuery(cohortSizeQuery(active.id, entityRef, range))
  return (
    <>
      <SheetHeader>
        <SheetTitle>{cohort?.definition.name ?? "Cohort"}</SheetTitle>
        <SheetDescription>
          {size.data
            ? `${formatNumber(size.data.size, { compact: false })} members in the last 30 days`
            : "Loading…"}
        </SheetDescription>
      </SheetHeader>
      <div className="flex flex-col gap-3 px-4">
        {cohort ? <CohortDefinitionSummary definition={cohort.definition} /> : null}
        <Link {...links.cohort(entityRef)} className="text-sm underline underline-offset-2">
          Open
        </Link>
      </div>
    </>
  )
}

registerSheet("cohort", CohortSheet)
