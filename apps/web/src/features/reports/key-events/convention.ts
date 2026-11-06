import {
  isRatioDefinition,
  type MetricDefinition,
  type RatioMetric,
  type SavedMetric,
} from "@kansoku-ui/api"

/** A conversion goal counts toward "Converted"; an important event is shown but not counted. */
export type KeyEventRole = "conversion" | "important"

export const KEY_EVENT_ROLES: readonly KeyEventRole[] = ["conversion", "important"]

/** An event marked as a key event, read back from the saved metric that records it. */
export interface KeyEvent {
  /** The saved metric's id. */
  id: string
  event: string
  role: KeyEventRole
  description: string
  /** `key:<role>:<event>`, the saved metric's name, which `/metrics/custom?metric=` runs. */
  metricName: string
}

/** Each tile costs three queries; eight keeps the strip readable (ADR-8's spirit). */
export const MAX_KEY_EVENTS = 8

/** The prefix every key event's saved metric starts with. */
export const KEY_EVENT_PREFIX = "key:"

/** The denominator of every key event: the people who viewed a page, the period's visitors. */
export const VISITOR_EVENT = "page_view"

const NAME = /^key:(conversion|important):(.+)$/

export function keyEventName(role: KeyEventRole, event: string): string {
  return `${KEY_EVENT_PREFIX}${role}:${event}`
}

function uniqueUsersOf(name: string, event: string): MetricDefinition {
  return {
    name,
    eventNames: [event],
    aggregation: "unique_count",
    aggregationProperty: null,
    filters: [],
    groupBy: [],
    timeGrain: null,
  }
}

/** Unique users who did `event` over unique users who viewed a page, as one saved ratio. */
export function keyEventDefinition(
  role: KeyEventRole,
  event: string,
  description: string,
): RatioMetric {
  const name = keyEventName(role, event)
  return {
    name,
    description: description === "" ? null : description,
    numerator: uniqueUsersOf(`${name} numerator`, event),
    denominator: uniqueUsersOf(`${name} denominator`, VISITOR_EVENT),
  }
}

function isUniqueUsersOf(part: MetricDefinition, event: string): boolean {
  return (
    part.aggregation === "unique_count" &&
    part.eventNames.length === 1 &&
    part.eventNames[0] === event &&
    !part.aggregationProperty &&
    part.filters.length === 0 &&
    part.groupBy.length === 0 &&
    !part.timeGrain
  )
}

/**
 * The key event a saved metric records, or null. Strict: the name, the ratio shape and both sides
 * must be exactly what `keyEventDefinition` writes, so a hand-edited metric is never read as one.
 */
export function parseKeyEvent(saved: SavedMetric): KeyEvent | null {
  const definition = saved.definition
  const match = NAME.exec(definition.name)
  if (!match || !isRatioDefinition(definition)) return null
  const role = match[1] as KeyEventRole
  const event = match[2] as string
  if (event === VISITOR_EVENT) return null
  if (!isUniqueUsersOf(definition.numerator, event)) return null
  if (!isUniqueUsersOf(definition.denominator, VISITOR_EVENT)) return null
  return {
    id: saved.id,
    event,
    role,
    description: definition.description ?? "",
    metricName: definition.name,
  }
}

/** Whether a saved metric claims to be a key event by its name, parsed or not. */
export function hasKeyEventName(saved: SavedMetric): boolean {
  return saved.definition.name.startsWith(KEY_EVENT_PREFIX)
}

/** Conversion goals first, then by event name. */
export function compareKeyEvents(left: KeyEvent, right: KeyEvent): number {
  if (left.role !== right.role) return left.role === "conversion" ? -1 : 1
  return left.event.localeCompare(right.event)
}

/**
 * The key events among saved metrics, sorted, and the ones that use the `key:` prefix but are not
 * key events (so a screen can say why they produce no tile). When two metrics mark the same event,
 * the first in sort order wins and the other is listed as unparsed.
 */
export function keyEventsOf(saved: readonly SavedMetric[]): {
  keyEvents: KeyEvent[]
  unparsed: SavedMetric[]
} {
  const parsed: KeyEvent[] = []
  const unparsed: SavedMetric[] = []
  for (const metric of saved) {
    const keyEvent = parseKeyEvent(metric)
    if (keyEvent) parsed.push(keyEvent)
    else if (hasKeyEventName(metric)) unparsed.push(metric)
  }
  parsed.sort(compareKeyEvents)
  const seen = new Set<string>()
  const keyEvents: KeyEvent[] = []
  for (const keyEvent of parsed) {
    if (seen.has(keyEvent.event)) {
      const duplicate = saved.find((metric) => metric.id === keyEvent.id)
      if (duplicate) unparsed.push(duplicate)
      continue
    }
    seen.add(keyEvent.event)
    keyEvents.push(keyEvent)
  }
  return { keyEvents, unparsed }
}
