import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@kansoku-ui/ui/components/select"
import { cn } from "cn"

export interface SelectOption {
  id: string
  label: string
  disabled?: boolean
  group?: string
}

/** A labelled single-choice list, grouped when its options name groups. */
export function SimpleSelect({
  label,
  value,
  options,
  onChange,
  placeholder,
  className,
  isDisabled,
  testId,
}: {
  label: string
  value: string | null
  options: readonly SelectOption[]
  onChange: (id: string) => void
  placeholder?: string
  className?: string
  isDisabled?: boolean
  testId?: string
}) {
  const groups = [...new Set(options.map((option) => option.group))]
  const disabledKeys = options.filter((option) => option.disabled).map((option) => option.id)
  const item = (option: SelectOption) => (
    <SelectItem key={option.id} id={option.id} textValue={option.label}>
      {option.label}
    </SelectItem>
  )
  return (
    <Select
      aria-label={label}
      value={value}
      onChange={(next) => {
        if (next !== null) onChange(String(next))
      }}
      disabledKeys={disabledKeys}
      {...(placeholder ? { placeholder } : {})}
      {...(isDisabled ? { isDisabled } : {})}
      {...(testId ? { "data-testid": testId } : {})}
      className={cn("w-full", className)}
    >
      <SelectTrigger size="sm" className="w-full min-w-0 text-xs">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {groups.length === 1 && groups[0] === undefined
          ? options.map(item)
          : groups.map((group) => (
              <SelectGroup key={group ?? "other"}>
                <SelectLabel>{group}</SelectLabel>
                {options.filter((option) => option.group === group).map(item)}
              </SelectGroup>
            ))}
      </SelectContent>
    </Select>
  )
}
