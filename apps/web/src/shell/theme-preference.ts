export type Theme = "light" | "dark" | "system"
export type ResolvedTheme = "light" | "dark"

export const THEME_COOKIE = "kansoku-ui.theme"

/** Light is the default; `system` is an explicit choice, never the default. */
export function parseTheme(value: string | undefined): Theme {
  return value === "dark" || value === "system" || value === "light" ? value : "light"
}

/** The server renders `system` as light; the provider corrects it after mount. */
export function resolveOnServer(theme: Theme): ResolvedTheme {
  return theme === "dark" ? "dark" : "light"
}
