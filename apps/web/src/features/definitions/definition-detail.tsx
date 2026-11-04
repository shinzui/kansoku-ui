import { isRatioDefinition } from "@kansoku-ui/api"
import { ErrorState } from "@kansoku-ui/charts"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@kansoku-ui/ui/components/alert-dialog"
import { Badge } from "@kansoku-ui/ui/components/badge"
import { Button } from "@kansoku-ui/ui/components/button"
import { Skeleton } from "@kansoku-ui/ui/components/skeleton"
import { toast } from "@kansoku-ui/ui/components/sonner"
import { useQuery } from "@tanstack/react-query"
import { Link, useNavigate } from "@tanstack/react-router"
import { useState } from "react"

import { useConnection } from "@/lib/connection"
import { formatRelativeTime } from "@/lib/format"
import { links } from "@/lib/links"
import { definitionQuery, useDeleteDefinition } from "@/lib/queries"

import { DefinitionForm } from "./definition-form"
import { describeDefinition, fromWireDefinition } from "./definition-schemas"
import { useRunInExplorer } from "./run-in-explorer"

function DeleteDefinition({ id, name }: { id: string; name: string }) {
  const { active } = useConnection()
  const navigate = useNavigate()
  const remove = useDeleteDefinition(active.id)
  const [isOpen, setOpen] = useState(false)
  return (
    <>
      <Button size="sm" variant="destructive" onPress={() => setOpen(true)}>
        Delete
      </Button>
      <AlertDialog isOpen={isOpen} onOpenChange={setOpen}>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {name}?</AlertDialogTitle>
          <AlertDialogDescription>
            Explorations that run this metric by name will fail with metric_not_found.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button
            variant="destructive"
            isDisabled={remove.isPending}
            onPress={() =>
              void remove.mutateAsync(id).then(() => {
                toast(`Deleted ${name}`)
                setOpen(false)
                void navigate(links.savedMetrics())
              })
            }
          >
            Delete definition
          </Button>
        </AlertDialogFooter>
      </AlertDialog>
    </>
  )
}

export function DefinitionDetail({ id }: { id: string }) {
  const { active } = useConnection()
  const { data: saved, error, isPending } = useQuery(definitionQuery(active.id, id))
  const run = useRunInExplorer()
  const [editing, setEditing] = useState(false)
  if (isPending) return <Skeleton className="m-4 h-40" />
  if (error || !saved) {
    return (
      <div className="flex flex-col items-start gap-2 p-4">
        <h1 className="text-lg font-semibold">Saved metric</h1>
        <ErrorState error={error} />
        <Link {...links.savedMetrics()} className="text-sm underline underline-offset-2">
          Back to saved metrics
        </Link>
      </div>
    )
  }
  const { definition } = saved
  return (
    <div className="flex flex-col gap-4 p-4">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-col gap-1">
          <h1 className="flex items-center gap-2 text-lg font-semibold">
            {definition.name}
            <Badge variant="secondary">{isRatioDefinition(definition) ? "ratio" : "simple"}</Badge>
          </h1>
          <p className="text-sm" data-testid="definition-summary">
            {describeDefinition(saved)}
          </p>
          {definition.description ? (
            <p className="text-sm text-muted-foreground">{definition.description}</p>
          ) : null}
          <p className="text-xs text-muted-foreground">
            Updated {formatRelativeTime(new Date(saved.updatedAt))}
          </p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onPress={() => run(saved)}>
            Run in explorer
          </Button>
          <Button size="sm" variant="outline" onPress={() => setEditing(!editing)}>
            {editing ? "Cancel editing" : "Edit"}
          </Button>
          <DeleteDefinition id={id} name={definition.name} />
        </div>
      </header>
      {editing ? <DefinitionForm id={id} initial={fromWireDefinition(definition)} /> : null}
      <details className="text-xs">
        <summary className="cursor-pointer">Raw definition</summary>
        <pre className="mt-2 overflow-auto rounded-md bg-muted p-2" data-testid="definition-raw">
          {JSON.stringify(definition, null, 2)}
        </pre>
      </details>
    </div>
  )
}
