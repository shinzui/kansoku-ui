import { MAX_RETENTION_OFFSETS } from "@kansoku-ui/api"
import { Badge } from "@kansoku-ui/ui/components/badge"
import { Button } from "@kansoku-ui/ui/components/button"
import { Input } from "@kansoku-ui/ui/components/input"
import { Switch } from "@kansoku-ui/ui/components/switch"
import { XIcon } from "lucide-react"
import { useMemo, useState } from "react"

import { DateRangeControl, FilterEditor, queryOfState, SimpleSelect } from "@/features/explore"
import { SaveAnalysisControl } from "@/features/insights/save-control"
import { RightSidebarContent } from "@/shell/right-sidebar"
import type { TabKindProps } from "@/shell/tabs/registry"

import { AnalysisResult, RunBar, useAnalysis } from "../analysis-result"
import { ChoiceToggle, Section } from "../controls"
import { GroupByFields } from "../funnel/funnel-builder"
import { addOffset, DEFAULT_OFFSETS, type RetentionState } from "./retention-state"

function OffsetsEditor({
  value,
  onChange,
}: {
  value: readonly number[]
  onChange: (offsets: number[]) => void
}) {
  const [draft, setDraft] = useState("")
  const full = value.length >= MAX_RETENTION_OFFSETS
  const add = () => {
    if (draft.trim() === "") return
    onChange(addOffset(value, Number(draft)))
    setDraft("")
  }
  return (
    <Section label="Offsets">
      <div className="flex flex-wrap gap-1" data-testid="offsets">
        {value.map((offset) => (
          <Badge key={offset} variant="secondary" className="gap-1">
            {offset}
            <button
              type="button"
              aria-label={`Remove offset ${offset}`}
              onClick={() => onChange(value.filter((other) => other !== offset))}
            >
              <XIcon className="size-3" />
            </button>
          </Badge>
        ))}
      </div>
      <div className="flex items-center gap-1">
        <Input
          aria-label="Add offset"
          className="h-7 text-xs"
          type="number"
          min={1}
          max={365}
          disabled={full}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault()
              add()
            }
          }}
        />
        <Button size="xs" variant="outline" isDisabled={full} onPress={add}>
          Add
        </Button>
        <Button size="xs" variant="ghost" onPress={() => onChange(DEFAULT_OFFSETS)}>
          Reset
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        {full
          ? `At most ${MAX_RETENTION_OFFSETS} offsets.`
          : "Days after the cohort day, 1 to 365. Offset 0 is always the cohort size."}
      </p>
    </Section>
  )
}

export function RetentionTab({ tab, update }: TabKindProps<RetentionState>) {
  const state = tab.state
  const query = useMemo(() => queryOfState(state), [state])
  const analysis = useAnalysis(query)
  const patch = (fields: Partial<RetentionState>) => {
    const next = { ...state, ...fields } as Record<string, unknown>
    for (const key of Object.keys(next)) {
      if (next[key] === undefined) delete next[key]
    }
    update(next as RetentionState)
  }
  const percent = state.percent !== false
  const options = useMemo(
    () => ({
      retentionValues: percent ? ("percent" as const) : ("count" as const),
      ariaDescription: "Offsets not yet observable are blank.",
      ...(state.curves ? { retentionCurves: state.curves } : {}),
      ...(state.trendOffset ? { retentionTrendOffset: state.trendOffset } : {}),
    }),
    [percent, state.curves, state.trendOffset],
  )
  const grouped = (state.groupBy?.length ?? 0) > 0
  const days = state.days ?? DEFAULT_OFFSETS
  const organizations = state.aggregate === "organizations"
  return (
    <>
      <RightSidebarContent>
        <div className="flex flex-col gap-4" data-testid="retention-builder">
          <DateRangeControl
            route="retention"
            value={{ from: state.from, to: state.to, timeGrain: "day" }}
            onChange={({ from, to }) => patch({ from, to })}
          />
          <OffsetsEditor
            value={state.days ?? DEFAULT_OFFSETS}
            onChange={(days) => patch({ days })}
          />
          <ChoiceToggle
            label="Mode"
            description
            value={state.mode ?? "on"}
            options={[
              { id: "on", label: "On the day", description: "Active on exactly cohort day + N." },
              {
                id: "on_or_after",
                label: "On or after",
                description: "Any activity from cohort day + N through the largest offset.",
              },
            ]}
            onChange={(mode) => patch({ mode })}
          />
          <ChoiceToggle
            label="Cohort basis"
            description
            value={state.cohort ?? "window"}
            options={[
              {
                id: "window",
                label: "First in range",
                description: "First matching activity inside the range.",
              },
              {
                id: "lifetime",
                label: "First in history",
                description:
                  "First activity over retained history; subjects first seen before the range are excluded.",
              },
            ]}
            onChange={(cohort) => patch({ cohort })}
          />
          <GroupByFields
            value={state.groupBy}
            selectedEvents={[]}
            onChange={(groupBy) => patch({ groupBy })}
          />
          <Section label="Filters">
            <FilterEditor
              value={state.filters}
              selectedEvents={[]}
              onChange={(filters) => patch({ filters })}
            />
          </Section>
          <Switch
            size="sm"
            className="text-xs"
            isSelected={state.includeBots === true}
            onChange={(includeBots) => patch({ includeBots })}
          >
            Include bots
          </Switch>
          <ChoiceToggle
            label="Aggregate"
            value={state.aggregate ?? "users"}
            options={[
              { id: "users", label: "Users" },
              { id: "organizations", label: "Organizations" },
            ]}
            onChange={(aggregate) =>
              patch(aggregate === "users" ? { aggregate, attribution: undefined } : { aggregate })
            }
          />
          {organizations ? (
            <Section label="Attribution">
              <SimpleSelect
                label="Attribution"
                value={state.attribution ?? "event"}
                options={[
                  { id: "event", label: "Event" },
                  { id: "user_organization", label: "User organization" },
                ]}
                onChange={(attribution) =>
                  patch({ attribution: attribution as RetentionState["attribution"] })
                }
              />
            </Section>
          ) : null}
          <RunBar
            problems={analysis.problems}
            isFetching={analysis.isFetching}
            onRun={analysis.run}
          />
        </div>
      </RightSidebarContent>
      <AnalysisResult
        tabId={tab.id}
        title="Retention"
        actions={<SaveAnalysisControl tab={tab} update={update} />}
        query={query}
        analysis={analysis}
        kind={state.kind}
        onKindChange={(kind) => patch({ kind })}
        options={options}
        caption={
          <div className="flex flex-wrap items-center gap-3">
            {grouped && state.kind === "retention-curves" ? (
              <ChoiceToggle
                label="Lines"
                value={state.curves ?? "segments"}
                options={[
                  { id: "cohorts", label: "Cohort days" },
                  { id: "segments", label: "Segments" },
                ]}
                onChange={(curves) => patch({ curves })}
              />
            ) : null}
            {grouped && state.kind === "retention-trend" ? (
              <Section label="Offset">
                <SimpleSelect
                  label="Offset"
                  value={String(state.trendOffset ?? days[0] ?? "")}
                  options={days.map((day) => ({ id: String(day), label: `Day ${day}` }))}
                  onChange={(id) => patch({ trendOffset: Number(id) })}
                />
              </Section>
            ) : null}
            <Switch
              size="sm"
              className="text-xs"
              isSelected={percent}
              onChange={(next) => patch({ percent: next })}
            >
              Show percentages
            </Switch>
            <p className="text-xs text-muted-foreground">Blank cells are not yet observable.</p>
          </div>
        }
      />
    </>
  )
}
