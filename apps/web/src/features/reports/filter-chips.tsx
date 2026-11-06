import { Button } from "@kansoku-ui/ui/components/button"
import { XIcon } from "lucide-react"

import { useReportNavigate } from "./period-control"
import { useReport } from "./report-context"
import { filterLabel } from "./search"

/** One removable chip per report filter; every figure that can honour them applies them all. */
export function FilterChips() {
  const { filters } = useReport()
  const navigate = useReportNavigate()
  if (filters.length === 0) return null
  return (
    <ul aria-label="Report filters" className="flex flex-wrap items-center gap-2">
      {filters.map((filter, index) => {
        const label = filterLabel(filter)
        return (
          <li
            key={`${filter.dimension}:${filter.value ?? ""}`}
            data-testid="report-filter-chip"
            className="flex h-7 items-center gap-1 rounded-md border border-border bg-muted/40 pr-0.5 pl-2 text-xs"
          >
            <span>{label}</span>
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label={`Remove ${label} filter`}
              onPress={() =>
                navigate((search) => {
                  const rest = filters.filter((_, at) => at !== index)
                  return { ...search, filter: rest.length > 0 ? rest : undefined }
                })
              }
            >
              <XIcon />
            </Button>
          </li>
        )
      })}
    </ul>
  )
}
