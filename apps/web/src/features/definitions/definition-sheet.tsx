import { Button } from "@kansoku-ui/ui/components/button"
import { SheetDescription, SheetHeader, SheetTitle } from "@kansoku-ui/ui/components/sheet"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"

import { useConnection } from "@/lib/connection"
import { links } from "@/lib/links"
import { definitionQuery } from "@/lib/queries"
import { registerSheet, type SheetProps } from "@/shell/right-sheet"

import { describeDefinition } from "./definition-schemas"
import { useRunInExplorer } from "./run-in-explorer"

function DefinitionSheet({ entityRef, close }: SheetProps) {
  const { active } = useConnection()
  const { data: saved } = useQuery(definitionQuery(active.id, entityRef))
  const run = useRunInExplorer()
  return (
    <>
      <SheetHeader>
        <SheetTitle>{saved?.definition.name ?? "Saved metric"}</SheetTitle>
        <SheetDescription>{saved ? describeDefinition(saved) : "Loading…"}</SheetDescription>
      </SheetHeader>
      <div className="flex items-center gap-2 px-4">
        {saved ? (
          <Button
            size="sm"
            variant="outline"
            onPress={() => {
              close()
              run(saved)
            }}
          >
            Run in explorer
          </Button>
        ) : null}
        <Link {...links.definition(entityRef)} className="text-sm underline underline-offset-2">
          Open
        </Link>
      </div>
    </>
  )
}

registerSheet("definition", DefinitionSheet)
