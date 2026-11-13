import type { EvidenceKind, UserProfile } from "@kansoku-ui/api"

const EVIDENCE_WORDS: Record<EvidenceKind, [singular: string, plural: string]> = {
  cookie: ["browser cookie", "browser cookies"],
  device: ["device ID", "device IDs"],
  fingerprint: ["fingerprint", "fingerprints"],
  email_hmac: ["email hash", "email hashes"],
  email_sha256: ["legacy email hash", "legacy email hashes"],
}

const EVIDENCE_ORDER: readonly EvidenceKind[] = [
  "cookie",
  "device",
  "email_hmac",
  "email_sha256",
  "fingerprint",
]

function listOf(parts: readonly string[]): string {
  if (parts.length <= 1) return parts.join("")
  return `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`
}

/** "Linked by 2 browser cookies, 1 device ID and 1 email hash"; zero kinds are left out. */
export function describeEvidence(evidence: UserProfile["evidence"]): string {
  const parts = EVIDENCE_ORDER.flatMap((kind) => {
    const count = evidence[kind] ?? 0
    if (count <= 0) return []
    const [one, many] = EVIDENCE_WORDS[kind]
    return [`${count} ${count === 1 ? one : many}`]
  })
  return parts.length === 0
    ? "No linked identifiers are retained for this user."
    : `Linked by ${listOf(parts)}.`
}

/** How many anonymous visitors kansoku resolved to this user, and what that means for the history. */
export function describeStitching(count: number): string {
  if (count === 0) return "No anonymous visitors are stitched to this user."
  const visitors = count === 1 ? "1 anonymous visitor" : `${count} anonymous visitors`
  return `${visitors} stitched to this user; their earlier events appear in the history.`
}

/** `user_id: 42, plan: pro` for a history row's declared properties. */
export function describeProperties(properties: Record<string, unknown>): string {
  return Object.entries(properties)
    .map(([key, value]) => `${key}: ${String(value)}`)
    .join(", ")
}
