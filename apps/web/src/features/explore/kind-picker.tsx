import { type ChartKind, FAMILY_ORDER, kindFamily, kindLabel } from "@kansoku-ui/charts"
import { ToggleGroup, ToggleGroupItem } from "@kansoku-ui/ui/components/toggle-group"
import { useMemo } from "react"

/** The kinds an answer can draw, by family and then in the order `supportedKinds` returned. */
export function KindPicker({
  kinds,
  value,
  onChange,
}: {
  kinds: readonly ChartKind[]
  value: ChartKind
  onChange: (kind: ChartKind) => void
}) {
  const ordered = useMemo(
    () =>
      kinds
        .map((kind, index) => ({ kind, index, family: FAMILY_ORDER.indexOf(kindFamily(kind)) }))
        .toSorted((left, right) => left.family - right.family || left.index - right.index)
        .map((entry) => entry.kind),
    [kinds],
  )
  return (
    <ToggleGroup
      aria-label="Chart kind"
      selectionMode="single"
      disallowEmptySelection
      size="sm"
      variant="outline"
      spacing={1}
      className="flex-wrap"
      selectedKeys={[value]}
      onSelectionChange={(keys) => {
        const [next] = [...keys]
        if (next) onChange(next as ChartKind)
      }}
    >
      {ordered.map((kind) => (
        <ToggleGroupItem key={kind} id={kind} className="text-xs" data-family={kindFamily(kind)}>
          {kindLabel(kind)}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
