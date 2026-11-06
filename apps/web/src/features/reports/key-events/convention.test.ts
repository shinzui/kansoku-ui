import { customDefinition, type CustomDefinition, type SavedMetric } from "@kansoku-ui/api"
import { describe, expect, it } from "vitest"

import { keyEventDefinition, keyEventName, keyEventsOf, parseKeyEvent } from "./convention"

const saved = (definition: CustomDefinition, id = "m1"): SavedMetric => ({
  id,
  definition,
  createdAt: "2026-11-06T00:00:00Z",
  updatedAt: "2026-11-06T00:00:00Z",
})

describe("the key-event convention", () => {
  it("names a key event by its role and event", () => {
    expect(keyEventName("conversion", "user_registered")).toBe("key:conversion:user_registered")
    expect(keyEventName("important", "feature_used")).toBe("key:important:feature_used")
  })

  it("builds a valid saved ratio of unique users over page viewers", () => {
    const definition = keyEventDefinition("conversion", "user_registered", "")
    expect(customDefinition.safeParse(definition).success).toBe(true)
    expect(definition).toEqual({
      name: "key:conversion:user_registered",
      description: null,
      numerator: {
        name: "key:conversion:user_registered numerator",
        eventNames: ["user_registered"],
        aggregation: "unique_count",
        aggregationProperty: null,
        filters: [],
        groupBy: [],
        timeGrain: null,
      },
      denominator: {
        name: "key:conversion:user_registered denominator",
        eventNames: ["page_view"],
        aggregation: "unique_count",
        aggregationProperty: null,
        filters: [],
        groupBy: [],
        timeGrain: null,
      },
    })
  })

  it("parses what it builds", () => {
    const definition = keyEventDefinition("important", "feature_used", "Weekly engagement")
    expect(parseKeyEvent(saved(definition))).toEqual({
      id: "m1",
      event: "feature_used",
      role: "important",
      description: "Weekly engagement",
      metricName: "key:important:feature_used",
    })
  })

  it("keeps colons in the event name", () => {
    const definition = keyEventDefinition("conversion", "checkout:done", "")
    expect(parseKeyEvent(saved(definition))?.event).toBe("checkout:done")
  })

  const base = keyEventDefinition("conversion", "user_registered", "")
  const rejections: [string, CustomDefinition][] = [
    ["a wrong prefix", { ...base, name: "goal:conversion:user_registered" }],
    ["a wrong role", { ...base, name: "key:goal:user_registered" }],
    [
      "extra filters",
      { ...base, numerator: { ...base.numerator, filters: ["device_class:eq:mobile"] } },
    ],
    [
      "a wrong denominator",
      { ...base, denominator: { ...base.denominator, eventNames: ["session_start"] } },
    ],
    [
      "a numerator of another event",
      { ...base, numerator: { ...base.numerator, eventNames: ["feature_used"] } },
    ],
    ["a counted numerator", { ...base, numerator: { ...base.numerator, aggregation: "count" } }],
    ["a simple definition", { ...base.numerator, name: "key:conversion:user_registered" }],
    ["page_view itself", keyEventDefinition("conversion", "page_view", "")],
  ]
  it.each(rejections)("rejects %s", (_, definition) => {
    expect(parseKeyEvent(saved(definition))).toBeNull()
  })

  it("sorts goals first, then by event, and lists prefixed metrics that do not parse", () => {
    const { keyEvents, unparsed } = keyEventsOf([
      saved(keyEventDefinition("important", "feature_used", ""), "a"),
      saved(keyEventDefinition("conversion", "user_registered", ""), "b"),
      saved(keyEventDefinition("conversion", "payment_completed", ""), "c"),
      saved({ ...base.numerator, name: "key:conversion:x" }, "d"),
      saved({ ...base.numerator, name: "signups" }, "e"),
    ])
    expect(keyEvents.map((keyEvent) => keyEvent.metricName)).toEqual([
      "key:conversion:payment_completed",
      "key:conversion:user_registered",
      "key:important:feature_used",
    ])
    expect(unparsed.map((metric) => metric.id)).toEqual(["d"])
  })

  it("keeps one key event per event when two metrics mark it", () => {
    const { keyEvents, unparsed } = keyEventsOf([
      saved(keyEventDefinition("important", "user_registered", ""), "a"),
      saved(keyEventDefinition("conversion", "user_registered", ""), "b"),
    ])
    expect(keyEvents.map((keyEvent) => keyEvent.id)).toEqual(["b"])
    expect(unparsed.map((metric) => metric.id)).toEqual(["a"])
  })
})
