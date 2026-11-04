import { Card, CardContent, CardHeader, CardTitle } from "@kansoku-ui/ui/components/card"
/// <reference types="vite/client" />
import { RouterProvider as AriaRouterProvider } from "@kansoku-ui/ui/components/router-provider"
import { Toaster } from "@kansoku-ui/ui/components/sonner"
import type { QueryClient } from "@tanstack/react-query"
import {
  createRootRouteWithContext,
  HeadContent,
  Outlet,
  Scripts,
  useRouter,
} from "@tanstack/react-router"
import { TanStackRouterDevtools } from "@tanstack/react-router-devtools"
import { useEffect } from "react"

import "@/features"
import { ConnectionProvider } from "@/lib/connection"
import { navigateToHref, publicHref } from "@/lib/href"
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
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
    ],
  }),
  loader: async () => {
    const [theme, connections] = await Promise.all([getThemePreference(), getConnectionState()])
    return { theme, connections }
  },
  // The cookies only change through router.invalidate(), which reloads regardless.
  staleTime: Number.POSITIVE_INFINITY,
  component: RootComponent,
  notFoundComponent: NotFound,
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
        {import.meta.env.DEV && !import.meta.env.VITE_HIDE_DEVTOOLS ? (
          // Above the footer, which it would otherwise cover.
          <TanStackRouterDevtools
            position="bottom-right"
            toggleButtonProps={{ style: { marginBottom: "2rem" } }}
          />
        ) : null}
        <Scripts />
      </body>
    </html>
  )
}

function ThemedToaster() {
  const { resolved } = useTheme()
  // Sonner's default hotkey is Alt+T, the shell's new-tab shortcut.
  return <Toaster theme={resolved} hotkey={["F6"]} />
}

/** Browser tests wait for `html[data-hydrated]` before interacting with the server-rendered page. */
function useHydrationMarker() {
  useEffect(() => {
    document.documentElement.dataset.hydrated = "true"
  }, [])
}

function NotFound() {
  return (
    <main className="mx-auto max-w-2xl p-8">
      <h1 className="text-lg font-semibold">Not found</h1>
      <p className="text-sm text-muted-foreground">There is no page at this address.</p>
    </main>
  )
}

function RootComponent() {
  useHydrationMarker()
  const router = useRouter()
  const { connections } = Route.useLoaderData()
  if (connections.activeId === null) {
    return <ConnectionsRequired reason={connections.configurationError} />
  }
  return (
    <AriaRouterProvider
      navigate={(href) => void navigateToHref(router, href)}
      useHref={(href) => publicHref(router, href)}
    >
      <ConnectionProvider all={connections.all} activeId={connections.activeId}>
        <Outlet />
      </ConnectionProvider>
    </AriaRouterProvider>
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
