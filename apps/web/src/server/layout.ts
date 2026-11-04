import { createServerFn } from "@tanstack/react-start"
import { getCookie } from "@tanstack/react-start/server"

import {
  parseLayoutCookies,
  RIGHT_SIDEBAR_COOKIE,
  SHEET_WIDTH_COOKIE,
} from "@/shell/layout-cookies"

/** Read during SSR, so the first HTML already has the right layout. */
export const readLayoutCookies = createServerFn({ method: "GET" }).handler(() =>
  parseLayoutCookies(getCookie(RIGHT_SIDEBAR_COOKIE), getCookie(SHEET_WIDTH_COOKIE)),
)
