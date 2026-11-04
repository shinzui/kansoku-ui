export const RIGHT_SIDEBAR_COOKIE = "kansoku-ui.right-sidebar"
export const SHEET_WIDTH_COOKIE = "kansoku-ui.sheet-width"

export const RIGHT_SIDEBAR_MIN_WIDTH = 280
export const RIGHT_SIDEBAR_MAX_WIDTH = 640
const RIGHT_SIDEBAR_DEFAULT_WIDTH = 360
const ONE_YEAR = 31_536_000

export const SHEET_MIN_WIDTH = 360
const SHEET_DEFAULT_WIDTH = 480

export interface LayoutPreferences {
  rightSidebarOpen: boolean
  rightSidebarWidth: number
  sheetWidth: number
}

export function clampSidebarWidth(width: number): number {
  return Math.min(RIGHT_SIDEBAR_MAX_WIDTH, Math.max(RIGHT_SIDEBAR_MIN_WIDTH, Math.round(width)))
}

/** Defaults when absent or malformed: a cookie is user-editable input. */
export function parseLayoutCookies(
  rightSidebar: string | undefined,
  sheetWidth: string | undefined,
): LayoutPreferences {
  let open = true
  let width = RIGHT_SIDEBAR_DEFAULT_WIDTH
  if (rightSidebar) {
    try {
      const parsed = JSON.parse(rightSidebar) as { open?: unknown; width?: unknown }
      if (typeof parsed.open === "boolean") open = parsed.open
      if (typeof parsed.width === "number" && Number.isFinite(parsed.width)) {
        width = clampSidebarWidth(parsed.width)
      }
    } catch {
      // Keep the defaults.
    }
  }
  const sheet = Number(sheetWidth)
  return {
    rightSidebarOpen: open,
    rightSidebarWidth: width,
    sheetWidth:
      sheetWidth && Number.isFinite(sheet) ? Math.max(SHEET_MIN_WIDTH, sheet) : SHEET_DEFAULT_WIDTH,
  }
}

function writeCookie(name: string, value: string) {
  // oxlint-disable-next-line unicorn/no-document-cookie -- the server reads this during SSR
  document.cookie = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${ONE_YEAR}; SameSite=Lax`
}

export function writeRightSidebarCookie(open: boolean, width: number) {
  writeCookie(RIGHT_SIDEBAR_COOKIE, JSON.stringify({ open, width }))
}

export function writeSheetWidthCookie(width: number) {
  writeCookie(SHEET_WIDTH_COOKIE, String(width))
}
