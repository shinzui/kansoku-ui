import { SheetDescription, SheetHeader, SheetTitle } from "@kansoku-ui/ui/components/sheet"

import { useConnection } from "@/lib/connection"

import { registerSheet } from "./right-sheet"

const KANSOKU_DOCS = "https://github.com/shinzui/kansoku/blob/master/docs/README.md"

export function AboutSheet() {
  const { active } = useConnection()
  return (
    <>
      <SheetHeader>
        <SheetTitle>About kansoku</SheetTitle>
        <SheetDescription>The analytics UI for the kansoku service.</SheetDescription>
      </SheetHeader>
      <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-2 px-4 text-sm">
        <dt className="text-muted-foreground">Version</dt>
        <dd>{__APP_VERSION__}</dd>
        <dt className="text-muted-foreground">Commit</dt>
        <dd>{__GIT_COMMIT__}</dd>
        <dt className="text-muted-foreground">Connection</dt>
        <dd>
          {active.name} ({active.host})
        </dd>
        <dt className="text-muted-foreground">Documentation</dt>
        <dd>
          <a href={KANSOKU_DOCS} className="underline" target="_blank" rel="noreferrer">
            kansoku guides
          </a>
        </dd>
      </dl>
    </>
  )
}

registerSheet("about", AboutSheet)
