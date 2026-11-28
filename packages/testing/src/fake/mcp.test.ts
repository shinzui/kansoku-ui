import { createKansokuClient, mcpObservation } from "@kansoku-ui/api"
import { expect, it } from "vitest"

import { createFakeHandler } from "./server"

const selection = { from: "2026-11-26", to: "2026-11-28", server: "docs" }

it("keeps MCP queries service-token scoped and distinguishes empty accounts", async () => {
  const fake = createFakeHandler({ now: () => new Date("2026-11-28T12:00:00Z") })
  const open = (token: string) =>
    createKansokuClient({
      baseUrl: "http://fake",
      token,
      fetch: ((input, init) => fake.fetch(new Request(input, init))) as typeof fetch,
    })
  await expect(open("ksk_w_demo").mcp.overview(selection)).rejects.toMatchObject({ status: 403 })
  await expect(open("unconfigured").mcp.overview(selection)).rejects.toMatchObject({ status: 401 })
  await expect(open("ksk_s_mcp_empty").mcp.overview(selection)).resolves.toMatchObject({
    totals: { calls: 0, failureRate: null, p95Ms: null },
  })
  await expect(open("ksk_s_demo").mcp.overview(selection)).resolves.toMatchObject({
    totals: { calls: 4, failureRate: 0.25, p95Ms: 670 },
  })
})

it("only projects approved observation fields at the client boundary", () => {
  const payload = {
    eventId: "c0decafe-0000-4000-8000-000000000001",
    eventName: "mcp_tool_call",
    occurredAt: "2026-11-28T12:00:00.000Z",
    toolName: "search",
    outcome: "success",
  }
  expect(
    mcpObservation.parse({
      ...payload,
      userId: "private",
      context: { private: true },
      properties: {},
    }),
  ).toEqual(payload)
})
