import { ANALYSIS_LIMITS, KansokuError, type SavedAnalysis } from "@kansoku-ui/api"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@kansoku-ui/ui/components/alert-dialog"
import { Button } from "@kansoku-ui/ui/components/button"
import { Dialog, DialogFooter, DialogHeader, DialogTitle } from "@kansoku-ui/ui/components/dialog"
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@kansoku-ui/ui/components/dropdown-menu"
import { Input } from "@kansoku-ui/ui/components/input"
import { Label } from "@kansoku-ui/ui/components/label"
import { toast } from "@kansoku-ui/ui/components/sonner"
import { Textarea } from "@kansoku-ui/ui/components/textarea"
import { useQueryClient } from "@tanstack/react-query"
import { EllipsisIcon } from "lucide-react"
import { useId, useState } from "react"

import { useConnection } from "@/lib/connection"
import {
  analysesKey,
  analysisQuery,
  useCreateAnalysis,
  useDeleteAnalysis,
  useReplaceAnalysis,
} from "@/lib/queries"
import { findLinkedTab, unlinkTab } from "@/shell/tabs/store"

const CHANGED = "This analysis changed since you opened the menu. These are its current values."
const DELETED = "This analysis was deleted in the meantime."

const statusOf = (error: unknown) => (error instanceof KansokuError ? error.status : null)

/** "Copy of <name>", cut to the name limit. */
export function copyName(name: string): string {
  return `Copy of ${name}`.slice(0, ANALYSIS_LIMITS.name).trimEnd()
}

function envelopeOf(analysis: SavedAnalysis) {
  return {
    kind: analysis.kind,
    documentVersion: analysis.documentVersion,
    document: analysis.document,
  }
}

function RenameForm({ analysis, onDone }: { analysis: SavedAnalysis; onDone: () => void }) {
  const { active } = useConnection()
  const queryClient = useQueryClient()
  const replace = useReplaceAnalysis(active.id)
  const nameId = useId()
  const descriptionId = useId()
  const [current, setCurrent] = useState(analysis)
  const [name, setName] = useState(analysis.name)
  const [description, setDescription] = useState(analysis.description ?? "")
  const [notice, setNotice] = useState<string | null>(null)
  const trimmed = name.trim()
  const invalid =
    trimmed.length === 0 ||
    trimmed.length > ANALYSIS_LIMITS.name ||
    description.length > ANALYSIS_LIMITS.description

  async function submit() {
    if (invalid) return
    try {
      await replace.mutateAsync({
        id: current.id,
        input: {
          ...envelopeOf(current),
          name: trimmed,
          description: description.trim() === "" ? null : description.trim(),
        },
        revision: current.revision,
      })
      toast(`Renamed to ${trimmed}`)
      onDone()
    } catch (error) {
      if (statusOf(error) === 409) {
        // Someone else saved it: show their values and keep the dialog open on the new revision.
        try {
          const fresh = await queryClient.fetchQuery({
            ...analysisQuery(active.id, current.id),
            staleTime: 0,
          })
          setCurrent(fresh)
          setName(fresh.name)
          setDescription(fresh.description ?? "")
          setNotice(CHANGED)
        } catch {
          toast.error(DELETED)
          onDone()
        }
      } else if (statusOf(error) === 404) {
        toast.error(DELETED)
        onDone()
      } else {
        setNotice(error instanceof KansokuError ? error.detail : String(error))
      }
    }
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={nameId}>Name</Label>
        <Input
          id={nameId}
          value={name}
          autoFocus
          maxLength={ANALYSIS_LIMITS.name}
          onChange={(event) => setName(event.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={descriptionId}>Description</Label>
        <Textarea
          id={descriptionId}
          value={description}
          rows={3}
          maxLength={ANALYSIS_LIMITS.description}
          onChange={(event) => setDescription(event.target.value)}
        />
      </div>
      {notice ? (
        <p role="alert" className="text-sm text-destructive" data-testid="rename-conflict">
          {notice}
        </p>
      ) : null}
      <DialogFooter>
        <Button variant="outline" slot="close">
          Cancel
        </Button>
        <Button type="submit" isDisabled={invalid || replace.isPending}>
          {replace.isPending ? "Saving…" : "Save"}
        </Button>
      </DialogFooter>
    </form>
  )
}

/** A card's "More actions": rename and describe, duplicate, delete (ADR-14). */
export function AnalysisCardActions({ analysis }: { analysis: SavedAnalysis }) {
  const { active } = useConnection()
  const queryClient = useQueryClient()
  const create = useCreateAnalysis(active.id)
  const remove = useDeleteAnalysis(active.id)
  const [open, setOpen] = useState<"rename" | "delete" | null>(null)

  async function duplicate() {
    try {
      const copy = await create.mutateAsync({
        ...envelopeOf(analysis),
        name: copyName(analysis.name),
        description: analysis.description ?? null,
      })
      toast(`Added ${copy.name}`)
    } catch (error) {
      toast.error(error instanceof KansokuError ? error.detail : String(error))
    }
  }

  async function confirmDelete() {
    try {
      await remove.mutateAsync({ id: analysis.id, revision: analysis.revision })
      unlinkTab(findLinkedTab(active.id, analysis.id))
      toast(`Deleted ${analysis.name}`)
      setOpen(null)
    } catch (error) {
      setOpen(null)
      if (statusOf(error) === 404) {
        unlinkTab(findLinkedTab(active.id, analysis.id))
        toast.error(DELETED)
      } else if (statusOf(error) === 409) {
        toast.error("This analysis changed since you opened the menu; nothing was deleted.")
      } else {
        toast.error(error instanceof KansokuError ? error.detail : String(error))
      }
      void queryClient.invalidateQueries({ queryKey: analysesKey(active.id) })
    }
  }

  return (
    <>
      <DropdownMenuTrigger>
        <Button size="icon-xs" variant="ghost" aria-label="More actions">
          <EllipsisIcon />
        </Button>
        <DropdownMenu
          aria-label="More actions"
          className="w-auto"
          placement="bottom end"
          onAction={(action) => {
            if (action === "rename") setOpen("rename")
            else if (action === "duplicate") void duplicate()
            else if (action === "delete") setOpen("delete")
          }}
        >
          <DropdownMenuItem id="rename">Rename</DropdownMenuItem>
          <DropdownMenuItem id="duplicate">Duplicate</DropdownMenuItem>
          <DropdownMenuItem id="delete" variant="destructive">
            Delete
          </DropdownMenuItem>
        </DropdownMenu>
      </DropdownMenuTrigger>
      <Dialog
        isOpen={open === "rename"}
        onOpenChange={(isOpen) => setOpen(isOpen ? "rename" : null)}
        className="sm:max-w-md"
      >
        <DialogHeader>
          <DialogTitle>Rename analysis</DialogTitle>
        </DialogHeader>
        {open === "rename" ? <RenameForm analysis={analysis} onDone={() => setOpen(null)} /> : null}
      </Dialog>
      <AlertDialog
        isOpen={open === "delete"}
        onOpenChange={(isOpen) => setOpen(isOpen ? "delete" : null)}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {analysis.name}?</AlertDialogTitle>
          <AlertDialogDescription>
            It leaves the library for everyone using this kansoku account. A tab opened from it
            stays open as an unsaved analysis.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button
            variant="destructive"
            isDisabled={remove.isPending}
            onPress={() => void confirmDelete()}
          >
            Delete
          </Button>
        </AlertDialogFooter>
      </AlertDialog>
    </>
  )
}
