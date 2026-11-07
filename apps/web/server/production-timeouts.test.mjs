/* eslint-disable no-await-in-loop -- Port retries and readiness polling must run sequentially. */
import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { once } from "node:events"
import { access, cp, mkdtemp, rm } from "node:fs/promises"
import http from "node:http"
import net from "node:net"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { setTimeout as delay } from "node:timers/promises"
import { fileURLToPath } from "node:url"

const output = fileURLToPath(new URL("../.output/", import.meta.url))
const setting = "KANSOKU_UI_KEEP_ALIVE_TIMEOUT_MS"
try {
  await access(join(output, "server/index.mjs"))
} catch {
  throw new Error(
    "Production output is missing. Run `bun run build` before test:production-timeouts.",
  )
}

async function unusedPort() {
  const server = net.createServer()
  server.listen(0, "127.0.0.1")
  await once(server, "listening")
  const { port } = server.address()
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  )
  return port
}

function launch(directory, port, value) {
  const env = { ...process.env }
  for (const key of Object.keys(env)) {
    if (
      /^(KANSOKU_|NITRO_|SERVER_)/.test(key) ||
      ["PORT", "HOST", "CI", "TEST", "NODE_OPTIONS"].includes(key)
    ) {
      delete env[key]
    }
  }
  Object.assign(env, {
    PORT: String(port),
    HOST: "127.0.0.1",
    NODE_ENV: "production",
    KANSOKU_BASE_URL: "http://127.0.0.1:9",
    KANSOKU_SERVICE_TOKEN: "x",
  })
  if (value !== undefined) env[setting] = value
  const child = spawn(process.execPath, [join(directory, "server/index.mjs")], {
    cwd: directory,
    env,
    stdio: ["ignore", "pipe", "pipe"],
  })
  let diagnostics = ""
  const capture = (chunk) => {
    diagnostics = (diagnostics + chunk).slice(-16_384)
  }
  child.stdout.on("data", capture)
  child.stderr.on("data", capture)
  const exited = once(child, "exit")
  // A hung child cannot keep this runner alive forever, even if readiness or cleanup fails.
  const deadline = setTimeout(() => child.kill("SIGKILL"), 30_000)
  exited.finally(() => clearTimeout(deadline))
  return { child, exited, port, diagnostics: () => diagnostics }
}

async function stop(server) {
  if (server.child.exitCode !== null || server.child.signalCode !== null) return
  server.child.kill("SIGTERM")
  let timer
  try {
    return await Promise.race([
      server.exited,
      new Promise((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`SIGTERM exceeded 10 seconds: ${server.diagnostics()}`)),
          10_000,
        )
      }),
    ])
  } finally {
    clearTimeout(timer)
    if (server.child.exitCode === null && server.child.signalCode === null) {
      server.child.kill("SIGKILL")
      await server.exited
    }
  }
}

function health(port, agent) {
  return new Promise((resolve, reject) => {
    const req = http.get({ hostname: "127.0.0.1", port, path: "/healthz", agent }, (res) => {
      const socket = res.socket
      let body = ""
      res.setEncoding("utf8")
      res.on("data", (chunk) => {
        body += chunk
      })
      res.on("error", reject)
      res.on("end", () =>
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body,
          socket,
          reused: req.reusedSocket,
        }),
      )
    })
    req.setTimeout(2000, () => req.destroy(new Error("Health request timed out")))
    req.on("error", reject)
  })
}

async function start(directory, value) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const server = launch(directory, await unusedPort(), value)
    try {
      const deadline = Date.now() + 10_000
      while (Date.now() < deadline) {
        if (server.child.exitCode !== null || server.child.signalCode !== null) {
          throw new Error(server.diagnostics())
        }
        // Only probe once our child has bound its port, avoiding another process in a port race.
        if (server.diagnostics().includes("Listening on")) {
          const response = await health(server.port, false)
          assert.equal(response.status, 200)
          return server
        }
        await delay(50)
      }
      throw new Error(`Readiness exceeded 10 seconds: ${server.diagnostics()}`)
    } catch (error) {
      await stop(server)
      if (attempt < 2 && server.diagnostics().includes("EADDRINUSE")) continue
      throw error
    }
  }
}

function assertHealth(response, seconds) {
  assert.equal(response.status, 200)
  assert.equal(response.body, '{"status":"ok"}')
  assert.match(response.headers["keep-alive"], new RegExp(`\\btimeout=${seconds}\\b`))
}

async function reuseAndShutdown(directory) {
  const server = await start(directory)
  const agent = new http.Agent({ keepAlive: true, maxSockets: 1 })
  try {
    const first = await health(server.port, agent)
    assertHealth(first, 95)
    let closed = false
    first.socket.once("close", () => {
      closed = true
    })
    await delay(8000)
    assert.equal(
      closed,
      false,
      "the original connection closed during the eight-second idle period",
    )
    const second = await health(server.port, agent)
    assertHealth(second, 95)
    assert.equal(second.socket, first.socket, "the agent opened a replacement connection")
    assert.equal(second.reused, true)
    // Keep the pooled socket open while SIGTERM exercises graceful shutdown.
    assert.deepEqual(await stop(server), [0, null])
  } finally {
    agent.destroy()
    await stop(server)
  }
}

async function override(directory) {
  const server = await start(directory, "120000")
  const agent = new http.Agent({ keepAlive: true, maxSockets: 1 })
  try {
    assertHealth(await health(server.port, agent), 120)
  } finally {
    agent.destroy()
    await stop(server)
  }
}

test(
  "production keeps the same socket beyond the old cutoff and shuts down with it idle",
  { timeout: 25_000 },
  async () => {
    await reuseAndShutdown(output)
  },
)

test(
  "a fresh process accepts a runtime override without rebuilding",
  { timeout: 20_000 },
  async () => {
    await override(output)
  },
)

test("the short override causes a server-initiated idle close", { timeout: 25_000 }, async () => {
  const server = await start(output, "1000")
  // A raw client avoids an HTTP Agent closing first in response to the timeout hint.
  const socket = net.createConnection({ host: "127.0.0.1", port: server.port })
  try {
    await once(socket, "connect")
    let response = ""
    socket.setEncoding("utf8")
    socket.on("data", (chunk) => {
      response += chunk
    })
    const ended = once(socket, "end", { signal: AbortSignal.timeout(10_000) })
    const started = Date.now()
    socket.write("GET /healthz HTTP/1.1\r\nHost: localhost\r\nConnection: keep-alive\r\n\r\n")
    await ended
    assert.match(response, /^HTTP\/1\.1 200/)
    assert.match(response, /Keep-Alive: timeout=1\r\n/i)
    assert.match(response, /\{"status":"ok"\}/)
    assert.ok(Date.now() - started >= 900, "connection closed before the configured idle interval")
  } finally {
    socket.destroy()
    await stop(server)
  }
})

for (const value of ["", " ", "1000ms", "-1000", "295001"]) {
  test(
    `invalid configuration ${JSON.stringify(value)} fails before listening`,
    { timeout: 15_000 },
    async () => {
      const server = launch(output, await unusedPort(), value)
      try {
        const [code, signal] = await Promise.race([
          server.exited,
          delay(10_000, undefined, { ref: false }).then(() => {
            throw new Error("Invalid startup did not exit")
          }),
        ])
        assert.equal(signal, null)
        assert.notEqual(code, 0)
        assert.match(server.diagnostics(), /KANSOKU_UI_KEEP_ALIVE_TIMEOUT_MS.*1000.*295000/)
        assert.doesNotMatch(server.diagnostics(), /Listening on/)
        await assert.rejects(health(server.port, false), { code: "ECONNREFUSED" })
      } finally {
        await stop(server)
      }
    },
  )
}

test(
  "an isolated output copy retains default socket reuse and the runtime override",
  { timeout: 45_000 },
  async () => {
    const directory = await mkdtemp(join(tmpdir(), "kansoku-ui-timeouts-"))
    try {
      await cp(output, directory, { recursive: true })
      await reuseAndShutdown(directory)
      await override(directory)
    } finally {
      await rm(directory, { recursive: true, force: true })
    }
  },
)
