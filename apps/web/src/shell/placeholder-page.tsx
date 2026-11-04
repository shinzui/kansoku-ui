import type { ReactNode } from "react"

/** A section a later plan fills in; it keeps the route tree and `lib/links.ts` complete today. */
export function PlaceholderPage({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 p-4">
      <h1 className="text-lg font-semibold">{title}</h1>
      <p className="text-sm text-muted-foreground">Coming in a later plan</p>
      {children}
    </div>
  )
}
