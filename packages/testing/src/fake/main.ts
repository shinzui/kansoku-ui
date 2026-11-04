import { parseArgs } from "node:util"

import { startFake } from "./server"

const { values } = parseArgs({
  options: {
    port: { type: "string" },
    hostname: { type: "string" },
    fail: { type: "string", multiple: true },
  },
  allowPositionals: true,
})

const fake = await startFake({
  port: Number(values.port ?? process.env.FAKE_PORT ?? 8090),
  hostname: values.hostname ?? "127.0.0.1",
  logRequests: true,
  unready: process.env.FAKE_UNREADY === "1",
  failing: values.fail ?? [],
})
console.log(`fake kansoku listening on ${fake.url}`)
