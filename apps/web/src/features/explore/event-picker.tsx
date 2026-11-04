import { Button } from "@kansoku-ui/ui/components/button"
import { Input } from "@kansoku-ui/ui/components/input"
import { useQuery } from "@tanstack/react-query"
import { cn } from "cn"
import { useId, useMemo, useState } from "react"

import { useConnection } from "@/lib/connection"
import { schemaCatalogQuery } from "@/lib/queries"

/**
 * A searchable list of the catalog's events with their latest version note. Event names need not
 * be registered, so `allowCustom` accepts what the search names.
 */
export function EventPicker({
  value,
  onChange,
  multiple = false,
  allowCustom = false,
  label = "Event",
}: {
  value: readonly string[]
  onChange: (events: string[]) => void
  multiple?: boolean
  allowCustom?: boolean
  label?: string
}) {
  const { active } = useConnection()
  const { data: catalog } = useQuery(schemaCatalogQuery(active.id))
  const [search, setSearch] = useState("")
  const inputId = useId()
  const events = useMemo(
    () =>
      Object.entries(catalog?.events ?? {}).map(([name, schema]) => ({
        name,
        note: schema.versions.at(-1)?.note ?? "",
      })),
    [catalog],
  )
  const needle = search.trim().toLowerCase()
  const matches = events.filter(
    ({ name, note }) =>
      needle.length === 0 ||
      name.toLowerCase().includes(needle) ||
      note.toLowerCase().includes(needle),
  )
  const toggle = (name: string) => {
    if (!multiple) {
      onChange(value.includes(name) ? [] : [name])
      return
    }
    onChange(value.includes(name) ? value.filter((event) => event !== name) : [...value, name])
  }
  const custom = search.trim()
  const canAddCustom =
    allowCustom && custom.length > 0 && !events.some(({ name }) => name === custom)
  return (
    <div className="flex flex-col gap-1" data-testid="event-picker">
      <label htmlFor={inputId} className="text-xs font-medium">
        {label}
      </label>
      <Input
        id={inputId}
        className="h-8 text-xs"
        placeholder="Search events"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      <ul
        className="flex max-h-44 flex-col overflow-auto rounded-md border"
        aria-label={`${label} list`}
      >
        {matches.map(({ name, note }) => {
          const selected = value.includes(name)
          return (
            <li key={name}>
              <button
                type="button"
                aria-pressed={selected}
                title={note}
                onClick={() => toggle(name)}
                className={cn(
                  "flex w-full flex-col px-2 py-1 text-left text-xs outline-none hover:bg-muted focus-visible:bg-muted",
                  selected && "bg-accent font-medium",
                )}
              >
                <span>{name}</span>
              </button>
            </li>
          )
        })}
        {matches.length === 0 && !canAddCustom ? (
          <li className="px-2 py-1 text-xs text-muted-foreground">No matching events</li>
        ) : null}
      </ul>
      {canAddCustom ? (
        <Button
          size="xs"
          variant="outline"
          className="self-start"
          onPress={() => {
            toggle(custom)
            setSearch("")
          }}
        >
          Use {custom}
        </Button>
      ) : null}
      {value.some((name) => !events.some((event) => event.name === name)) ? (
        <p className="text-xs text-muted-foreground">
          Selected:{" "}
          {value.filter((name) => !events.some((event) => event.name === name)).join(", ")}
        </p>
      ) : null}
    </div>
  )
}
