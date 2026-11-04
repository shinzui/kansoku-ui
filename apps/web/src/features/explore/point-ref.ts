/** `${tabId}:${seriesKey}:${bucket ?? "-"}`, encoded because hour buckets and values hold colons. */
export function encodePointRef(tabId: string, seriesKey: string, bucket: string | null): string {
  return `${tabId}:${encodeURIComponent(seriesKey)}:${bucket === null ? "-" : encodeURIComponent(bucket)}`
}

export function decodePointRef(
  ref: string,
): { tabId: string; seriesKey: string; bucket: string | null } | null {
  const [tabId, seriesKey, bucket] = ref.split(":")
  if (!tabId || seriesKey === undefined || bucket === undefined) return null
  return {
    tabId,
    seriesKey: decodeURIComponent(seriesKey),
    bucket: bucket === "-" ? null : decodeURIComponent(bucket),
  }
}
