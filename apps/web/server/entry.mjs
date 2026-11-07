// oxlint-disable-next-line import/no-unassigned-import -- Nitro initializes runtime polyfills here.
import "#nitro/virtual/polyfills"
import { useNitroApp } from "nitro/app"
import { serve } from "srvx/node"

import { trapUnhandledErrors } from "#nitro/runtime/error/hooks"
import { setupCloseHooks } from "#nitro/runtime/shutdown"
import { tracingSrvxPlugins } from "#nitro/virtual/tracing"

import { readServerTimeouts } from "./timeouts.mjs"

// Based on the pinned Nitro node-server entry; this build enables neither tasks nor WebSockets.
const node = readServerTimeouts(process.env)
const parsedPort = Number.parseInt(process.env.NITRO_PORT ?? process.env.PORT ?? "")
const cert = process.env.NITRO_SSL_CERT
const key = process.env.NITRO_SSL_KEY
const server = serve({
  port: Number.isNaN(parsedPort) ? 3000 : parsedPort,
  hostname: process.env.NITRO_HOST || process.env.HOST,
  tls: cert && key ? { cert, key } : undefined,
  fetch: useNitroApp().fetch,
  plugins: [...tracingSrvxPlugins],
  node,
})

setupCloseHooks(server)
trapUnhandledErrors()
server.ready().catch((error) => {
  console.error("[kansoku-ui] Failed to start production server:", error)
  process.exit(1)
})

export default {}
