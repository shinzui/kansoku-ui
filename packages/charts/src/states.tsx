import { KansokuError } from "@kansoku-ui/api"
import { Badge } from "@kansoku-ui/ui/components/badge"
import { InboxIcon, TriangleAlertIcon } from "lucide-react"

/** A valid query with no matching data is an answer, and says so. */
export function EmptyState({ range }: { range?: string }) {
  return (
    <div
      data-testid="chart-empty"
      className="flex min-h-40 flex-col items-center justify-center gap-1 text-sm text-muted-foreground"
    >
      <InboxIcon className="size-5" />
      <p>No data for this range</p>
      {range ? <p className="text-xs">{range}</p> : null}
    </div>
  )
}

const HINTS: Readonly<Record<string, string>> = {
  metric_result_too_large:
    "Widen the time grain or drop a grouping dimension; the answer would exceed 10,000 points.",
  query_range_too_large: "The range must be at most 366 days.",
  unclosed_observation_window: "End the range at today or earlier for this metric.",
  query_resource_limit: "Narrow the range or the grouping; this query ran out of its budget.",
}

/** Renders kansoku's problem verbatim: its code, title, detail, and whether retrying can help. */
export function ErrorState({ error }: { error: unknown }) {
  const problem = error instanceof KansokuError ? error : null
  // Kansoku UI's refusal to narrow a figure to a Meibo team (ADR-17): not a failure, so it reads
  // like a filter that does not apply, with the reason beside it.
  if (problem?.code === "team_unavailable") {
    return (
      <div data-testid="team-unavailable" className="flex flex-col gap-0.5 text-sm">
        <span className="text-muted-foreground">{problem.title}</span>
        {problem.detail ? (
          <span className="text-xs text-muted-foreground">{problem.detail}</span>
        ) : null}
      </div>
    )
  }
  const hint = problem ? HINTS[problem.code] : undefined
  return (
    <div
      role="alert"
      data-testid="chart-error"
      className="flex flex-col gap-2 rounded-md border border-destructive/40 p-3 text-sm"
    >
      <div className="flex items-center gap-2 font-medium">
        <TriangleAlertIcon className="size-4 text-destructive" />
        {problem ? problem.title : "Something went wrong"}
        {problem ? <Badge variant="outline">{problem.code}</Badge> : null}
        {problem ? (
          <Badge variant="secondary">{problem.retryable ? "retryable" : "permanent"}</Badge>
        ) : null}
      </div>
      <p>{problem ? problem.detail : String(error)}</p>
      {hint ? <p className="text-muted-foreground">{hint}</p> : null}
    </div>
  )
}
