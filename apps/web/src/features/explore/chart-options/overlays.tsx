import type { TimeGrain } from "@kansoku-ui/api"
import { bucketGrain, reductionOf } from "@kansoku-ui/api"
import { type ChartBand, bucketOf, chartKind } from "@kansoku-ui/charts"
import { Button } from "@kansoku-ui/ui/components/button"
import { Input } from "@kansoku-ui/ui/components/input"
import { Label } from "@kansoku-ui/ui/components/label"
import { Switch } from "@kansoku-ui/ui/components/switch"
import { XIcon } from "lucide-react"
import { type ReactNode, useState } from "react"

import type { MetricTabState } from "../search"
import { SimpleSelect } from "../simple-select"
import type { ChartOptionArgs, ChartOptionSection } from "./types"

const MIN_WINDOW = 2
const MAX_WINDOW = 90
const MAX_LINES = 4
const MAX_BANDS = 4
export const MAX_NOTES = 12
const MAX_LABEL = 24
const MAX_NOTE = 60

/** A window that means something at each grain: a day, a week and four, a month, a quarter. */
const PRESETS: Record<TimeGrain, readonly number[]> = {
  hour: [24],
  day: [7, 28],
  week: [4],
  month: [3],
}

type Change = (state: MetricTabState) => void

function withoutKeys(state: MetricTabState, ...keys: (keyof MetricTabState)[]): MetricTabState {
  const next = { ...state } as Record<string, unknown>
  for (const key of keys) delete next[key]
  return next as MetricTabState
}

/** A field set once it has any value, and absent from the URL when it has none. */
function withList<Key extends "lines" | "bands" | "notes">(
  state: MetricTabState,
  key: Key,
  list: NonNullable<MetricTabState[Key]>,
): MetricTabState {
  return list.length === 0 ? withoutKeys(state, key) : ({ ...state, [key]: list } as MetricTabState)
}

function MovingAverage({ state, onChange }: { state: MetricTabState; onChange: Change }) {
  const [draft, setDraft] = useState(state.ma === undefined ? "" : String(state.ma))
  const [seen, setSeen] = useState(state.ma)
  if (seen !== state.ma) {
    // Cumulative turning it off, or a preset, changes what the field should say.
    setSeen(state.ma)
    setDraft(state.ma === undefined ? "" : String(state.ma))
  }
  const number = Number(draft)
  const invalid =
    draft.trim() !== "" && (!Number.isInteger(number) || number < MIN_WINDOW || number > MAX_WINDOW)
  const apply = (window: number) => onChange({ ...withoutKeys(state, "cum"), ma: window })
  return (
    <div className="flex flex-col gap-1">
      <Label className="text-xs" htmlFor="overlay-moving-average">
        Moving average
      </Label>
      <div className="flex items-center gap-1">
        <Input
          id="overlay-moving-average"
          className="h-8 w-20 text-xs"
          type="number"
          min={MIN_WINDOW}
          max={MAX_WINDOW}
          placeholder="Off"
          aria-invalid={invalid}
          value={draft}
          onChange={(event) => {
            const text = event.target.value
            setDraft(text)
            const next = Number(text)
            if (text.trim() === "") onChange(withoutKeys(state, "ma"))
            else if (Number.isInteger(next) && next >= MIN_WINDOW && next <= MAX_WINDOW) apply(next)
          }}
        />
        {PRESETS[bucketGrain(state.timeGrain) ?? "day"].map((window) => (
          <Button
            key={window}
            size="xs"
            variant={state.ma === window ? "secondary" : "ghost"}
            onPress={() => apply(window)}
          >
            {window}
          </Button>
        ))}
      </div>
      {invalid ? (
        <p role="alert" className="text-xs text-destructive">
          A window is {MIN_WINDOW} to {MAX_WINDOW} buckets.
        </p>
      ) : null}
    </div>
  )
}

function ListRow({
  label,
  muted,
  onRemove,
  children,
}: {
  label: string
  muted?: string
  onRemove: () => void
  children: ReactNode
}) {
  return (
    <li className="flex items-center justify-between gap-1 text-xs" data-testid="overlay-row">
      <span className={muted ? "text-muted-foreground" : undefined}>
        {children}
        {muted ? ` (${muted})` : ""}
      </span>
      <Button size="icon-xs" variant="ghost" aria-label={`Remove ${label}`} onPress={onRemove}>
        <XIcon />
      </Button>
    </li>
  )
}

function ReferenceLines({ state, onChange }: { state: MetricTabState; onChange: Change }) {
  const lines = state.lines ?? []
  const [value, setValue] = useState("")
  const [label, setLabel] = useState("")
  const number = Number(value)
  const ready = value.trim() !== "" && Number.isFinite(number) && lines.length < MAX_LINES
  return (
    <div className="flex flex-col gap-1" data-testid="overlay-lines">
      <span className="text-xs font-medium">Reference lines</span>
      <ul className="flex flex-col gap-1">
        {lines.map((line, index) => (
          <ListRow
            key={`${line.value}:${index}`}
            label={`line at ${line.value}`}
            onRemove={() =>
              onChange(
                withList(
                  state,
                  "lines",
                  lines.filter((_, position) => position !== index),
                ),
              )
            }
          >
            {line.value}
            {line.label ? ` · ${line.label}` : ""}
          </ListRow>
        ))}
      </ul>
      <div className="flex items-center gap-1">
        <Input
          aria-label="Line value"
          className="h-7 w-20 text-xs"
          type="number"
          placeholder="Value"
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
        <Input
          aria-label="Line label"
          className="h-7 min-w-0 flex-1 text-xs"
          maxLength={MAX_LABEL}
          placeholder="Label"
          value={label}
          onChange={(event) => setLabel(event.target.value)}
        />
        <Button
          size="xs"
          variant="outline"
          isDisabled={!ready}
          onPress={() => {
            const trimmed = label.trim()
            onChange({
              ...state,
              lines: [...lines, { value: number, ...(trimmed ? { label: trimmed } : {}) }],
            })
            setValue("")
            setLabel("")
          }}
        >
          Add line
        </Button>
      </div>
    </div>
  )
}

/** A reversed band is a mistake to explain, not a shape to draw. */
export function bandOf(
  axis: ChartBand["axis"],
  from: string,
  to: string,
  label: string,
): { band: ChartBand } | { problem: string } | null {
  if (from.trim() === "" || to.trim() === "") return null
  const named = label.trim() ? { label: label.trim() } : {}
  if (axis === "x") {
    if (from >= to) return { problem: "A date range ends after it starts." }
    return { band: { axis, from, to, ...named } }
  }
  const low = Number(from)
  const high = Number(to)
  if (!Number.isFinite(low) || !Number.isFinite(high)) return null
  if (low >= high) return { problem: "A value range's top is above its bottom." }
  return { band: { axis, from: low, to: high, ...named } }
}

function Bands({ state, onChange }: { state: MetricTabState; onChange: Change }) {
  const bands = state.bands ?? []
  const [axis, setAxis] = useState<ChartBand["axis"]>("x")
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")
  const [label, setLabel] = useState("")
  const parsed = bandOf(axis, from, to, label)
  const type = axis === "x" ? "date" : "number"
  const full = bands.length >= MAX_BANDS
  return (
    <div className="flex flex-col gap-1" data-testid="overlay-bands">
      <span className="text-xs font-medium">Bands</span>
      <ul className="flex flex-col gap-1">
        {bands.map((band, index) => (
          <ListRow
            key={`${band.from}:${band.to}:${index}`}
            label={`band ${band.from} to ${band.to}`}
            onRemove={() =>
              onChange(
                withList(
                  state,
                  "bands",
                  bands.filter((_, position) => position !== index),
                ),
              )
            }
          >
            {band.from} – {band.to}
            {band.label ? ` · ${band.label}` : ""}
          </ListRow>
        ))}
      </ul>
      <SimpleSelect
        label="Band kind"
        value={axis}
        options={[
          { id: "x", label: "Date range" },
          { id: "y", label: "Value range" },
        ]}
        onChange={(id) => {
          setAxis(id as ChartBand["axis"])
          setFrom("")
          setTo("")
        }}
      />
      <div className="flex items-center gap-1">
        <Input
          aria-label="Band start"
          className="h-7 min-w-0 flex-1 text-xs"
          type={type}
          value={from}
          onChange={(event) => setFrom(event.target.value)}
        />
        <Input
          aria-label="Band end"
          className="h-7 min-w-0 flex-1 text-xs"
          type={type}
          value={to}
          onChange={(event) => setTo(event.target.value)}
        />
      </div>
      <div className="flex items-center gap-1">
        <Input
          aria-label="Band label"
          className="h-7 min-w-0 flex-1 text-xs"
          maxLength={MAX_LABEL}
          placeholder="Label"
          value={label}
          onChange={(event) => setLabel(event.target.value)}
        />
        <Button
          size="xs"
          variant="outline"
          isDisabled={full || !parsed || "problem" in parsed}
          onPress={() => {
            if (!parsed || "problem" in parsed) return
            onChange({ ...state, bands: [...bands, parsed.band] })
            setFrom("")
            setTo("")
            setLabel("")
          }}
        >
          Add band
        </Button>
      </div>
      {parsed && "problem" in parsed ? (
        <p role="alert" className="text-xs text-destructive" data-testid="band-refused">
          {parsed.problem}
        </p>
      ) : null}
    </div>
  )
}

function Notes({
  state,
  result,
  onChange,
}: Pick<ChartOptionArgs, "result" | "state"> & { onChange: Change }) {
  const notes = state.notes ?? []
  const [at, setAt] = useState("")
  const [text, setText] = useState("")
  const buckets = [
    ...new Set(result.points.flatMap((point) => (point.bucket === null ? [] : [point.bucket]))),
  ]
  const ready = at !== "" && text.trim() !== "" && notes.length < MAX_NOTES
  return (
    <div className="flex flex-col gap-1" data-testid="overlay-notes">
      <span className="text-xs font-medium">Notes</span>
      <ul className="flex flex-col gap-1">
        {notes.map((note, index) => (
          <ListRow
            key={`${note.at}:${index}`}
            label={`note on ${note.at}`}
            {...(bucketOf(note.at, bucketGrain(state.timeGrain), buckets) === null
              ? { muted: "outside the range" }
              : {})}
            onRemove={() =>
              onChange(
                withList(
                  state,
                  "notes",
                  notes.filter((_, position) => position !== index),
                ),
              )
            }
          >
            {note.at} · {note.text}
          </ListRow>
        ))}
      </ul>
      <div className="flex items-center gap-1">
        <Input
          aria-label="Note date"
          className="h-7 w-32 text-xs"
          type="date"
          value={at}
          onChange={(event) => setAt(event.target.value)}
        />
        <Input
          aria-label="Note text"
          className="h-7 min-w-0 flex-1 text-xs"
          maxLength={MAX_NOTE}
          placeholder="Note"
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <Button
          size="xs"
          variant="outline"
          isDisabled={!ready}
          onPress={() => {
            onChange({ ...state, notes: [...notes, { at, text: text.trim() }] })
            setAt("")
            setText("")
          }}
        >
          Add note
        </Button>
      </div>
    </div>
  )
}

export const overlaysSection: ChartOptionSection = {
  id: "overlays",
  title: "Overlays",
  applies: ({ kind, result }) =>
    chartKind(kind).overlays === true && result.points.some((point) => point.bucket !== null),
  Component: ({ state, query, result, onChange }) => (
    <div className="flex flex-col gap-3">
      <MovingAverage state={state} onChange={onChange} />
      {reductionOf(query) === "sum" ? (
        <Switch
          size="sm"
          className="text-xs"
          isSelected={state.cum === true}
          onChange={(cum) =>
            onChange(cum ? { ...withoutKeys(state, "ma"), cum } : withoutKeys(state, "cum"))
          }
        >
          Cumulative total
        </Switch>
      ) : null}
      <ReferenceLines state={state} onChange={onChange} />
      <Bands state={state} onChange={onChange} />
      <Notes state={state} result={result} onChange={onChange} />
    </div>
  ),
}
