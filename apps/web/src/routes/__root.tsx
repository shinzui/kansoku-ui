/// <reference types="vite/client" />
import { Toaster } from "@kansoku-ui/ui/components/sonner"
import type { QueryClient } from "@tanstack/react-query"
import { createRootRouteWithContext, HeadContent, Outlet, Scripts } from "@tanstack/react-router"
import { TanStackRouterDevtools } from "@tanstack/react-router-devtools"
import { useEffect } from "react"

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
  loader: async () => ({ theme: await getThemePreference() }),
  component: RootComponent,
  shellComponent: RootDocument,
})

function RootDocument({ children }: { children: React.ReactNode }) {
  const theme: Theme = Route.useLoaderData({ select: (data) => data.theme }) ?? "light"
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
  return <Outlet />
}
