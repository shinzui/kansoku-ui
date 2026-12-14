import { Button } from "@kansoku-ui/ui/components/button"
import { XIcon } from "lucide-react"

import { useReportNavigate } from "./period-control"
import { useReport } from "./report-context"
import { filterLabel } from "./search"
import { TeamChip } from "./team-filter"

/**
 * One removable chip per report filter; every figure that can honour them applies them all. Under
 * a site filter, a line says how sessions and pages are attributed to a site (IR-2).
 */
export function FilterChips() {
  const { filters, team } = useReport()
  const navigate = useReportNavigate()
  if (filters.length === 0 && team === undefined) return null
  const site = filters.some((filter) => filter.dimension === "host")
  return (
    <div className="flex flex-col gap-1">
      <ul aria-label="Report filters" className="flex flex-wrap items-center gap-2">
        <TeamChip />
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
      {site ? (
        <p className="text-xs text-muted-foreground" data-testid="site-filter-note">
          Sessions, bounce rate and session length count a visit under the site of its first page;
          page views and visitors count each page on its own site.
        </p>
      ) : null}
    </div>
  )
}
