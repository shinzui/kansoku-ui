import { execFileSync } from "node:child_process"
import { copyFileSync, readFileSync, writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

const PACKAGE = fileURLToPath(new URL("../../", import.meta.url))
const KANSOKU = fileURLToPath(new URL("../../../../../kansoku/", import.meta.url))
const source = `${KANSOKU}docs/contracts/events.json`
const target = `${PACKAGE}contracts/events.json`

copyFileSync(source, target)
const commit = execFileSync("git", ["-C", KANSOKU, "rev-parse", "HEAD"]).toString().trim()
const { catalogVersion } = JSON.parse(readFileSync(target, "utf8")) as { catalogVersion: number }
writeFileSync(
  `${PACKAGE}contracts/SOURCE.md`,
  `# Vendored kansoku event contract

\`events.json\` is a copy of \`docs/contracts/events.json\` from \`mori://shinzui/kansoku\` at
commit \`${commit}\` (catalog version ${catalogVersion}), copied on
${new Date().toISOString().slice(0, 10)}. Refresh it with
\`bun run --filter @kansoku-ui/testing refresh-contracts\`.
`,
)
console.log(
  `copied ../kansoku/docs/contracts/events.json (catalogVersion ${catalogVersion}) at ${commit}`,
)
