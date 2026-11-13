import { cn } from "cn"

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

/** A monogram on a tinted disc; decorative, since the ID is always written beside it. */
export function UserAvatar({ userId, size = "sm" }: { userId: string; size?: "sm" | "lg" }) {
  const hue = hueOf(userId)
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
      {monogramOf(userId)}
    </span>
  )
}
