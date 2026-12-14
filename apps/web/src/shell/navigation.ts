import {
  Bookmark,
  ChartColumn,
  Cable,
  Compass,
  LayoutDashboard,
  Lightbulb,
  ListTree,
  type LucideIcon,
  Settings,
  UserRound,
  Users,
  UsersRound,
} from "lucide-react"

export type SectionId =
  | "overview"
  | "reports"
  | "mcp-analytics"
  | "insights"
  | "explore"
  | "users"
  | "teams"
  | "cohorts"
  | "saved-metrics"
  | "events"
  | "settings"

export interface Section {
  id: SectionId
  title: string
  href: string
  icon: LucideIcon
  /** Shown only when the server has a Meibo directory (ADR-17). */
  needsDirectory?: boolean
}

/** In rail order; settings is pinned to the bottom. */
export const sections: readonly Section[] = [
  { id: "overview", title: "Overview", href: "/", icon: LayoutDashboard },
  { id: "reports", title: "Reports", href: "/reports", icon: ChartColumn },
  { id: "mcp-analytics", title: "MCP Analytics", href: "/mcp-analytics", icon: Cable },
  { id: "insights", title: "Insights", href: "/insights", icon: Lightbulb },
  { id: "explore", title: "Explore", href: "/explore", icon: Compass },
  { id: "users", title: "Users", href: "/users", icon: UserRound },
  { id: "teams", title: "Teams", href: "/teams", icon: UsersRound, needsDirectory: true },
  { id: "cohorts", title: "Cohorts", href: "/cohorts", icon: Users },
  { id: "saved-metrics", title: "Saved metrics", href: "/saved-metrics", icon: Bookmark },
  { id: "events", title: "Events", href: "/events", icon: ListTree },
  { id: "settings", title: "Settings", href: "/settings", icon: Settings },
]

/** The section whose href prefixes the path; anything else belongs to the overview. */
export function sectionForPathname(pathname: string): Section {
  const match = sections.find(
    (section) =>
      section.href !== "/" &&
      (pathname === section.href || pathname.startsWith(`${section.href}/`)),
  )
  return match ?? (sections[0] as Section)
}
