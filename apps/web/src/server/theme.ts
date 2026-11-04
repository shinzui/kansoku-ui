import { createServerFn } from "@tanstack/react-start"
import { getCookie } from "@tanstack/react-start/server"

import { parseTheme, THEME_COOKIE, type Theme } from "@/shell/theme-preference"

/** Reads the theme preference during SSR so the first byte carries the right class. */
export const getThemePreference = createServerFn({ method: "GET" }).handler((): Theme =>
  parseTheme(getCookie(THEME_COOKIE)),
)
