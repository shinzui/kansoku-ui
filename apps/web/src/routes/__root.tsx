import { Card, CardContent, CardHeader, CardTitle } from "@kansoku-ui/ui/components/card"
/// <reference types="vite/client" />
import { Toaster } from "@kansoku-ui/ui/components/sonner"
import type { QueryClient } from "@tanstack/react-query"
import { createRootRouteWithContext, HeadContent, Outlet, Scripts } from "@tanstack/react-router"
import { TanStackRouterDevtools } from "@tanstack/react-router-devtools"
import { useEffect } from "react"

import { ConnectionProvider } from "@/lib/connection"
import { getConnectionState } from "@/server/kansoku"
import { getThemePreference } from "@/server/theme"
import { ThemeProvider, useTheme } from "@/shell/theme"
import { resolveOnServer, type Theme } from "@/shell/theme-preference"

import appCss from "../styles/app.css?url"

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "kansoku" },
    ],
    links: [{ rel: "stylesheet", href: appCss }],
  }),
  loader: async () => {
    const [theme, connections] = await Promise.all([getThemePreference(), getConnectionState()])
    return { theme, connections }
  },
  // The cookies only change through router.invalidate(), which reloads regardless.
  staleTime: Number.POSITIVE_INFINITY,
  component: RootComponent,
  shellComponent: RootDocument,
})

function RootDocument({ children }: { children: React.ReactNode }) {
  const theme: Theme = Route.useLoaderData()?.theme ?? "light"
  return (
    <html lang="en" className={resolveOnServer(theme) === "dark" ? "dark" : undefined}>
      <head>
        <HeadContent />
      </head>
      <body>
        <ThemeProvider initialTheme={theme}>
          {children}
          <ThemedToaster />
        </ThemeProvider>
        {import.meta.env.DEV ? <TanStackRouterDevtools position="bottom-left" /> : null}
        <Scripts />
      </body>
    </html>
  )
}

function ThemedToaster() {
  const { resolved } = useTheme()
  return <Toaster theme={resolved} />
}

/** Browser tests wait for `html[data-hydrated]` before interacting with the server-rendered page. */
function useHydrationMarker() {
  useEffect(() => {
    document.documentElement.dataset.hydrated = "true"
  }, [])
}

function RootComponent() {
  useHydrationMarker()
  const { connections } = Route.useLoaderData()
  if (connections.activeId === null) {
    return <ConnectionsRequired reason={connections.configurationError} />
  }
  return (
    <ConnectionProvider all={connections.all} activeId={connections.activeId}>
      <Outlet />
    </ConnectionProvider>
  )
}

function ConnectionsRequired({ reason }: { reason: string | null }) {
  return (
    <main className="mx-auto max-w-2xl p-8">
      <Card>
        <CardHeader>
          <CardTitle>No kansoku connection</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 text-sm">
          <p>{reason ?? "The server has no connections configured."}</p>
        </CardContent>
      </Card>
    </main>
  )
}
