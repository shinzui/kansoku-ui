import { mkdirSync, rmSync, writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

import {
  FIXTURE_COHORTS,
  FIXTURE_DEFINITIONS,
  type FixtureRequest,
  PROBLEM_REQUESTS,
  SUCCESS_REQUESTS,
} from "./requests"

const DIRECTORY = fileURLToPath(new URL("../../fixtures/", import.meta.url))

interface Written {
  name: string
  body: unknown
}

/** Collects every fixture first, so a failing request writes nothing. */
export async function collectFixtures(
  baseUrl: string,
  token: string,
  options: { problems: boolean },
): Promise<Written[]> {
  const headers = { Authorization: `Bearer ${token}` }
  const get = async ({ name, path }: FixtureRequest, expectOk: boolean): Promise<Written> => {
    const response = await fetch(`${baseUrl}${path}`, { headers })
    if (response.ok !== expectOk) throw new Error(`${path} answered HTTP ${response.status}`)
    return { name, body: await response.json() }
  }
  const post = async (name: string, path: string, body: unknown): Promise<Written> => {
    const response = await fetch(`${baseUrl}${path}`, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
    if (!response.ok) throw new Error(`${path} answered HTTP ${response.status}`)
    return { name, body: await response.json() }
  }
  const written: Written[] = []
  for (const request of SUCCESS_REQUESTS) written.push(await get(request, true))
  written.push(
    await post("cohort.behavioural", "/cohorts", FIXTURE_COHORTS.behavioural),
    await post("cohort.static", "/cohorts", FIXTURE_COHORTS.static),
    await post("definition.simple", "/metric-definitions", FIXTURE_DEFINITIONS.simple),
    await post("definition.ratio", "/metric-definitions", FIXTURE_DEFINITIONS.ratio),
    await get({ name: "cohorts.page", path: "/cohorts?first=20" }, true),
    await get({ name: "definitions.page", path: "/metric-definitions?first=20" }, true),
    await get({ name: "schema-catalog", path: "/v1/schemas" }, true),
    await get({ name: "health", path: "/health/ready" }, true),
  )
  if (options.problems) {
    for (const { name, path } of PROBLEM_REQUESTS) {
      written.push(await get({ name: `problems/${name}`, path }, false))
    }
  }
  return written
}

/** Replaces the directory wholesale, so stale fixtures cannot linger. */
export function writeFixtures(written: readonly Written[], source: string): void {
  rmSync(DIRECTORY, { recursive: true, force: true })
  mkdirSync(`${DIRECTORY}problems`, { recursive: true })
  for (const { name, body } of written) {
    writeFileSync(`${DIRECTORY}${name}.json`, `${JSON.stringify(body, null, 2)}\n`)
  }
  writeFileSync(`${DIRECTORY}SOURCE.md`, `# Fixture source\n\n${source}\n`)
}
