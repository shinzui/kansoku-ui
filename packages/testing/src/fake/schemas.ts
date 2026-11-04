import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const CONTRACT = join(dirname(fileURLToPath(import.meta.url)), "../../contracts/events.json")
let cached: string | undefined

/** The vendored kansoku event contract, served verbatim as the schema catalog. */
export function catalogResponse(): Response {
  cached ??= readFileSync(CONTRACT, "utf8")
  return new Response(cached, {
    headers: { "content-type": "application/json;charset=utf-8" },
  })
}
