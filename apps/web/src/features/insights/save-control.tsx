import {
  ANALYSIS_PROBLEMS,
  type AnalysisKind,
  isAnalysesUnavailable,
  KansokuError,
  todayUtc,
} from "@kansoku-ui/api"
import {
  AlertDialog,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@kansoku-ui/ui/components/alert-dialog"
import { Button } from "@kansoku-ui/ui/components/button"
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@kansoku-ui/ui/components/dropdown-menu"
import { toast } from "@kansoku-ui/ui/components/sonner"
import { Tooltip, TooltipTrigger } from "@kansoku-ui/ui/components/tooltip"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { BookmarkCheckIcon, BookmarkIcon, ChevronDownIcon } from "lucide-react"
import { useMemo, useState } from "react"

import { useConnection } from "@/lib/connection"
import { links } from "@/lib/links"
import { analysesQuery, analysisQuery, useReplaceAnalysis } from "@/lib/queries"
import type { SavedAnalysisLink, Tab } from "@/shell/tabs/registry"
import { linkTab, unlinkTab } from "@/shell/tabs/store"

import {
  type AnalysisRange,
  analysisKindOfTab,
  canonicalDocument,
  decodeAnalysis,
  DOCUMENT_VERSION,
  encodeAnalysis,
} from "./document"
import { linkOf } from "./open"
import { SaveAnalysisDialog } from "./save-dialog"
import { linkedRange, saveStateOf } from "./save-state"

type Problem = { kind: "conflict" | "deleted"; link: SavedAnalysisLink }

const isPreset = (range: AnalysisRange | null | undefined) => Boolean(range && "preset" in range)

function baselineRangeOf(link: SavedAnalysisLink): AnalysisRange | null {
  try {
    return (JSON.parse(link.baseline) as { range?: AnalysisRange }).range ?? null
  } catch {
    return null
  }
}

/**
 * The Save control of a trend, funnel or retention tab (ADR-14): Save for an unsaved tab, Saved or
 * Save changes for a linked one. A stale revision or a deleted analysis is never overwritten
 * silently; the analyst chooses.
 */
export function SaveAnalysisControl<State>({
  tab,
  update,
}: {
  tab: Tab<State>
  update: (state: State) => void
}) {
  const { active } = useConnection()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const replace = useReplaceAnalysis(active.id)
  const today = useMemo(() => todayUtc(), [])
  const anyTab = tab as Tab
  const saveState = saveStateOf(anyTab, active.id, today)
  const [dialog, setDialog] = useState<"create" | "range" | null>(null)
  const [problem, setProblem] = useState<Problem | null>(null)
  const [unavailable, setUnavailable] = useState(false)
  // One row is enough to learn whether this kansoku has the resource at all.
  const probe = useQuery({
    ...analysesQuery(active.id, { first: 1 }),
    staleTime: 60_000,
    enabled: saveState !== "unsaveable",
  })
  const cannotSave = unavailable || isAnalysesUnavailable(probe.error)

  if (saveState === "unsaveable") return null

  /** Replaces the linked analysis with this tab, keeping its name and description. */
  async function saveChanges(link: SavedAnalysisLink, range: AnalysisRange, revision: string) {
    const encoded = encodeAnalysis({ tabKind: anyTab.kind, state: anyTab.state, range })
    if (!encoded.ok) {
      toast.error(`This analysis cannot be saved: ${encoded.reason}.`)
      return
    }
    try {
      const current = await queryClient.fetchQuery({
        ...analysisQuery(active.id, link.analysisId),
        staleTime: 0,
      })
      const saved = await replace.mutateAsync({
        id: link.analysisId,
        input: {
          name: current.name,
          description: current.description ?? null,
          kind: encoded.kind,
          documentVersion: encoded.documentVersion,
          document: encoded.document,
        },
        revision,
      })
      linkTab(anyTab.id, linkOf(saved, active.id, canonicalDocument(encoded.document)))
      toast(`Saved changes to ${saved.name}`)
    } catch (error) {
      if (isAnalysesUnavailable(error)) setUnavailable(true)
      else if (error instanceof KansokuError && error.status === 404) {
        setProblem({ kind: "deleted", link })
      } else if (error instanceof KansokuError && error.code === ANALYSIS_PROBLEMS.conflict) {
        setProblem({ kind: "conflict", link })
      } else {
        toast.error(error instanceof KansokuError ? error.detail : String(error))
      }
    }
  }

  function saveLinked(link: SavedAnalysisLink) {
    const state = anyTab.state as { from: string; to: string }
    const range = linkedRange(state, link, today)
    // A relative range that no longer matches is a choice, not something to decide silently.
    if (isPreset(baselineRangeOf(link)) && !isPreset(range)) {
      setDialog("range")
      return
    }
    void saveChanges(link, range, link.revision)
  }

  async function overwrite(link: SavedAnalysisLink) {
    setProblem(null)
    try {
      const current = await queryClient.fetchQuery({
        ...analysisQuery(active.id, link.analysisId),
        staleTime: 0,
      })
      const state = anyTab.state as { from: string; to: string }
      await saveChanges(link, linkedRange(state, link, today), current.revision)
    } catch (error) {
      if (error instanceof KansokuError && error.status === 404) {
        setProblem({ kind: "deleted", link })
      } else toast.error(String(error))
    }
  }

  function revert(link: SavedAnalysisLink) {
    const kind = analysisKindOfTab(anyTab.kind) as AnalysisKind
    const decoded = decodeAnalysis(
      {
        name: link.name,
        kind,
        documentVersion: DOCUMENT_VERSION,
        document: JSON.parse(link.baseline),
      },
      today,
    )
    if (decoded.ok) update(decoded.state as State)
    else toast.error(`The saved version cannot be read: ${decoded.reason}.`)
  }

  const link = anyTab.link
  let control: React.ReactNode
  if (cannotSave) {
    control = (
      <TooltipTrigger>
        <span tabIndex={0} className="inline-flex" data-testid="save-unavailable">
          <Button size="xs" variant="outline" isDisabled aria-describedby="save-unavailable-reason">
            <BookmarkIcon /> Save
          </Button>
          <span id="save-unavailable-reason" className="sr-only">
            This kansoku cannot save analyses.
          </span>
        </span>
        <Tooltip>This kansoku cannot save analyses.</Tooltip>
      </TooltipTrigger>
    )
  } else if (saveState === "unsaved") {
    control = (
      <Button
        size="xs"
        variant="outline"
        onPress={() => setDialog("create")}
        data-testid="save-analysis"
      >
        <BookmarkIcon /> Save
      </Button>
    )
  } else if (saveState === "other-connection") {
    control = (
      <TooltipTrigger>
        <Button
          size="xs"
          variant="outline"
          onPress={() => setDialog("create")}
          data-testid="save-analysis"
        >
          <BookmarkIcon /> Save
        </Button>
        <Tooltip>
          The saved analysis belongs to another connection; this saves a new one here.
        </Tooltip>
      </TooltipTrigger>
    )
  } else if (link) {
    const changed = saveState === "changed"
    control = (
      <div className="flex items-center" data-testid="save-linked" data-state={saveState}>
        {changed ? (
          <Button
            size="xs"
            className="rounded-r-none"
            isDisabled={replace.isPending}
            onPress={() => saveLinked(link)}
            data-testid="save-changes"
          >
            <BookmarkIcon /> Save changes
          </Button>
        ) : (
          <Button
            size="xs"
            variant="outline"
            className="rounded-r-none"
            isDisabled
            data-testid="saved-indicator"
          >
            <BookmarkCheckIcon /> Saved
          </Button>
        )}
        <DropdownMenuTrigger>
          <Button
            size="icon-xs"
            variant={changed ? "default" : "outline"}
            className="rounded-l-none border-l-0"
            aria-label="Save options"
          >
            <ChevronDownIcon />
          </Button>
          <DropdownMenu
            aria-label="Save options"
            className="w-auto"
            onAction={(action) => {
              if (action === "save-as-new") setDialog("create")
              else if (action === "revert") revert(link)
              else if (action === "insights") void navigate(links.insights())
            }}
          >
            <DropdownMenuItem id="save-as-new">Save as new</DropdownMenuItem>
            {changed ? <DropdownMenuItem id="revert">Revert to saved</DropdownMenuItem> : null}
            <DropdownMenuItem id="insights">Open Insights</DropdownMenuItem>
          </DropdownMenu>
        </DropdownMenuTrigger>
      </div>
    )
  }

  return (
    <>
      {control}
      <SaveAnalysisDialog
        tab={anyTab}
        mode={dialog ?? "create"}
        isOpen={dialog !== null}
        onOpenChange={(open) => {
          if (!open) setDialog(null)
        }}
        onSaveChanges={async (range) => {
          if (link) await saveChanges(link, range, link.revision)
        }}
      />
      <AlertDialog
        isOpen={problem !== null}
        onOpenChange={(open) => {
          if (!open) setProblem(null)
        }}
      >
        {problem ? (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {problem.kind === "conflict"
                  ? `${problem.link.name} was changed by someone else since you opened it.`
                  : `${problem.link.name} was deleted.`}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {problem.kind === "conflict"
                  ? "Overwrite their version with yours, or keep both by saving yours as a new analysis."
                  : "Save your version as a new analysis, or keep editing this tab unsaved."}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <Button
                variant="outline"
                onPress={() => {
                  if (problem.kind === "deleted") unlinkTab(anyTab.id)
                  setProblem(null)
                }}
              >
                {problem.kind === "conflict" ? "Cancel" : "Keep editing unsaved"}
              </Button>
              <Button
                variant="outline"
                onPress={() => {
                  setProblem(null)
                  setDialog("create")
                }}
              >
                Save as new
              </Button>
              {problem.kind === "conflict" ? (
                <Button onPress={() => void overwrite(problem.link)}>Overwrite</Button>
              ) : null}
            </AlertDialogFooter>
          </>
        ) : (
          <span />
        )}
      </AlertDialog>
    </>
  )
}
