import { type AnalysisKind, isAnalysesUnavailable, type SavedAnalysis } from "@kansoku-ui/api"
import { ErrorState } from "@kansoku-ui/charts"
import { Button } from "@kansoku-ui/ui/components/button"
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@kansoku-ui/ui/components/dropdown-menu"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@kansoku-ui/ui/components/empty"
import { Input } from "@kansoku-ui/ui/components/input"
import { Skeleton } from "@kansoku-ui/ui/components/skeleton"
import { ToggleGroup, ToggleGroupItem } from "@kansoku-ui/ui/components/toggle-group"
import { useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { ChevronDownIcon, PlusIcon, SearchIcon } from "lucide-react"
import { type ReactNode, useCallback, useEffect, useId, useMemo, useState } from "react"

import { useConnection } from "@/lib/connection"
import { links } from "@/lib/links"
import { allAnalysesQuery } from "@/lib/queries"
import { openTab } from "@/shell/tabs/store"

import { AnalysisCard } from "./analysis-card"
import { filterAnalyses } from "./filter"
import { ANALYSIS_KINDS } from "./kinds"
import type { InsightsSearch } from "./search"

const SEARCH_DEBOUNCE_MS = 200
const ALL = "all"

function useInsightsNavigate() {
  const navigate = useNavigate()
  return useCallback(
    (update: (search: InsightsSearch) => InsightsSearch) =>
      void navigate({
        to: ".",
        search: (previous: InsightsSearch) => update(previous),
        replace: true,
      } as never),
    [navigate],
  )
}

/** "New analysis": an empty trend, funnel or retention tab, not linked to anything yet. */
export function NewAnalysisMenu() {
  const navigate = useNavigate()
  return (
    <DropdownMenuTrigger>
      <Button size="sm" data-testid="new-analysis">
        <PlusIcon /> New analysis <ChevronDownIcon />
      </Button>
      <DropdownMenu
        aria-label="New analysis"
        className="w-72"
        placement="bottom end"
        onAction={(key) => {
          const entry = ANALYSIS_KINDS.find((candidate) => candidate.kind === key)
          if (entry) void navigate(links.explore(openTab(entry.tabKind)))
        }}
      >
        {ANALYSIS_KINDS.map(({ kind, label, blurb, icon: Icon }) => (
          <DropdownMenuItem key={kind} id={kind} textValue={label} className="items-start">
            <Icon aria-hidden className="mt-0.5" />
            <span className="flex flex-col gap-0.5">
              <span className="font-medium">{label}</span>
              <span className="text-xs text-muted-foreground">{blurb}</span>
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenu>
    </DropdownMenuTrigger>
  )
}

function SearchBox({ value }: { value: string | undefined }) {
  const navigate = useInsightsNavigate()
  const id = useId()
  const [draft, setDraft] = useState(value ?? "")
  // A change from outside (back button, Clear filters) replaces the draft.
  const [seen, setSeen] = useState(value)
  if (seen !== value) {
    setSeen(value)
    setDraft(value ?? "")
  }
  useEffect(() => {
    const next = draft.trim() === "" ? undefined : draft
    if (next === value) return
    const timer = setTimeout(
      () => navigate((search) => ({ ...search, q: next })),
      SEARCH_DEBOUNCE_MS,
    )
    return () => clearTimeout(timer)
  }, [draft, value, navigate])
  return (
    <div className="relative w-full sm:w-72">
      <label htmlFor={id} className="sr-only">
        Search analyses
      </label>
      <SearchIcon
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        id={id}
        type="search"
        placeholder="Search by name or description"
        className="h-8 pl-7 text-xs"
        maxLength={200}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        data-testid="insights-search"
      />
    </div>
  )
}

function KindToggle({ value }: { value: AnalysisKind | undefined }) {
  const navigate = useInsightsNavigate()
  return (
    <ToggleGroup
      aria-label="Kind"
      selectionMode="single"
      disallowEmptySelection
      size="sm"
      variant="outline"
      spacing={0}
      selectedKeys={[value ?? ALL]}
      onSelectionChange={(keys) => {
        const [key] = [...keys]
        if (key === undefined) return
        navigate((search) => ({
          ...search,
          kind: key === ALL ? undefined : (key as AnalysisKind),
        }))
      }}
      data-testid="insights-kind"
    >
      <ToggleGroupItem id={ALL} className="text-xs">
        All
      </ToggleGroupItem>
      {ANALYSIS_KINDS.map(({ kind, label }) => (
        <ToggleGroupItem key={kind} id={kind} className="text-xs">
          {label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

/** Columns follow the page's own width, which the rail and the options sheet narrow. */
const GRID =
  "grid grid-cols-1 gap-3 @xl:grid-cols-2 @4xl:grid-cols-3 @6xl:grid-cols-4 @[96rem]:grid-cols-5"

function LibrarySkeleton() {
  return (
    <div className={GRID} data-testid="insights-loading" aria-busy>
      {Array.from({ length: 6 }, (_, index) => (
        <Skeleton key={index} className="h-48 rounded-xl" />
      ))}
    </div>
  )
}

function Unavailable() {
  return (
    <div
      role="status"
      data-testid="insights-unavailable"
      className="rounded-md border border-dashed p-4 text-sm text-muted-foreground"
    >
      Saved analyses need a kansoku with the saved-analysis resource. You can still open new
      analyses.
    </div>
  )
}

/**
 * `/insights`: the account's saved analyses as cards, newest update first, filtered in the
 * browser by text and kind (ADR-14). `renderCard` and `empty` let later milestones add previews,
 * actions and starter analyses without the page knowing about them.
 */
export function InsightsPage({
  search,
  renderCard,
  empty,
}: {
  search: InsightsSearch
  renderCard?: (analysis: SavedAnalysis) => ReactNode
  empty?: ReactNode
}) {
  const { active } = useConnection()
  const navigate = useInsightsNavigate()
  const { data, error, isPending } = useQuery(allAnalysesQuery(active.id))
  const shown = useMemo(
    () => filterAnalyses(data ?? [], { q: search.q, kind: search.kind }),
    [data, search.q, search.kind],
  )

  let body: ReactNode
  if (isPending) body = <LibrarySkeleton />
  else if (error && isAnalysesUnavailable(error)) body = <Unavailable />
  else if (error) body = <ErrorState error={error} />
  else if (data.length === 0) {
    body = (
      <Empty className="border border-dashed" data-testid="insights-empty">
        <EmptyHeader>
          <EmptyTitle>No saved analyses yet</EmptyTitle>
          <EmptyDescription>
            Save a trend, funnel or retention analysis from the Explorer, or start from a few common
            ones.
          </EmptyDescription>
        </EmptyHeader>
        {empty ? <EmptyContent>{empty}</EmptyContent> : null}
      </Empty>
    )
  } else if (shown.length === 0) {
    body = (
      <Empty className="border border-dashed" data-testid="insights-no-match">
        <EmptyHeader>
          <EmptyTitle>No analyses match</EmptyTitle>
        </EmptyHeader>
        <EmptyContent>
          <Button
            size="sm"
            variant="outline"
            onPress={() => navigate(() => ({}))}
            data-testid="insights-clear"
          >
            Clear filters
          </Button>
        </EmptyContent>
      </Empty>
    )
  } else {
    body = (
      <ul className={GRID} aria-label="Saved analyses" data-testid="insights-grid">
        {shown.map((analysis) => (
          <li key={analysis.id} className="flex">
            {renderCard ? renderCard(analysis) : <AnalysisCard analysis={analysis} />}
          </li>
        ))}
      </ul>
    )
  }

  return (
    <div className="@container flex flex-col gap-4 p-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-lg font-semibold">Insights</h1>
          <p className="text-sm text-muted-foreground">
            Saved analyses everyone using this kansoku account can reopen.
          </p>
        </div>
        <NewAnalysisMenu />
      </header>
      {data && data.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <SearchBox value={search.q} />
          <KindToggle value={search.kind} />
        </div>
      ) : null}
      {body}
    </div>
  )
}
