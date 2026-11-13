import type { SavedAnalysis } from "@kansoku-ui/api"
import { Badge } from "@kansoku-ui/ui/components/badge"
import { Link } from "@tanstack/react-router"
import type { ReactNode } from "react"

import { formatRelativeTime } from "@/lib/format"
import { links } from "@/lib/links"

import { kindInfo } from "./kinds"

/**
 * One saved analysis in the library. The name is the card's link, stretched over the whole card,
 * so the actions menu can sit inside it without nesting interactive elements.
 */
export function AnalysisCard({
  analysis,
  actions,
  preview,
}: {
  analysis: SavedAnalysis
  actions?: ReactNode
  preview?: ReactNode
}) {
  const { label, icon: Icon } = kindInfo(analysis.kind)
  return (
    <article
      data-testid="analysis-card"
      data-kind={analysis.kind}
      aria-label={analysis.name}
      className="group/card relative flex w-full min-w-0 flex-col rounded-xl border bg-card text-card-foreground ring-ring/50 transition-colors focus-within:ring-3 hover:border-foreground/30"
    >
      <div className="flex items-center justify-between gap-2 px-3 pt-3">
        <Badge variant="secondary" className="gap-1" data-testid="analysis-kind">
          <Icon aria-hidden />
          {label}
        </Badge>
        <div className="flex items-center gap-1">
          <span
            className="text-xs whitespace-nowrap text-muted-foreground"
            data-testid="analysis-updated"
          >
            Updated {formatRelativeTime(new Date(analysis.updatedAt))}
          </span>
          {actions ? <div className="relative z-10">{actions}</div> : null}
        </div>
      </div>
      <div className="flex flex-col gap-1 px-3 pt-2 pb-3">
        <h2 className="truncate text-sm font-medium">
          <Link
            {...links.insight(analysis.id)}
            className="outline-none after:absolute after:inset-0 after:rounded-xl"
            data-testid="analysis-link"
          >
            {analysis.name}
          </Link>
        </h2>
        <p
          className="line-clamp-2 min-h-8 text-xs text-muted-foreground"
          data-testid="analysis-description"
        >
          {analysis.description ?? ""}
        </p>
      </div>
      <div className="mt-auto h-28 border-t px-3 py-2" data-testid="analysis-preview">
        {preview}
      </div>
    </article>
  )
}
