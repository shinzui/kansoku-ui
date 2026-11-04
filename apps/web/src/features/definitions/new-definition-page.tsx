import { Button } from "@kansoku-ui/ui/components/button"
import { useMemo, useState } from "react"

import { DefinitionForm } from "./definition-form"
import { parseFromParameter } from "./from-query"

/** A blank form, or one prefilled from an exploration, naming whatever it had to leave behind. */
export function NewDefinitionPage({ from }: { from: string | undefined }) {
  const handoff = useMemo(() => parseFromParameter(from), [from])
  const [dismissed, setDismissed] = useState(false)
  return (
    <div className="flex flex-col gap-4 p-4">
      <h1 className="text-lg font-semibold">New definition</h1>
      {handoff && !handoff.ok ? (
        <p className="text-sm text-muted-foreground" data-testid="cannot-save">
          {handoff.reason}
        </p>
      ) : null}
      {handoff?.ok && !dismissed ? (
        <div className="flex max-w-xl flex-col gap-1 rounded-md border p-2" data-testid="dropped">
          <p className="text-sm font-medium">Started from your exploration, without:</p>
          <ul className="list-disc pl-4 text-xs text-muted-foreground">
            {handoff.dropped.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
          <Button
            size="xs"
            variant="ghost"
            className="self-start"
            onPress={() => setDismissed(true)}
          >
            Dismiss
          </Button>
        </div>
      ) : null}
      <DefinitionForm {...(handoff?.ok ? { initial: handoff.value } : {})} />
    </div>
  )
}
