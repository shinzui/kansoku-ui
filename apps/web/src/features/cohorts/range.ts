import { todayUtc } from "@kansoku-ui/api"

/** The default preview range: the last thirty days. */
export function defaultCohortRange(): { from: string; to: string } {
  const today = todayUtc()
  return { from: today.subtract({ days: 30 }).toString(), to: today.toString() }
}
