import type { AnyRouter } from "@tanstack/react-router"

/** Splits an internal href into `to` and a parsed search, so the router builds the location. */
export function splitHref(
  router: AnyRouter,
  href: string,
): { to: string; search: Record<string, unknown>; hash?: string } {
  const url = new URL(href, "http://kansoku.invalid")
  const search = router.options.parseSearch(url.search) as Record<string, unknown>
  const hash = url.hash ? url.hash.slice(1) : undefined
  return hash ? { to: url.pathname, search, hash } : { to: url.pathname, search }
}

const EXTERNAL = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i

export function navigateToHref(
  router: AnyRouter,
  href: string,
  options?: { replace?: boolean },
): Promise<void> {
  if (EXTERNAL.test(href)) {
    window.location.assign(href)
    return Promise.resolve()
  }
  const { to, search, hash } = splitHref(router, href)
  return router.navigate({ to, search, hash, replace: options?.replace } as never)
}

/** The href to render in an anchor's `href` attribute. */
export function publicHref(router: AnyRouter, href: string): string {
  if (EXTERNAL.test(href)) return href
  const { to, search, hash } = splitHref(router, href)
  return router.buildLocation({ to, search, hash } as never).publicHref
}
