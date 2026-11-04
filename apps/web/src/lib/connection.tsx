import type { ConnectionSummary } from "@kansoku-ui/api/server"
import { useRouter } from "@tanstack/react-router"
import { createContext, type ReactNode, useCallback, useContext, useMemo } from "react"

import { setActiveConnection } from "@/server/kansoku"

import { unwrap } from "./result"

export type { ConnectionSummary }

export interface ConnectionContextValue {
  active: ConnectionSummary
  all: ConnectionSummary[]
  switchTo: (id: string) => Promise<void>
}

const ConnectionContext = createContext<ConnectionContextValue | null>(null)

export function ConnectionProvider({
  all,
  activeId,
  children,
}: {
  all: ConnectionSummary[]
  activeId: string
  children: ReactNode
}) {
  const router = useRouter()
  const active = all.find((connection) => connection.id === activeId) ?? all[0]
  const switchTo = useCallback(
    async (id: string) => {
      unwrap(await setActiveConnection({ data: { connectionId: id } }))
      // The root loader re-reads the cookie.
      await router.invalidate()
    },
    [router],
  )
  const value = useMemo(() => (active ? { active, all, switchTo } : null), [active, all, switchTo])
  return <ConnectionContext.Provider value={value}>{children}</ConnectionContext.Provider>
}

export function useConnection(): ConnectionContextValue {
  const value = useContext(ConnectionContext)
  if (!value) throw new Error("useConnection must be used inside <ConnectionProvider>")
  return value
}
