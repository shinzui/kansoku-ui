import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

export { createFakeHandler, type FakeHandler, startFake } from "./fake/server"

const FIXTURES = fileURLToPath(new URL("../fixtures/", import.meta.url))

/** Reads and parses a fixture, for vitest; browser code imports the JSON file itself. */
export function fixture<Body = unknown>(name: string): Body {
  return JSON.parse(readFileSync(`${FIXTURES}${name}.json`, "utf8")) as Body
}
