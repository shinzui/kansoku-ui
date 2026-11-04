import { Badge } from "@kansoku-ui/ui/components/badge"
import { Button } from "@kansoku-ui/ui/components/button"
import { createFileRoute } from "@tanstack/react-router"

import { useConnection } from "@/lib/connection"
import { type Theme, useTheme } from "@/shell/theme"

export const Route = createFileRoute("/_shell/settings")({ component: Settings })

const THEMES: readonly Theme[] = ["light", "dark", "system"]

function Settings() {
  const { active, all, switchTo } = useConnection()
  const { theme, setTheme } = useTheme()
  return (
    <div className="flex max-w-2xl flex-col gap-6 p-4">
      <h1 className="text-lg font-semibold">Settings</h1>
      <section className="flex flex-col gap-2" aria-labelledby="connections-heading">
        <h2 id="connections-heading" className="text-sm font-medium">
          Connections
        </h2>
        <p className="text-sm text-muted-foreground">
          Connections are server configuration; their tokens never reach this page.
        </p>
        <ul className="flex flex-col gap-1">
          {all.map((connection) => (
            <li key={connection.id} className="flex items-center gap-2 text-sm">
              <span>{connection.name}</span>
              <span className="text-muted-foreground">{connection.host}</span>
              {connection.id === active.id ? (
                <Badge>Active</Badge>
              ) : (
                <Button size="xs" variant="outline" onPress={() => void switchTo(connection.id)}>
                  Use {connection.name}
                </Button>
              )}
            </li>
          ))}
        </ul>
      </section>
      <section className="flex flex-col gap-2" aria-labelledby="theme-heading">
        <h2 id="theme-heading" className="text-sm font-medium">
          Theme
        </h2>
        <div className="flex gap-2">
          {THEMES.map((choice) => (
            <Button
              key={choice}
              size="sm"
              variant={theme === choice ? "default" : "outline"}
              aria-pressed={theme === choice}
              onPress={() => setTheme(choice)}
            >
              {choice}
            </Button>
          ))}
        </div>
      </section>
    </div>
  )
}
