import type { MetricResult } from "@kansoku-ui/api"

import { groupKeysOf, keyLabel } from "../group-keys"

function field(value: string | number | null): string {
  if (value === null) return ""
  const text = String(value)
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

/**
 * One row per point: `bucket`, each group key, `value`, RFC 4180 quoting. Both null and "" are empty
 * fields, as CSV has no way to tell them apart; a table or JSON keeps the distinction.
 */
export function toCsv(result: MetricResult): string {
  const keys = groupKeysOf(result)
  const lines = [
    ["bucket", ...keys.map(keyLabel), "value"].map(field).join(","),
    ...result.points.map((point) =>
      [point.bucket, ...keys.map((key) => point.group[key] ?? null), point.value]
        .map(field)
        .join(","),
    ),
  ]
  return `${lines.join("\r\n")}\r\n`
}
