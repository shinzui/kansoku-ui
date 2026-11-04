import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

export { createFakeHandler, type FakeHandler, startFake } from "./fake/server"

// Not `new URL(relative, import.meta.url)`: jsdom replaces the URL global in component tests.
const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), "../fixtures")

/** Reads and parses a fixture, for vitest; browser code imports the JSON file itself. */
export function fixture<Body = unknown>(name: string): Body {
  return JSON.parse(readFileSync(join(FIXTURES, `${name}.json`), "utf8")) as Body
}
