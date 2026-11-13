import { isAnalysesUnavailable, KansokuError, todayUtc } from "@kansoku-ui/api"
import { ErrorState } from "@kansoku-ui/charts"
import { Skeleton } from "@kansoku-ui/ui/components/skeleton"
import { useQuery } from "@tanstack/react-query"
import { Link, useNavigate } from "@tanstack/react-router"
import { type ReactNode, useEffect, useMemo, useRef } from "react"

import { useConnection } from "@/lib/connection"
import { links } from "@/lib/links"
import { analysesQuery, analysisQuery } from "@/lib/queries"
import { findLinkedTab, useTabs } from "@/shell/tabs/store"

import { decodeAnalysis } from "./document"
import { openSavedAnalysis } from "./open"

function Notice({
  testId,
  title,
  children,
}: {
  testId: string
  title: string
  children?: ReactNode
}) {
  return (
    <div className="flex flex-col items-start gap-2 p-4" data-testid={testId}>
      <h1 className="text-lg font-semibold">{title}</h1>
      {children ? <p className="max-w-prose text-sm text-muted-foreground">{children}</p> : null}
      <Link {...links.insights()} className="text-sm underline underline-offset-2">
        Back to Insights
      </Link>
    </div>
  )
}

/**
 * `/insights/$id`: reads the saved analysis, opens it as a linked Explorer tab and replaces the
 * location with that tab, or explains why it cannot.
 */
export function OpenInsight({ id }: { id: string }) {
  const { active } = useConnection()
  const navigate = useNavigate()
  const { hydrated } = useTabs()
  const { data: saved, error, isPending } = useQuery(analysisQuery(active.id, id))
  const missing = error instanceof KansokuError && error.status === 404
  // A 404 for one analysis is ambiguous; the collection tells a deleted analysis from a kansoku
  // that has no saved analyses at all.
  const probe = useQuery({ ...analysesQuery(active.id, { first: 1 }), enabled: missing })
  const opened = useRef(false)
  // A tab already linked to it opens as it is; otherwise the document must be readable.
  const failure = useMemo(() => {
    if (!saved || !hydrated || findLinkedTab(active.id, saved.id)) return null
    const decoded = decodeAnalysis(saved, todayUtc())
    return decoded.ok ? null : decoded.reason
  }, [saved, hydrated, active.id])

  useEffect(() => {
    if (!saved || !hydrated || failure !== null || opened.current) return
    opened.current = true
    const result = openSavedAnalysis(saved, active.id, todayUtc())
    if (result.ok) void navigate({ ...links.explore(result.tabId), replace: true })
  }, [saved, hydrated, failure, active.id, navigate])

  if (failure !== null) {
    return (
      <Notice testId="insight-unreadable" title="This analysis was saved by a newer kansoku-ui">
        It cannot be opened here: {failure}.
      </Notice>
    )
  }
  if (missing && probe.isPending) return <Opening />
  if ((error && isAnalysesUnavailable(error)) || isAnalysesUnavailable(probe.error)) {
    return (
      <Notice testId="insight-unavailable" title="Saved analyses are not available on this kansoku">
        This connection&apos;s kansoku has no saved-analysis resource. New analyses still open in
        the Explorer.
      </Notice>
    )
  }
  if (error instanceof KansokuError && error.status === 404) {
    return (
      <Notice testId="insight-not-found" title="This analysis no longer exists">
        Someone may have deleted it, or it belongs to another kansoku account.
      </Notice>
    )
  }
  if (error) {
    return (
      <div className="p-4">
        <ErrorState error={error} />
      </div>
    )
  }
  return <Opening busy={isPending} />
}

function Opening({ busy = true }: { busy?: boolean }) {
  return (
    <div className="flex flex-col gap-3 p-4" data-testid="insight-opening" aria-busy={busy}>
      <h1 className="sr-only">Opening analysis</h1>
      <Skeleton className="h-6 w-64" />
      <Skeleton className="h-64" />
    </div>
  )
}
