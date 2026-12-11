import { cn } from "cn"
import { useState } from "react"

/**
 * Two characters that tell IDs apart: the trailing two of a numbered ID (`user-042` → `42`, since
 * its prefix is shared), the leading two otherwise (`alice` → `AL`).
 */
export function monogramOf(userId: string): string {
  const letters = userId.replaceAll(/[^\p{L}\p{N}]/gu, "")
  if (letters.length === 0) return "?"
  const tail = letters.slice(-2)
  return (/^\d+$/.test(tail) ? tail : letters.slice(0, 2)).toUpperCase()
}

/** A stable hue for an ID (FNV-1a), so a user keeps one colour across pages. */
export function hueOf(userId: string): number {
  let hash = 0x81_1c_9d_c5
  for (const char of userId) {
    hash ^= char.codePointAt(0) ?? 0
    hash = Math.imul(hash, 0x01_00_01_93) >>> 0
  }
  return hash % 360
}

/** Up to two initials of a display name, or the handle's first two letters. */
export function initialsOf(displayName: string, handle: string): string {
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => [...word][0]?.toUpperCase() ?? "")
    .join("")
  return initials || handle.slice(0, 2).toUpperCase()
}

/** What the directory says about the user, when it knows them (ADR-17). */
interface AvatarPerson {
  principalId: string
  displayName: string
  handle: string
  avatar: "none" | "present"
}

/**
 * A monogram on a tinted disc; decorative, since the ID is always written beside it. For a
 * directory person it shows their avatar through this server's proxy, or their initials; the
 * monogram stays the fallback when the image cannot load.
 */
export function UserAvatar({
  userId,
  size = "sm",
  person,
}: {
  userId: string
  size?: "sm" | "lg"
  person?: AvatarPerson
}) {
  const [failed, setFailed] = useState(false)
  const hue = hueOf(userId)
  if (person?.avatar === "present" && !failed) {
    return (
      <img
        aria-hidden="true"
        alt=""
        data-testid="user-avatar"
        src={`/api/meibo/avatar/${encodeURIComponent(person.principalId)}`}
        loading="lazy"
        onError={() => setFailed(true)}
        className={cn(
          "shrink-0 rounded-full bg-muted object-cover",
          size === "lg" ? "size-12" : "size-6",
        )}
      />
    )
  }
  return (
    <span
      aria-hidden="true"
      data-testid="user-avatar"
      style={{
        backgroundColor: `oklch(0.88 0.06 ${hue})`,
        color: `oklch(0.32 0.08 ${hue})`,
      }}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-semibold",
        size === "lg" ? "size-12 text-base" : "size-6 text-[0.625rem]",
      )}
    >
      {person ? initialsOf(person.displayName, person.handle) : monogramOf(userId)}
    </span>
  )
}
