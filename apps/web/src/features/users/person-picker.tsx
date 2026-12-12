import type { PersonMatch } from "@kansoku-ui/api/server"
import {
  Combobox,
  ComboboxContent,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@kansoku-ui/ui/components/combobox"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"

import { couldNamePeople, meiboTeamsQuery, peopleSearchQuery } from "@/lib/queries"

import { PersonLabel } from "./people"

/**
 * Whether this server has a Meibo directory it can read (ADR-17). Controls that only make sense
 * with one, such as finding a person by name, render nothing otherwise.
 */
export function useDirectoryOn(): boolean {
  return useQuery(meiboTeamsQuery()).data?.state === "ok"
}

/**
 * Finds a directory member by the start of their name or handle and yields their analytics ID
 * (Shōmei subject). Renders nothing without a directory.
 */
export function PersonPicker({
  onSelect,
  label = "Find a person",
  className,
}: {
  onSelect: (subject: string) => void
  label?: string
  className?: string
}) {
  const on = useDirectoryOn()
  const [text, setText] = useState("")
  const results = useQuery({ ...peopleSearchQuery(text), enabled: on && couldNamePeople(text) })
  if (!on) return null
  const matches: PersonMatch[] = results.data?.state === "ok" ? results.data.matches : []
  const items = matches.map((match) => ({ id: match.subject, ...match }))
  return (
    <Combobox
      aria-label={label}
      className={className ?? "w-64"}
      inputValue={text}
      onInputChange={setText}
      selectedKey={null}
      items={items}
      menuTrigger="input"
      allowsEmptyCollection={couldNamePeople(text)}
      onSelectionChange={(key) => {
        if (key === null) return
        onSelect(String(key))
        setText("")
      }}
      data-testid="person-picker"
    >
      <ComboboxInput placeholder="Name or handle" showTrigger={false} />
      <ComboboxContent>
        <ComboboxList
          renderEmptyState={() => (
            <p className="px-2 py-1.5 text-xs text-muted-foreground">
              {results.isFetching
                ? "Searching the directory…"
                : results.data?.state === "unavailable"
                  ? "The directory could not be searched."
                  : "No one in the directory starts with that."}
            </p>
          )}
        >
          {(item: (typeof items)[number]) => (
            <ComboboxItem
              id={item.id}
              textValue={item.person.displayName}
              data-testid="person-picker-option"
            >
              <PersonLabel userId={item.subject} person={item.person} />
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}
