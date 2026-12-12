import { parseArgs } from "node:util"

import { createFakeMeibo } from "./meibo"

// The fake Meibo directory as a server, for the Playwright project that runs with the optional
// directory on (ADR-17). Its client is `meibo-reader` / `meibo-reader-secret`.
const { values } = parseArgs({
  options: { port: { type: "string" }, hostname: { type: "string" } },
  allowPositionals: true,
})

const meibo = createFakeMeibo()
const server = Bun.serve({
  port: Number(values.port ?? process.env.FAKE_MEIBO_PORT ?? 8091),
  hostname: values.hostname ?? "127.0.0.1",
  fetch: (request) =>
    new URL(request.url).pathname === "/health/live"
      ? Response.json({ status: "ok" })
      : meibo.handler(request),
})
console.log(`fake meibo listening on ${server.url}`)
