import { MAX_PATH_EVENTS, MAX_PATH_STEPS, MAX_PATH_TOP } from "@kansoku-ui/api"
import { Input } from "@kansoku-ui/ui/components/input"
import { Switch } from "@kansoku-ui/ui/components/switch"
import { useMemo } from "react"

import { DateRangeControl, FilterEditor, queryOfState } from "@/features/explore"
import { RightSidebarContent } from "@/shell/right-sidebar"
import type { TabKindProps } from "@/shell/tabs/registry"

import { AnalysisResult, RunBar, useAnalysis } from "../analysis-result"
import {
  ChoiceToggle,
  EventList,
  EventNameInput,
  NumberField,
  Section,
  WindowField,
} from "../controls"
import { type PathsState, withDirection } from "./paths-state"

export function PathsTab({ tab, update }: TabKindProps<PathsState>) {
  const state = tab.state
  const query = useMemo(() => queryOfState(state), [state])
  const analysis = useAnalysis(query)
  const patch = (fields: Partial<PathsState>) => {
    const next = { ...state, ...fields } as Record<string, unknown>
    for (const key of Object.keys(next)) {
      if (next[key] === undefined) delete next[key]
    }
    update(next as PathsState)
  }
  const pages = state.by === "route"
  const backward = state.end !== undefined
  const anchor = state.start ?? state.end ?? ""
  const entryMode = pages && state.start === undefined && state.end === undefined
  const setAnchor = (value: string) => {
    const { start: _start, end: _end, ...rest } = state
    const name = value.length > 0 ? value : undefined
    update({ ...rest, ...(name ? (backward ? { end: name } : { start: name }) : {}) } as PathsState)
  }
  const options = useMemo(() => ({ flowBackward: backward }), [backward])
  const scope = useMemo(() => (pages ? ["page_view"] : (state.events ?? [])), [pages, state.events])
  return (
    <>
      <RightSidebarContent>
        <div className="flex flex-col gap-4" data-testid="paths-builder">
          <DateRangeControl
            route="paths"
            value={{ from: state.from, to: state.to }}
            onChange={({ from, to }) => patch({ from, to })}
          />
          <ChoiceToggle
            label="Paths through"
            value={pages ? "route" : "event"}
            options={[
              { id: "event", label: "Events" },
              { id: "route", label: "Pages" },
            ]}
            onChange={(by) => {
              const {
                start: _start,
                end: _end,
                events: _events,
                exclude: _exclude,
                ...rest
              } = state
              const next = { ...rest } as PathsState
              if (by === "route") next.by = "route"
              else delete next.by
              update(next)
            }}
          />
          <ChoiceToggle
            label="Direction"
            value={backward ? "backward" : "forward"}
            options={[
              { id: "forward", label: "After the anchor" },
              { id: "backward", label: "Before the anchor" },
            ]}
            onChange={(direction) => {
              // With no anchor yet, there is no value to move: remember the direction in `end`.
              if (anchor === "") {
                const { start: _start, end: _end, ...rest } = state
                update((direction === "backward" ? { ...rest, end: "" } : rest) as PathsState)
              } else {
                update(withDirection(state, direction))
              }
            }}
          />
          {pages ? (
            <Switch
              size="sm"
              className="text-xs"
              isSelected={entryMode}
              onChange={(entry) => {
                if (entry) setAnchor("")
                else setAnchor("/")
              }}
            >
              Entry pages (no anchor)
            </Switch>
          ) : null}
          {entryMode ? null : (
            <Section label="Anchor">
              {pages ? (
                <Input
                  aria-label="Anchor page"
                  className="h-8 text-xs"
                  placeholder="/pricing"
                  value={anchor}
                  onChange={(event) => setAnchor(event.target.value)}
                />
              ) : (
                <EventNameInput label="Anchor event" value={anchor} onChange={setAnchor} />
              )}
            </Section>
          )}
          <NumberField
            label="Steps"
            value={state.steps}
            fallback={5}
            minimum={1}
            maximum={MAX_PATH_STEPS}
            onChange={(steps) => patch({ steps })}
          />
          <NumberField
            label="Top"
            value={state.top}
            fallback={10}
            minimum={1}
            maximum={MAX_PATH_TOP}
            hint="The remainder folds into (other)."
            onChange={(top) => patch({ top })}
          />
          <WindowField value={state.window} onChange={(window) => patch({ window })} />
          {pages ? null : (
            <>
              <EventList
                label="Only these events"
                itemLabel="allowed event"
                values={state.events ?? []}
                maximum={MAX_PATH_EVENTS}
                onChange={(events) => patch({ events: events.length > 0 ? events : undefined })}
              />
              <EventList
                label="Never these events"
                itemLabel="denied event"
                values={state.exclude ?? []}
                maximum={MAX_PATH_EVENTS}
                onChange={(exclude) => patch({ exclude: exclude.length > 0 ? exclude : undefined })}
              />
            </>
          )}
          <Section label="Filters">
            <FilterEditor
              value={state.filters}
              selectedEvents={scope}
              onChange={(filters) => patch({ filters })}
            />
          </Section>
          <RunBar
            problems={analysis.problems}
            isFetching={analysis.isFetching}
            onRun={analysis.run}
          />
        </div>
      </RightSidebarContent>
      <AnalysisResult
        tabId={tab.id}
        title={pages ? "Page flow" : "Event paths"}
        query={query}
        analysis={analysis}
        kind={state.kind}
        onKindChange={(kind) => patch({ kind })}
        options={options}
        caption={
          <p className="text-xs text-muted-foreground">
            (end) means no further observed event in the range and window; (other) folds the
            remaining transitions of a step.
          </p>
        }
      />
    </>
  )
}
