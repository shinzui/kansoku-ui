import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

const CONTRACT = fileURLToPath(new URL("../../contracts/events.json", import.meta.url))
let cached: string | undefined

/** The vendored kansoku event contract, served verbatim as the schema catalog. */
export function catalogResponse(): Response {
  cached ??= readFileSync(CONTRACT, "utf8")
  return new Response(cached, {
    headers: { "content-type": "application/json;charset=utf-8" },
  })
}
