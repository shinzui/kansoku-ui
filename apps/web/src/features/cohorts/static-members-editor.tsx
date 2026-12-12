import { MAX_STATIC_MEMBERS } from "@kansoku-ui/api"
import { ErrorState } from "@kansoku-ui/charts"
import { Button } from "@kansoku-ui/ui/components/button"
import { toast } from "@kansoku-ui/ui/components/sonner"
import { Textarea } from "@kansoku-ui/ui/components/textarea"
import { useMemo, useState } from "react"

import { PersonLabel, personOf, usePeople } from "@/features/users/people"
import { PersonPicker } from "@/features/users/person-picker"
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
  // Who the directory names in the draft (ADR-17); IDs it does not know are just counted above.
  const people = usePeople(parsed.ids.length <= 500 ? parsed.ids : [])
  const named = parsed.ids.flatMap((userId) => {
    const person = personOf(people, userId)
    return person ? [{ userId, person }] : []
  })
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
      <PersonPicker
        label="Add a person to the list"
        onSelect={(subject) => {
          if (parsed.ids.includes(subject)) return
          setText((previous) => (previous.trim() ? `${previous.trimEnd()}\n${subject}` : subject))
        }}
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
      {named.length > 0 ? (
        <ul className="flex flex-col gap-1 text-xs" data-testid="members-draft-people">
          {named.map(({ userId, person }) => (
            <li key={userId} title={userId}>
              <PersonLabel userId={userId} person={person} />
            </li>
          ))}
        </ul>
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
