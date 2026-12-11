import { createMeiboDirectory, loadMeiboConfig, type MeiboDirectory } from "@kansoku-ui/api/server"

let cached: { directory: MeiboDirectory | null } | undefined

/**
 * The process's Meibo directory, or null when `KANSOKU_UI_MEIBO_*` is unset (ADR-17). One
 * instance per process, so its cache and token are shared. The `.server.ts` suffix keeps the
 * client secret out of browser bundles.
 */
export function meiboDirectory(): MeiboDirectory | null {
  if (cached === undefined) {
    const config = loadMeiboConfig(process.env)
    cached = { directory: config ? createMeiboDirectory({ config }) : null }
  }
  return cached.directory
}

/** For tests: forget the instance. */
export function resetMeiboDirectoryForTests(): void {
  cached = undefined
}
