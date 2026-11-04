import { loadConnections } from "@kansoku-ui/api/server"

let verdict: string | null | undefined

/**
 * Whether connections are configured, checked once per process: the environment does not change
 * under a running server. A deployment missing its configuration then fails before serving a page
 * that would fail later, naming what to set; a malformed entry's message never echoes a token.
 */
export function configurationProblem(env: NodeJS.ProcessEnv = process.env): string | null {
  if (verdict === undefined) {
    try {
      loadConnections(env)
      verdict = null
    } catch (error) {
      verdict = error instanceof Error ? error.message : String(error)
    }
  }
  return verdict
}

/** For tests: forget the cached verdict. */
export function resetConfigurationCheckForTests(): void {
  verdict = undefined
}
