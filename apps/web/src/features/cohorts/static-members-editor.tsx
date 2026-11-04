import { MAX_STATIC_MEMBERS } from "@kansoku-ui/api"
import { ErrorState } from "@kansoku-ui/charts"
import { Button } from "@kansoku-ui/ui/components/button"
import { toast } from "@kansoku-ui/ui/components/sonner"
import { Textarea } from "@kansoku-ui/ui/components/textarea"
import { useMemo, useState } from "react"

import { useConnection } from "@/lib/connection"
import { formatNumber } from "@/lib/format"
import { useReplaceCohortMembers } from "@/lib/queries"

import { parseMemberIds } from "./cohort-schemas"

/** A static cohort's list, replaced whole: one ID per line, or commas and whitespace. */
export function StaticMembersEditor({ id }: { id: string }) {
  const { active } = useConnection()
  const replace = useReplaceCohortMembers(active.id)
  const [text, setText] = useState("")
  const [confirmingClear, setConfirmingClear] = useState(false)
  const parsed = useMemo(() => parseMemberIds(text), [text])
  const tooMany = parsed.ids.length > MAX_STATIC_MEMBERS
  const refused = tooMany || parsed.tooLong.length > 0
  const empty = parsed.ids.length === 0
  const upload = async () => {
    const { size } = await replace.mutateAsync({ id, userIds: parsed.ids })
    toast(`The list now has ${formatNumber(size, { compact: false })} members`)
    setText("")
    setConfirmingClear(false)
  }
  return (
    <section className="flex max-w-xl flex-col gap-2" aria-labelledby="upload-heading">
      <h2 id="upload-heading" className="text-sm font-medium">
        Upload members
      </h2>
      <p className="text-sm text-destructive">Uploading replaces the whole list.</p>
      <Textarea
        aria-label="Member IDs"
        // Fixed: sizing to the content would lay out 50,000 lines on every keystroke.
        className="field-sizing-fixed h-32 text-xs"
        placeholder="One ID per line"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <input
        aria-label="Member ID file"
        type="file"
        accept=".txt,.csv"
        className="text-xs"
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) void file.text().then(setText)
        }}
      />
      {text.length > 0 ? (
        <p className="text-xs text-muted-foreground" data-testid="members-summary">
          {parsed.ids.length} unique ID{parsed.ids.length === 1 ? "" : "s"} ({parsed.duplicates}{" "}
          duplicate{parsed.duplicates === 1 ? "" : "s"} removed)
        </p>
      ) : null}
      {parsed.tooLong.length > 0 ? (
        <p role="alert" className="text-xs text-destructive">
          IDs are at most 1024 characters: see line {parsed.tooLong.join(", ")}.
        </p>
      ) : null}
      {tooMany ? (
        <p role="alert" className="text-xs text-destructive">
          A static cohort holds at most {formatNumber(MAX_STATIC_MEMBERS, { compact: false })}{" "}
          unique IDs.
        </p>
      ) : null}
      {replace.error ? <ErrorState error={replace.error} /> : null}
      <div className="flex items-center gap-2">
        <Button
          size="sm"
          isDisabled={empty || refused || replace.isPending}
          onPress={() => void upload()}
        >
          Upload
        </Button>
        {confirmingClear ? (
          <Button size="sm" variant="destructive" onPress={() => void upload()}>
            Clear all members
          </Button>
        ) : (
          <Button size="sm" variant="ghost" onPress={() => setConfirmingClear(true)}>
            Clear the list
          </Button>
        )}
      </div>
    </section>
  )
}
