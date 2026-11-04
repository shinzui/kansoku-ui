import { Button } from "@kansoku-ui/ui/components/button"
import { Input } from "@kansoku-ui/ui/components/input"
import { ToggleGroup, ToggleGroupItem } from "@kansoku-ui/ui/components/toggle-group"
import { useQuery } from "@tanstack/react-query"
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, XIcon } from "lucide-react"
import { useId, useMemo } from "react"

import { SimpleSelect } from "@/features/explore"
import { useConnection } from "@/lib/connection"
import { schemaCatalogQuery } from "@/lib/queries"

export function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-medium">{label}</span>
      {children}
    </div>
  )
}

export function ChoiceToggle<Value extends string>({
  label,
  value,
  options,
  onChange,
  description,
}: {
  label: string
  value: Value
  options: readonly { id: Value; label: string; description?: string }[]
  onChange: (value: Value) => void
  description?: boolean
}) {
  const selected = options.find((option) => option.id === value)
  return (
    <Section label={label}>
      <ToggleGroup
        aria-label={label}
        selectionMode="single"
        disallowEmptySelection
        size="sm"
        variant="outline"
        spacing={1}
        className="flex-wrap"
        selectedKeys={[value]}
        onSelectionChange={(keys) => {
          const [next] = [...keys]
          if (next) onChange(next as Value)
        }}
      >
        {options.map((option) => (
          <ToggleGroupItem key={option.id} id={option.id} className="text-xs">
            {option.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {description && selected?.description ? (
        <p className="text-xs text-muted-foreground" data-testid={`${label}-description`}>
          {selected.description}
        </p>
      ) : null}
    </Section>
  )
}

/** Free text with the catalog's events suggested: event names need not be registered. */
export function EventNameInput({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (name: string) => void
}) {
  const { active } = useConnection()
  const { data: catalog } = useQuery(schemaCatalogQuery(active.id))
  const listId = useId()
  const names = useMemo(() => Object.keys(catalog?.events ?? {}), [catalog])
  return (
    <>
      <Input
        aria-label={label}
        className="h-7 text-xs"
        list={listId}
        value={value}
        placeholder="Event name"
        onChange={(event) => onChange(event.target.value.trim())}
      />
      <datalist id={listId}>
        {names.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
    </>
  )
}

const NOTHING_BLOCKED: readonly string[] = []

/** An ordered list of event names; order is meaning for funnel steps. */
export function EventList({
  label,
  itemLabel,
  values,
  onChange,
  maximum,
  ordered = false,
  blocked = NOTHING_BLOCKED,
}: {
  label: string
  itemLabel: string
  values: readonly string[]
  onChange: (values: string[]) => void
  maximum: number
  ordered?: boolean
  blocked?: readonly string[]
}) {
  const move = (index: number, by: number) => {
    const next = [...values]
    const [moved] = next.splice(index, 1)
    if (moved !== undefined) next.splice(index + by, 0, moved)
    onChange(next)
  }
  return (
    <Section label={label}>
      {values.map((value, index) => (
        // Two rows may hold the same event: a repeated funnel step is a separate step.
        // oxlint-disable-next-line react/no-array-index-key
        <div key={index} className="flex items-center gap-1" data-testid={`${itemLabel}-row`}>
          {ordered ? <span className="w-4 text-xs text-muted-foreground">{index + 1}</span> : null}
          <div className="min-w-0 flex-1">
            <EventNameInput
              label={`${itemLabel} ${index + 1}`}
              value={value}
              onChange={(name) => onChange(values.map((old, at) => (at === index ? name : old)))}
            />
          </div>
          {ordered ? (
            <>
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={`Move ${itemLabel} ${index + 1} up`}
                isDisabled={index === 0}
                onPress={() => move(index, -1)}
              >
                <ArrowUpIcon />
              </Button>
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={`Move ${itemLabel} ${index + 1} down`}
                isDisabled={index === values.length - 1}
                onPress={() => move(index, 1)}
              >
                <ArrowDownIcon />
              </Button>
            </>
          ) : null}
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label={`Remove ${itemLabel} ${index + 1}`}
            onPress={() => onChange(values.filter((_, at) => at !== index))}
          >
            <XIcon />
          </Button>
        </div>
      ))}
      {values.some((value) => blocked.includes(value)) ? (
        <p role="alert" className="text-xs text-destructive">
          An excluded event cannot also be a step.
        </p>
      ) : null}
      <Button
        size="xs"
        variant="outline"
        className="self-start"
        isDisabled={values.length >= maximum}
        onPress={() => onChange([...values, ""])}
      >
        <PlusIcon /> Add {itemLabel}
      </Button>
    </Section>
  )
}

const WINDOW_SPANS: readonly { id: string; label: string; seconds: number | null }[] = [
  { id: "range", label: "Range length", seconds: null },
  { id: "1h", label: "1 hour", seconds: 3600 },
  { id: "1d", label: "1 day", seconds: 86_400 },
  { id: "7d", label: "7 days", seconds: 604_800 },
  { id: "30d", label: "30 days", seconds: 2_592_000 },
  { id: "90d", label: "90 days", seconds: 7_776_000 },
]

/** A window in seconds, with friendly spans that write the seconds. */
export function WindowField({
  value,
  onChange,
}: {
  value: number | undefined
  onChange: (seconds: number | undefined) => void
}) {
  const span = WINDOW_SPANS.find((candidate) => (candidate.seconds ?? undefined) === value)
  return (
    <Section label="Window">
      <div className="grid grid-cols-2 gap-1">
        <SimpleSelect
          label="Window span"
          value={span?.id ?? "custom"}
          options={[
            ...WINDOW_SPANS.map(({ id, label }) => ({ id, label })),
            ...(span ? [] : [{ id: "custom", label: "Custom" }]),
          ]}
          onChange={(id) =>
            onChange(WINDOW_SPANS.find((candidate) => candidate.id === id)?.seconds ?? undefined)
          }
        />
        <Input
          aria-label="Window seconds"
          className="h-8 text-xs"
          type="number"
          min={1}
          max={7_776_000}
          placeholder="seconds"
          value={value ?? ""}
          onChange={(event) =>
            onChange(event.target.value === "" ? undefined : Number(event.target.value))
          }
        />
      </div>
    </Section>
  )
}

export function NumberField({
  label,
  value,
  fallback,
  minimum,
  maximum,
  onChange,
  hint,
}: {
  label: string
  value: number | undefined
  fallback: number
  minimum: number
  maximum: number
  onChange: (value: number) => void
  hint?: string
}) {
  return (
    <Section label={label}>
      <Input
        aria-label={label}
        className="h-8 text-xs"
        type="number"
        min={minimum}
        max={maximum}
        value={value ?? fallback}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </Section>
  )
}
