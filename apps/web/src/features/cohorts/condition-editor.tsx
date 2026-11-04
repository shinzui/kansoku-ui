import { Button } from "@kansoku-ui/ui/components/button"
import { Input } from "@kansoku-ui/ui/components/input"
import { XIcon } from "lucide-react"

import { ChoiceToggle, EventNameInput, Section } from "@/features/analyses/controls"
import { FilterEditor } from "@/features/explore"
import { FieldError } from "@/lib/form"

import type { ConditionValue } from "./cohort-schemas"

const CONDITION_NAMESPACES = ["builtin", "prop", "org"] as const
const DAY_PRESETS = [7, 30, 90, 365]

function numberOrNull(text: string): number | null {
  return text === "" ? null : Number(text)
}

export function ConditionEditor({
  index,
  value,
  onChange,
  onRemove,
  errors,
}: {
  index: number
  value: ConditionValue
  onChange: (value: ConditionValue) => void
  onRemove: () => void
  /** Field errors by the condition's field name. */
  errors: Partial<Record<keyof ConditionValue, readonly unknown[]>>
}) {
  return (
    <div className="flex flex-col gap-2 rounded-md border p-2" data-testid="condition">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium">Condition {index + 1}</span>
        <Button
          size="icon-xs"
          variant="ghost"
          aria-label={`Remove condition ${index + 1}`}
          onPress={onRemove}
        >
          <XIcon />
        </Button>
      </div>
      <ChoiceToggle
        label="Did or did not"
        value={value.mode}
        options={[
          { id: "did", label: "Did" },
          { id: "didNot", label: "Did not" },
        ]}
        onChange={(mode) => onChange({ ...value, mode })}
      />
      {value.mode === "didNot" ? (
        <p className="text-xs text-muted-foreground">The complete occurrence test is negated.</p>
      ) : null}
      <Section label="Event">
        <EventNameInput
          label={`Condition ${index + 1} event`}
          value={value.event}
          onChange={(event) => onChange({ ...value, event })}
        />
        <p className="text-xs text-muted-foreground">
          An unregistered name is allowed, but its property filters cannot be validated.
        </p>
        <FieldError errors={errors.event ?? []} />
      </Section>
      <Section label="Within days">
        <div className="flex items-center gap-1">
          <Input
            aria-label={`Condition ${index + 1} within days`}
            className="h-7 w-20 text-xs"
            type="number"
            min={1}
            max={365}
            value={Number.isNaN(value.withinDays) ? "" : value.withinDays}
            onChange={(event) => onChange({ ...value, withinDays: Number(event.target.value) })}
          />
          {DAY_PRESETS.map((days) => (
            <Button
              key={days}
              size="xs"
              variant="ghost"
              onPress={() => onChange({ ...value, withinDays: days })}
            >
              {days}
            </Button>
          ))}
        </div>
        <FieldError errors={errors.withinDays ?? []} />
      </Section>
      <details className="text-xs">
        <summary className="cursor-pointer">Occurrence bounds</summary>
        <div className="mt-1 flex flex-col gap-1">
          <p className="text-muted-foreground">
            No bounds means at least once; an upper bound alone includes zero.
          </p>
          <div className="grid grid-cols-2 gap-1">
            <Input
              aria-label={`Condition ${index + 1} at least`}
              className="h-7 text-xs"
              type="number"
              min={0}
              placeholder="At least"
              value={value.atLeast ?? ""}
              onChange={(event) =>
                onChange({ ...value, atLeast: numberOrNull(event.target.value) })
              }
            />
            <Input
              aria-label={`Condition ${index + 1} at most`}
              className="h-7 text-xs"
              type="number"
              min={0}
              placeholder="At most"
              value={value.atMost ?? ""}
              onChange={(event) => onChange({ ...value, atMost: numberOrNull(event.target.value) })}
            />
          </div>
          <FieldError errors={[...(errors.atLeast ?? []), ...(errors.atMost ?? [])]} />
        </div>
      </details>
      <Section label="Condition filters">
        <FilterEditor
          value={value.filters}
          selectedEvents={value.event ? [value.event] : []}
          allowedNamespaces={CONDITION_NAMESPACES}
          onChange={(filters) => onChange({ ...value, filters })}
        />
      </Section>
    </div>
  )
}
