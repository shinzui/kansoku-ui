import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react"

import { type ResolvedTheme, THEME_COOKIE, type Theme } from "./theme-preference"

export type { ResolvedTheme, Theme } from "./theme-preference"

export interface ThemeState {
  theme: Theme
  resolved: ResolvedTheme
  setTheme: (theme: Theme) => void
}

const DARK_QUERY = "(prefers-color-scheme: dark)"

const ThemeContext = createContext<ThemeState | null>(null)

function systemPrefersDark(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia(DARK_QUERY).matches
}

function subscribeToSystemTheme(onChange: () => void): () => void {
  if (typeof window.matchMedia !== "function") return () => {}
  const query = window.matchMedia(DARK_QUERY)
  query.addEventListener("change", onChange)
  return () => query.removeEventListener("change", onChange)
}

function ignoreSystemTheme(): () => void {
  return () => {}
}

/**
 * Light by default. The preference lives in a cookie the server reads during SSR, so the first
 * paint has the right class; the operating-system preference is consulted only when the user
 * explicitly chose `system`.
 */
export function ThemeProvider({
  initialTheme,
  children,
}: {
  initialTheme: Theme
  children: ReactNode
}) {
  const [theme, setThemeState] = useState<Theme>(initialTheme)
  const systemDark = useSyncExternalStore(
    theme === "system" ? subscribeToSystemTheme : ignoreSystemTheme,
    systemPrefersDark,
    () => false,
  )
  const resolved: ResolvedTheme = theme === "system" ? (systemDark ? "dark" : "light") : theme

  useEffect(() => {
    document.documentElement.classList.toggle("dark", resolved === "dark")
  }, [resolved])

  const setTheme = useCallback((next: Theme) => {
    setThemeState(next)
    // oxlint-disable-next-line unicorn/no-document-cookie -- the server reads this cookie during SSR
    document.cookie = `${THEME_COOKIE}=${next}; Path=/; Max-Age=31536000; SameSite=Lax`
  }, [])

  const value = useMemo(() => ({ theme, resolved, setTheme }), [theme, resolved, setTheme])
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemeState {
  const state = useContext(ThemeContext)
  if (!state) throw new Error("useTheme must be used inside <ThemeProvider>")
  return state
}
