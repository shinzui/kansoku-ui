import { collectFixtures, writeFixtures } from "./write-fixtures"

const baseUrl = process.env.KANSOKU_BASE_URL
const token = process.env.KANSOKU_SERVICE_TOKEN
if (!baseUrl || !token) {
  console.error("record needs KANSOKU_BASE_URL and KANSOKU_SERVICE_TOKEN to point at a kansoku")
  process.exit(2)
}

const written = await collectFixtures(baseUrl, token, { problems: true })
writeFixtures(
  written,
  `Recorded from a real kansoku at ${new URL(baseUrl).host} on ${new Date().toISOString().slice(0, 10)}.`,
)
console.log(`wrote ${written.length} fixtures to packages/testing/fixtures (recorded)`)
