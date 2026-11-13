import {
  ANALYSIS_LIMITS,
  ANALYSIS_PROBLEMS,
  KansokuError,
  rangePreset,
  todayUtc,
} from "@kansoku-ui/api"
import { Button } from "@kansoku-ui/ui/components/button"
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@kansoku-ui/ui/components/dialog"
import { Input } from "@kansoku-ui/ui/components/input"
import { Label } from "@kansoku-ui/ui/components/label"
import { toast } from "@kansoku-ui/ui/components/sonner"
import { Textarea } from "@kansoku-ui/ui/components/textarea"
import { ToggleGroup, ToggleGroupItem } from "@kansoku-ui/ui/components/toggle-group"
import { useRouter } from "@tanstack/react-router"
import { useId, useMemo, useState } from "react"

import { useConnection } from "@/lib/connection"
import { formatDateRange } from "@/lib/format"
import { links } from "@/lib/links"
import { useCreateAnalysis } from "@/lib/queries"
import type { Tab } from "@/shell/tabs/registry"
import { linkTab, renameTab } from "@/shell/tabs/store"

import { type AnalysisRange, canonicalDocument, encodeAnalysis, suggestRange } from "./document"
import { linkOf } from "./open"

type RangeChoice = "relative" | "fixed"

function describeFailure(error: unknown): string {
  if (error instanceof KansokuError && error.code === ANALYSIS_PROBLEMS.limit) {
    return `The library is full: an account holds at most ${ANALYSIS_LIMITS.count.toLocaleString("en")} saved analyses.`
  }
  if (error instanceof KansokuError) return error.detail || error.title
  return error instanceof Error ? error.message : String(error)
}

function dateText(range: { from: string; to: string }): string {
  try {
    return formatDateRange(range.from, range.to)
  } catch {
    return `${range.from} – ${range.to}`
  }
}

/**
 * Saves a tab to the library. `create` makes a new analysis (Save, Save as new, or a tab linked on
 * another connection) and links the tab to it; `range` saves changes to the linked analysis when
 * its range rule changed, asking only which rule to keep.
 */
export function SaveAnalysisDialog({
  tab,
  mode,
  isOpen,
  onOpenChange,
  onSaveChanges,
}: {
  tab: Tab
  mode: "create" | "range"
  isOpen: boolean
  onOpenChange: (open: boolean) => void
  /** In `range` mode: saves the linked analysis's changes with the chosen range. */
  onSaveChanges?: (range: AnalysisRange) => Promise<void>
}) {
  return (
    <Dialog isOpen={isOpen} onOpenChange={onOpenChange} className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>{mode === "create" ? "Save to Insights" : "Save changes"}</DialogTitle>
        <DialogDescription>
          {mode === "create"
            ? "Everyone using this kansoku account can reopen it from Insights."
            : "The date range no longer matches the saved one. Choose which to keep."}
        </DialogDescription>
      </DialogHeader>
      {isOpen ? (
        <SaveForm
          tab={tab}
          mode={mode}
          onDone={() => onOpenChange(false)}
          {...(onSaveChanges ? { onSaveChanges } : {})}
        />
      ) : null}
    </Dialog>
  )
}

function SaveForm({
  tab,
  mode,
  onDone,
  onSaveChanges,
}: {
  tab: Tab
  mode: "create" | "range"
  onDone: () => void
  onSaveChanges?: (range: AnalysisRange) => Promise<void>
}) {
  const { active } = useConnection()
  const router = useRouter()
  const create = useCreateAnalysis(active.id)
  const [changing, setChanging] = useState(false)
  const nameId = useId()
  const descriptionId = useId()
  const state = tab.state as { from: string; to: string }
  const today = useMemo(() => todayUtc(), [])
  const suggested = useMemo(() => suggestRange(state, today), [state, today])
  const preset = "preset" in suggested ? rangePreset(suggested.preset) : undefined
  const [name, setName] = useState(mode === "create" ? tab.title : (tab.link?.name ?? tab.title))
  const [description, setDescription] = useState("")
  const [choice, setChoice] = useState<RangeChoice>(preset ? "relative" : "fixed")
  const [failure, setFailure] = useState<string | null>(null)
  const pending = create.isPending || changing

  const trimmed = name.trim()
  const nameProblem =
    trimmed.length === 0
      ? "A name is required."
      : trimmed.length > ANALYSIS_LIMITS.name
        ? `At most ${ANALYSIS_LIMITS.name} characters.`
        : null
  const descriptionProblem =
    description.length > ANALYSIS_LIMITS.description
      ? `At most ${ANALYSIS_LIMITS.description} characters.`
      : null

  async function submit() {
    if (nameProblem || descriptionProblem) return
    const range: AnalysisRange =
      choice === "relative" && preset ? { preset: preset.id } : { from: state.from, to: state.to }
    if (mode === "range" && onSaveChanges) {
      setChanging(true)
      try {
        await onSaveChanges(range)
      } finally {
        setChanging(false)
      }
      onDone()
      return
    }
    const encoded = encodeAnalysis({ tabKind: tab.kind, state, range })
    if (!encoded.ok) {
      setFailure(`This analysis cannot be saved: ${encoded.reason}.`)
      return
    }
    const { kind, documentVersion, document } = encoded
    const baseline = canonicalDocument(document)
    setFailure(null)
    try {
      const saved = await create.mutateAsync({
        name: trimmed,
        description: description.trim() === "" ? null : description.trim(),
        kind,
        documentVersion,
        document,
      })
      linkTab(tab.id, linkOf(saved, active.id, baseline))
      renameTab(tab.id, saved.name)
      toast("Saved to Insights", {
        description: saved.name,
        action: { label: "Open Insights", onClick: () => void router.navigate(links.insights()) },
      })
      onDone()
    } catch (error) {
      setFailure(describeFailure(error))
    }
  }

  return (
    <form
      className="flex flex-col gap-4"
      data-testid="save-analysis-form"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      {mode === "create" ? (
        <>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={nameId}>Name</Label>
            <Input
              id={nameId}
              value={name}
              autoFocus
              aria-invalid={nameProblem !== null}
              onChange={(event) => setName(event.target.value)}
            />
            {nameProblem ? <p className="text-xs text-destructive">{nameProblem}</p> : null}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={descriptionId}>Description (optional)</Label>
            <Textarea
              id={descriptionId}
              value={description}
              rows={2}
              aria-invalid={descriptionProblem !== null}
              onChange={(event) => setDescription(event.target.value)}
            />
            {descriptionProblem ? (
              <p className="text-xs text-destructive">{descriptionProblem}</p>
            ) : null}
          </div>
        </>
      ) : null}
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">Date range</span>
        <ToggleGroup
          aria-label="Date range"
          selectionMode="single"
          disallowEmptySelection
          orientation="vertical"
          size="sm"
          variant="outline"
          spacing={1}
          className="w-full"
          selectedKeys={[choice]}
          onSelectionChange={(keys) => {
            const [next] = [...keys]
            if (next === "relative" || next === "fixed") setChoice(next)
          }}
        >
          {preset ? (
            <ToggleGroupItem id="relative" className="justify-start text-xs">
              Keep relative: {preset.label}
            </ToggleGroupItem>
          ) : null}
          <ToggleGroupItem id="fixed" className="justify-start text-xs">
            Fixed dates: {dateText(state)}
          </ToggleGroupItem>
        </ToggleGroup>
      </div>
      {failure ? (
        <p role="alert" className="text-sm text-destructive" data-testid="save-failure">
          {failure}
        </p>
      ) : null}
      <DialogFooter>
        <Button variant="outline" slot="close" isDisabled={pending}>
          Cancel
        </Button>
        <Button
          type="submit"
          isDisabled={pending || nameProblem !== null || descriptionProblem !== null}
        >
          {pending ? "Saving…" : "Save"}
        </Button>
      </DialogFooter>
    </form>
  )
}
