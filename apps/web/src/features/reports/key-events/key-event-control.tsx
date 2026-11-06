import { KansokuError } from "@kansoku-ui/api"
import { ErrorState } from "@kansoku-ui/charts"
import { Badge } from "@kansoku-ui/ui/components/badge"
import { ToggleGroup, ToggleGroupItem } from "@kansoku-ui/ui/components/toggle-group"
import { Link } from "@tanstack/react-router"
import { FlagIcon, StarIcon } from "lucide-react"
import { useState } from "react"

import { useConnection } from "@/lib/connection"
import { links } from "@/lib/links"
import { useCreateDefinition, useDeleteDefinition, useUpdateDefinition } from "@/lib/queries"

import {
  type KeyEvent,
  keyEventDefinition,
  type KeyEventRole,
  MAX_KEY_EVENTS,
  parseKeyEvent,
  VISITOR_EVENT,
} from "./convention"
import { useKeyEvents } from "./use-key-events"

type Choice = KeyEventRole | "none"

export const ROLE_LABEL: Record<KeyEventRole, string> = {
  conversion: "Conversion",
  important: "Important",
}

export function RoleIcon({ role }: { role: KeyEventRole }) {
  return role === "conversion" ? (
    <FlagIcon aria-hidden className="size-3" />
  ) : (
    <StarIcon aria-hidden className="size-3" />
  )
}

/** "Conversion" or "Important" beside an event or the saved metric that marks it. */
export function KeyEventBadge({ keyEvent }: { keyEvent: KeyEvent | undefined }) {
  if (!keyEvent) return null
  return (
    <Badge variant="outline" data-testid="key-event-badge">
      <RoleIcon role={keyEvent.role} />
      {ROLE_LABEL[keyEvent.role]}
    </Badge>
  )
}

/** The "Key event" section of an event's page: mark it a conversion goal, important, or neither. */
export function KeyEventControl({ event }: { event: string }) {
  const { active } = useConnection()
  const { keyEvents, unparsed, byEvent, isPending: loading, error: listError } = useKeyEvents()
  const create = useCreateDefinition(active.id)
  const update = useUpdateDefinition(active.id)
  const remove = useDeleteDefinition(active.id)
  const [failure, setFailure] = useState<unknown>(null)
  const current = byEvent.get(event)
  const choice: Choice = current?.role ?? "none"
  const busy = create.isPending || update.isPending || remove.isPending
  const full = !current && keyEvents.length >= MAX_KEY_EVENTS
  const clashing = unparsed.filter((metric) => metric.definition.name.endsWith(`:${event}`))

  const choose = async (next: Choice) => {
    if (next === choice) return
    setFailure(null)
    try {
      if (next === "none") {
        if (current) await remove.mutateAsync(current.id)
      } else if (current) {
        await update.mutateAsync({
          id: current.id,
          definition: keyEventDefinition(next, event, current.description),
        })
      } else {
        await create.mutateAsync(keyEventDefinition(next, event, ""))
      }
    } catch (error) {
      setFailure(error)
    }
  }

  const headingId = "key-event-heading"
  return (
    <section
      className="flex flex-col gap-2"
      aria-labelledby={headingId}
      data-testid="key-event-control"
    >
      <h2 id={headingId} className="text-sm font-medium">
        Key event
      </h2>
      {event === VISITOR_EVENT ? (
        <p className="text-sm text-muted-foreground">
          {VISITOR_EVENT} cannot be a key event: every visitor views a page, so its rate is always
          100%.
        </p>
      ) : (
        <>
          <ToggleGroup
            aria-label="Key event"
            selectionMode="single"
            disallowEmptySelection
            size="sm"
            variant="outline"
            spacing={1}
            className="flex-wrap"
            isDisabled={busy || loading || listError !== null}
            selectedKeys={[choice]}
            onSelectionChange={(keys) => {
              const [next] = [...keys]
              if (next) void choose(next as Choice)
            }}
          >
            <ToggleGroupItem id="none" className="text-xs">
              Not a key event
            </ToggleGroupItem>
            <ToggleGroupItem id="conversion" className="text-xs" isDisabled={full}>
              <FlagIcon aria-hidden />
              Conversion goal
            </ToggleGroupItem>
            <ToggleGroupItem id="important" className="text-xs" isDisabled={full}>
              <StarIcon aria-hidden />
              Important
            </ToggleGroupItem>
          </ToggleGroup>
          <p className="text-xs text-muted-foreground">
            Conversion goals count toward Converted on the Reports page; important events are shown
            but not counted. A key event is a saved metric in this account.
          </p>
          {full ? (
            <p className="text-xs text-muted-foreground" data-testid="key-event-limit">
              This account already has {MAX_KEY_EVENTS} key events, the most the Reports page shows.
              Unmark one to mark this event.
            </p>
          ) : null}
          {current ? (
            <Link
              {...links.definition(current.id)}
              className="w-fit text-xs underline underline-offset-2"
            >
              Edit description
            </Link>
          ) : null}
          {clashing.map((metric) => (
            <p key={metric.id} className="text-xs text-muted-foreground">
              The saved metric{" "}
              <Link {...links.definition(metric.id)} className="underline underline-offset-2">
                {metric.definition.name}
              </Link>{" "}
              {parseKeyEvent(metric)
                ? "also marks this event; only the one shown above is used."
                : `is named like a key event but is not one: its definition is not the unique users of ${event} over the unique users of ${VISITOR_EVENT}.`}
            </p>
          ))}
        </>
      )}
      {listError ? <ErrorState error={listError} /> : null}
      {failure ? (
        <div className="flex flex-col gap-1" data-testid="key-event-error">
          <ErrorState error={failure} />
          {failure instanceof KansokuError && failure.code === "invalid_metric" ? (
            <p className="text-xs text-muted-foreground">
              A saved metric with this key event&apos;s name may already exist; see{" "}
              <Link {...links.savedMetrics()} className="underline underline-offset-2">
                saved metrics
              </Link>
              .
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}
