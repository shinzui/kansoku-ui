import type { CalendarDate } from "@internationalized/date"
import type { MetricQuery, SavedAnalysis } from "@kansoku-ui/api"
import { PreviewChart } from "@kansoku-ui/charts"
import { Skeleton } from "@kansoku-ui/ui/components/skeleton"
import { useQuery } from "@tanstack/react-query"
import { type RefObject, useEffect, useMemo, useRef, useState } from "react"

import { useConnection } from "@/lib/connection"
import { metricQuery } from "@/lib/queries"

import { previewOf } from "./preview"

/** True once the element comes within `margin` of the viewport; it never goes back to false. */
function useNearViewport(ref: RefObject<HTMLElement | null>, margin: string): boolean {
  const [near, setNear] = useState(false)
  useEffect(() => {
    const element = ref.current
    if (near || !element) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setNear(true)
      },
      { rootMargin: margin },
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref, margin, near])
  return near
}

/**
 * A card's live preview: the analysis's own query (and, for an additive trend, its whole-range
 * total) through the Explorer's cache, fetched only once the card is near the screen.
 */
export function AnalysisPreview({
  analysis,
  today,
}: {
  analysis: SavedAnalysis
  today: CalendarDate
}) {
  const { active } = useConnection()
  const ref = useRef<HTMLDivElement>(null)
  // About one card's height of margin, so a card is ready by the time it scrolls in.
  const near = useNearViewport(ref, "240px")
  const plan = useMemo(() => previewOf(analysis, today), [analysis, today])
  const fallback = useMemo(
    () =>
      ({ route: "events", from: today, to: today.add({ days: 1 }), filters: [] }) as MetricQuery,
    [today],
  )
  const main = useQuery({
    ...metricQuery(active.id, plan.ok ? plan.query : fallback),
    enabled: plan.ok && near,
  })
  const total = useQuery({
    ...metricQuery(active.id, plan.ok && plan.total ? plan.total : fallback),
    enabled: plan.ok && plan.total !== undefined && near,
  })

  let body: React.ReactNode
  if (!plan.ok) {
    body = (
      <p className="text-xs text-muted-foreground" data-testid="preview-unreadable">
        Cannot preview: {plan.reason}
      </p>
    )
  } else if (main.error || total.error) {
    body = (
      <p className="text-xs text-muted-foreground" data-testid="preview-failed">
        Preview unavailable
      </p>
    )
  } else if (!main.data || (plan.total && !total.data)) {
    body = (
      <div className="flex flex-col gap-2" data-testid="preview-loading">
        <Skeleton className="h-5 w-24" />
        <Skeleton className="h-12 w-full" />
      </div>
    )
  } else {
    const summary = plan.summarize(main.data, total.data)
    body = (
      <div className="flex min-w-0 flex-col gap-1">
        <p className="flex min-w-0 items-baseline gap-2">
          <span className="text-lg font-semibold tabular-nums" data-testid="preview-headline">
            {summary.headline}
          </span>
          <span className="truncate text-xs text-muted-foreground" data-testid="preview-caption">
            {summary.caption}
          </span>
        </p>
        <PreviewChart
          result={main.data}
          preview={plan.form}
          ariaLabel={`${analysis.name}: ${summary.headline} ${summary.caption}`}
        />
      </div>
    )
  }
  return (
    <div ref={ref} className="h-full min-w-0">
      {body}
    </div>
  )
}
