const uniqueUsers = (name: string, event: string) => ({
  name,
  eventNames: [event],
  aggregation: "unique_count",
  aggregationProperty: null,
  filters: [] as string[],
  groupBy: [],
  timeGrain: null,
})

/** The saved ratio a key event is (ADR-10), written as another client would. */
export function keyEventDefinition(
  role: "conversion" | "important",
  event: string,
  description = "",
) {
  const name = `key:${role}:${event}`
  return {
    name,
    description: description === "" ? null : description,
    numerator: uniqueUsers(`${name} numerator`, event),
    denominator: uniqueUsers(`${name} denominator`, "page_view"),
  }
}
