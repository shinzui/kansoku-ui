import { strict as assert } from "node:assert"
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  writeFileSync,
  appendFileSync,
  copyFileSync,
  symlinkSync,
} from "node:fs"
import { createServer } from "node:net"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { createKansokuClient, KansokuError } from "@kansoku-ui/api"

const web = fileURLToPath(new URL("../", import.meta.url))
const checkout = requiredCheckout("KANSOKU_PROJECT", "scripts/isolated_clickhouse.py")
const sdk = requiredCheckout("KANSOKU_SDK_PROJECT", "examples/mcp-server/probe.ts")
const evidenceRoot = resolve(web, "../../.mcp-acceptance")
mkdirSync(evidenceRoot, { recursive: true, mode: 0o700 })
const evidence = mkdtempSync(join(evidenceRoot, "run-"))
const children: ReturnType<typeof spawn>[] = []
const cleanEnv = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !key.startsWith("KANSOKU_")),
)
process.umask(0o077)
console.log("Private MCP acceptance evidence", evidence)

function requiredCheckout(key: string, marker: string) {
  const value = process.env[key]
  if (!value || !existsSync(join(value, marker)))
    throw new Error(`${key} must name a checkout containing ${marker}`)
  return resolve(value)
}

function spawn(command: string[], cwd: string, env: NodeJS.ProcessEnv) {
  return Bun.spawn(command, { cwd, env, stdin: "pipe", stdout: "pipe", stderr: "inherit" })
}

function start(command: string[], cwd: string, env = cleanEnv) {
  const child = spawn(command, cwd, env)
  children.push(child)
  appendFileSync(
    join(evidence, "processes.jsonl"),
    JSON.stringify({ pid: child.pid, command: command[0] }) + "\n",
  )
  return child
}

async function command(args: string[], cwd: string, env = cleanEnv, timeoutMs = 360_000) {
  const child = start(args, cwd, env)
  child.stdin?.end()
  const logs = new Response(child.stdout as ReadableStream).text()
  const deadline = setTimeout(() => child.kill("SIGTERM"), timeoutMs)
  const status = await child.exited
  clearTimeout(deadline)
  const output = await logs
  if (status !== 0) throw new Error(`${args.slice(0, 3).join(" ")} exited ${status}\n${output}`)
  return output
}

const boundedFetch = ((input, init) =>
  fetch(input, { ...init, signal: AbortSignal.timeout(5_000) })) as typeof fetch

const revisions: Record<string, string> = {}
async function recordRevision(project: string, path: string) {
  revisions[project] = (await command(["git", "rev-parse", "HEAD"], path)).trim()
  writeFileSync(join(evidence, "revisions.json"), JSON.stringify(revisions, null, 2))
}

async function ready(child: ReturnType<typeof start>) {
  const reader = (child.stdout as ReadableStream<Uint8Array>).getReader()
  const deadline = setTimeout(() => {
    void reader.cancel()
  }, 60_000)
  const decoder = new TextDecoder()
  let pending = ""
  try {
    while (true) {
      const received = await reader.read()
      if (received.done) throw new Error("Owned Kansoku stopped before reporting readiness")
      pending += decoder.decode(received.value, { stream: true })
      for (;;) {
        const end = pending.indexOf("\n")
        if (end < 0) break
        const line = pending.slice(0, end)
        pending = pending.slice(end + 1)
        if (line.startsWith('{"baseUrl"')) {
          return JSON.parse(line) as {
            baseUrl: string
            write: string
            service: string
            empty: string
          }
        }
      }
    }
  } finally {
    clearTimeout(deadline)
    reader.releaseLock()
  }
}

async function settled<T>(read: () => Promise<T>, matches: (value: T) => boolean) {
  const expiry = Date.now() + 30_000
  while (true) {
    const value = await read()
    if (matches(value)) return value
    if (Date.now() >= expiry) throw new Error(`Writer did not settle: ${JSON.stringify(value)}`)
    await Bun.sleep(200)
  }
}

async function verifySeed(baseUrl: string, write: string, service: string) {
  const client = createKansokuClient({ baseUrl, token: service, fetch: boundedFetch })
  const date = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)
  const selection = { from: date(-2), to: date(0), server: "decoder-fixture" }
  const a = crypto.randomUUID()
  const b = crypto.randomUUID()
  const ids = Array.from({ length: 4 }, () => crypto.randomUUID())
  const durations = [100, 300, 500, 700]
  const timestamps = [
    `${selection.from}T23:59:59.000Z`,
    `${date(-1)}T00:00:00.000Z`,
    `${date(-1)}T00:00:00.000Z`,
    `${date(-1)}T00:00:01.000Z`,
  ]
  const events = durations.map((durationMs, index) => ({
    eventId: ids[index],
    eventName: "mcp_tool_call",
    source: "agent",
    sourceService: selection.server,
    occurredAt: timestamps[index],
    receivedAt: timestamps[index],
    schemaVersion: 1,
    context: {},
    sessionId: [a, a, b][index],
    userId: index < 2 ? "decoder-test-user" : undefined,
    properties: { durationMs, toolName: "search", outcome: index === 1 ? "tool_error" : "success" },
  }))
  const response = await boundedFetch(baseUrl + "/v1/batch", {
    method: "POST",
    headers: { Authorization: "Bearer " + write, "Content-Type": "application/json" },
    body: JSON.stringify(events),
  })
  const receipt = await response.json()
  assert.equal(response.status, 202, JSON.stringify(receipt))
  assert.deepEqual(receipt, { accepted: 4, rejected: [] })
  const overview = await settled(
    () => client.mcp.overview(selection),
    (value) => value.totals.calls === 4,
  )
  assert.deepEqual(overview.totals, {
    calls: 4,
    failedCalls: 1,
    failureRate: 0.25,
    p50Ms: 400,
    p95Ms: 670,
    linkedCalls: 3,
    observedSessions: 2,
    identifiedUsers: 1,
    initializations: 0,
    listResponses: 0,
    unknownToolRequests: 0,
    missingCapabilities: 0,
  })
  assert.deepEqual(
    overview.days.map((day) => [day.day, day.calls]),
    [
      [date(-2), 1],
      [date(-1), 3],
    ],
  )
  const missingModel = await client.mcp.breakdown({ ...selection, by: "model" })
  assert.equal(missingModel.groups[0]?.label, null)
  const first = await client.mcp.sessions({ ...selection, first: 1 })
  assert.ok(first.pageInfo.endCursor && first.pageInfo.hasNextPage)
  const next = await client.mcp.sessions({
    ...selection,
    first: 1,
    after: first.pageInfo.endCursor,
  })
  assert.deepEqual(
    [...first.edges, ...next.edges].map(({ node }) => node.sessionId),
    [a, b].sort(),
  )
  const timeline = await client.mcp.sessionEvents(a, selection)
  assert.deepEqual(
    timeline.edges.map(({ node }) => node.eventId),
    ids.slice(0, 2),
  )
  await assert.rejects(
    client.mcp.overview({ ...selection, to: selection.from }),
    (error) => error instanceof KansokuError && error.status === 400,
  )
  const rejected = await boundedFetch(
    baseUrl + `/mcp/overview?from=${selection.from}&to=${selection.from}`,
    {
      headers: { Authorization: "Bearer " + service },
    },
  )
  assert.equal(rejected.headers.get("Content-Type"), "application/problem+json")
  writeFileSync(
    join(evidence, "seeded-report.json"),
    JSON.stringify({ selection, overview, first, next, timeline }, null, 2),
  )
  console.log(
    "Production client accepted the seeded range, exact percentiles, null label, scoped pages, timeline, and problem response.",
  )
}

const sampleServer = "example-docs"

async function produceFromPack(baseUrl: string, write: string) {
  // mori://shinzui/kansoku-ts (examples/mcp-server/probe.ts and sample.ts; artifact-level URIs pending).
  await recordRevision("sdk", sdk)
  await command(["nix", "develop", "-c", "just", "build"], sdk)
  const archive = join(evidence, "kansoku-mcp.tgz")
  await command(["bun", "pm", "pack", "--filename", archive], join(sdk, "packages/kansoku-mcp"))
  const example = join(evidence, "sample")
  const modules = join(example, "node_modules")
  const installed = join(modules, "kansoku-mcp")
  mkdirSync(installed, { recursive: true })
  await command(["tar", "-xf", archive, "--strip-components=1", "-C", installed], example)
  const official = join(sdk, "examples/mcp-server/node_modules/@modelcontextprotocol")
  if (!existsSync(official))
    throw new Error("Install the SDK's frozen sample dependencies before running this gate")
  symlinkSync(official, join(modules, "@modelcontextprotocol"), "dir")
  for (const name of ["sample.ts", "probe.ts"]) {
    copyFileSync(join(sdk, "examples/mcp-server", name), join(example, name))
  }
  const summary = await command(
    ["bun", "probe.ts", "--journey"],
    example,
    {
      ...cleanEnv,
      KANSOKU_MCP_ENDPOINT: baseUrl,
      KANSOKU_MCP_WRITE_KEY: write,
      KANSOKU_MCP_SERVER: sampleServer,
    },
    60_000,
  )
  assert.deepEqual(JSON.parse(summary.trim().split("\n").at(-1)!), {
    calls: 3,
    failedCalls: 1,
    linkedCalls: 2,
    observedSessions: 1,
  })
}

async function verifyJourney(baseUrl: string, token: string, emptyToken: string, day: string) {
  const from = day
  const to = new Date(Date.parse(day) + 86_400_000).toISOString().slice(0, 10)
  const selection = { from, to, server: sampleServer }
  const client = createKansokuClient({ baseUrl, token, fetch: boundedFetch })
  await settled(
    () => client.mcp.overview(selection),
    (value) => value.totals.calls === 3,
  )
  const path = new URL("/mcp/overview", baseUrl)
  path.search = new URLSearchParams(selection).toString()
  const res = await boundedFetch(path, { headers: { Authorization: "Bearer " + token } })
  assert.equal(res.status, 200)
  assert.match(res.headers.get("Content-Type") ?? "", /^application\/json/)
  const overview = await res.json()
  const { calls, failedCalls, failureRate, linkedCalls, observedSessions } = overview.totals
  assert.deepEqual(
    { calls, failedCalls, failureRate, linkedCalls, observedSessions },
    {
      calls: 3,
      failedCalls: 1,
      failureRate: 1 / 3,
      linkedCalls: 2,
      observedSessions: 1,
    },
  )
  const sessions = await client.mcp.sessions(selection)
  assert.equal(sessions.edges.length, 1)
  const { sessionId } = sessions.edges[0]!.node
  const timeline = (await client.mcp.sessionEvents(sessionId, selection)).edges.map(
    ({ node }) => node,
  )
  const callsInSession = timeline.filter((node) => node.eventName === "mcp_tool_call")
  assert.deepEqual(
    callsInSession.map((node) => [node.toolName, node.outcome]),
    [
      ["search", "success"],
      ["search", "tool_error"],
    ],
  )
  assert.equal(callsInSession[1]!.errorKind, undefined)
  const failure = await client.mcp.breakdown({ ...selection, by: "errorKind", tool: "search" })
  assert.equal(failure.groups.length, 1)
  assert.equal(failure.groups[0]?.label, null)
  assert.equal(failure.groups[0]?.count, 1)
  const emptyClient = createKansokuClient({ baseUrl, token: emptyToken, fetch: boundedFetch })
  const empty = await emptyClient.mcp.overview(selection)
  assert.equal(empty.totals.calls, 0)
  assert.equal(empty.totals.failureRate, null)
  assert.equal(empty.totals.p95Ms, null)
  assert.deepEqual((await emptyClient.mcp.sessions(selection)).edges, [])
  await assert.rejects(
    emptyClient.mcp.sessionEvents(sessionId, selection),
    (error) => error instanceof KansokuError && error.code === "mcp_session_not_found",
  )
  writeFileSync(
    join(evidence, "operator-report.json"),
    JSON.stringify({ selection, overview, sessions, timeline, failure, empty }, null, 2),
  )
  console.log("Packaged SDK calls verified over the public API", {
    calls,
    failedCalls,
    failureRate,
    linkedCalls,
    observedSessions,
  })
  return sessionId
}

async function availablePort() {
  const socket = createServer()
  return new Promise<number>((resolvePort, reject) => {
    socket.once("error", reject)
    socket.listen(0, "127.0.0.1", () => {
      const address = socket.address()
      assert.ok(typeof address === "object" && address)
      socket.close((error) => (error ? reject(error) : resolvePort(address.port)))
    })
  })
}

async function runBrowser(baseUrl: string, token: string, empty: string, sessionId: string) {
  const uiRoot = resolve(web, "../..")
  await recordRevision("dashboard", uiRoot)
  await command(["bun", "run", "build"], uiRoot)
  const port = await availablePort()
  const ui = `http://127.0.0.1:${port}`
  const server = start(["node", ".output/server/index.mjs"], web, {
    ...cleanEnv,
    NODE_ENV: "production",
    HOST: "127.0.0.1",
    PORT: String(port),
    KANSOKU_CONNECTIONS: JSON.stringify([
      { id: "instrumented", name: "Instrumented account", baseUrl, token },
      { id: "empty", name: "Empty account", baseUrl, token: empty },
    ]),
  })
  const output = new Response(server.stdout)
    .text()
    .then((text) => writeFileSync(join(evidence, "ui.log"), text))
  const deadline = Date.now() + 30_000
  for (;;) {
    assert.equal(server.exitCode, null, "owned production UI stopped before readiness")
    try {
      const res = await fetch(ui + "/mcp-analytics", { signal: AbortSignal.timeout(2000) })
      if (res.ok) {
        const html = await res.text()
        assert.ok(
          !html.includes(token) && !html.includes(empty),
          "service credential in initial HTML",
        )
        break
      }
      await res.body?.cancel()
    } catch (error) {
      if (error instanceof assert.AssertionError) throw error
    }
    if (Date.now() > deadline) throw new Error("Owned production UI readiness expired")
    await Bun.sleep(200)
  }
  try {
    const result = await command(
      [
        "bun",
        "run",
        "test:e2e:real",
        "mcp-analytics.spec.ts",
        "--output",
        join(evidence, "browser"),
      ],
      web,
      {
        ...cleanEnv,
        PLAYWRIGHT_BASE_URL: ui,
        KANSOKU_MCP_BROWSER_SERVER: sampleServer,
        KANSOKU_MCP_BROWSER_SESSION: sessionId,
        KANSOKU_MCP_BACKEND_ORIGIN: baseUrl,
      },
      180_000,
    )
    assert.match(result, /1 passed/)
    writeFileSync(join(evidence, "browser.log"), result)
    console.log(result)
    if (process.argv.includes("--all-real")) {
      const legacy = await command(
        [
          "bun",
          "run",
          "test:e2e:real",
          "session.spec.ts",
          "--output",
          join(evidence, "legacy-browser"),
        ],
        web,
        {
          ...cleanEnv,
          PLAYWRIGHT_BASE_URL: ui,
          KANSOKU_BASE_URL: baseUrl,
          KANSOKU_SERVICE_TOKEN: token,
        },
        600_000,
      )
      writeFileSync(join(evidence, "legacy-browser.log"), legacy)
    }
  } finally {
    server.kill("SIGTERM")
    await output
  }
}

function onSignal() {
  for (const child of [...children].reverse()) {
    if (child.exitCode === null) child.kill("SIGTERM")
  }
  process.exitCode = 1
}
process.once("SIGTERM", onSignal)
process.once("SIGINT", onSignal)

try {
  await recordRevision("server", checkout)
  const binAt = process.argv.indexOf("--bin")
  const binaries =
    binAt >= 0
      ? resolve(process.argv[binAt + 1]!)
      : join(
          (
            JSON.parse(
              await command(["nix", "build", ".#kansoku-server", "--no-link", "--json"], checkout),
            ) as { outputs: { out: string } }[]
          )[0]!.outputs.out,
          "bin",
        )
  const service = start(
    [
      "nix",
      "develop",
      "-c",
      "python3",
      "-u",
      join(web, "scripts/mcp-owned-service.py"),
      checkout,
      binaries,
      evidence,
    ],
    checkout,
  )
  const { baseUrl, write, service: token, empty } = await ready(service)
  await verifySeed(baseUrl, write, token)
  if (!process.argv.includes("--seed-only")) {
    const day = new Date().toISOString().slice(0, 10)
    await produceFromPack(baseUrl, write)
    const sessionId = await verifyJourney(baseUrl, token, empty, day)
    await runBrowser(baseUrl, token, empty, sessionId)
  }
} finally {
  for (const child of children.reverse()) {
    if (child.exitCode !== null) continue
    child.stdin.end()
    const timeout = setTimeout(() => {
      child.kill("SIGTERM")
    }, 15_000)
    await child.exited
    clearTimeout(timeout)
  }
}
