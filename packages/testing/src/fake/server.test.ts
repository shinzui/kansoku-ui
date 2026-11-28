import {
  type Cohort,
  cohort,
  connectionOf,
  metricResult,
  problemDetails,
  relayPageError,
  savedAnalysis,
  savedMetric,
  schemaCatalog,
} from "@kansoku-ui/api"
import { beforeEach, describe, expect, it } from "vitest"
import { z } from "zod"

import retentionFixture from "../../fixtures/retention.json"
import {
  FIXTURE_COHORTS,
  FIXTURE_DEFINITIONS,
  PROBLEM_REQUESTS,
  SUCCESS_REQUESTS,
} from "../scripts/requests"
import { fractionOf } from "./query"
import { createFakeHandler, type FakeHandler } from "./server"

const TOKEN = "ksk_s_secret_token"
const RANGE = "from=2026-07-01&to=2026-07-31"

let fake: FakeHandler

function call(path: string, init: RequestInit & { token?: string | null } = {}) {
  const { token = TOKEN, ...rest } = init
  const headers = new Headers(rest.headers)
  if (token) headers.set("Authorization", `Bearer ${token}`)
  return fake.fetch(new Request(`http://fake.test${path}`, { ...rest, headers }))
}

const send = (path: string, method: string, body: unknown) =>
  call(path, {
    method,
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
  })

async function codeOf(response: Response, status = 400) {
  expect(response.status).toBe(status)
  expect(response.headers.get("content-type")).toBe("application/problem+json")
  return problemDetails.parse(await response.json()).code
}

beforeEach(() => {
  fake = createFakeHandler()
})

describe("authentication and health", () => {
  it("answers health without a token", async () => {
    const response = await call("/health/live", { token: null })
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ status: "ok", check: "all", failingSince: null })
  })

  it("rejects a missing credential with 401 and a write key with 403", async () => {
    const path = `/metrics/events?${RANGE}`
    expect(await codeOf(await call(path, { token: null }), 401)).toBe("unauthorized")
    expect(await codeOf(await call(path, { token: "nope" }), 401)).toBe("unauthorized")
    expect(await codeOf(await call(path, { token: "ksk_w_writer" }), 403)).toBe("forbidden")
    const viaKey = await call(path, { token: null, headers: { "X-Api-Key": TOKEN } })
    expect(viaKey.status).toBe(200)
  })

  it("toggles readiness and resets it", async () => {
    await send("/__fake/health", "POST", { ready: false })
    const down = await call("/health/ready", { token: null })
    expect(down.status).toBe(503)
    const body = (await down.json()) as { check: string; failingSince: string | null }
    expect(body.check).toBe("clickhouse_query_reachable")
    expect(body.failingSince).not.toBeNull()
    expect((await call("/health/live", { token: null })).status).toBe(200)
    await call("/__fake/reset", { method: "POST" })
    expect((await call("/health/ready", { token: null })).status).toBe(200)
  })

  it("logs requests without ever holding the token", async () => {
    await call(`/metrics/events?${RANGE}`)
    await call("/health/live", { token: null })
    const log = fake.requests()
    expect(log.map((entry) => [entry.path, entry.hasAuthorization])).toEqual([
      ["/metrics/events", true],
      ["/health/live", false],
    ])
    expect(JSON.stringify(log)).not.toContain(TOKEN)
    const served = await (await call("/__fake/requests")).text()
    expect(served).not.toContain(TOKEN)
    expect(JSON.parse(served)).toHaveLength(2)
  })

  it("answers an unknown path with a 404 and a wrong method with a 405", async () => {
    expect(await codeOf(await call("/nope"), 404)).toBe("not_found")
    expect(await codeOf(await call(`/metrics/events?${RANGE}`, { method: "POST" }), 405)).toBe(
      "method_not_allowed",
    )
  })

  it("fails the routes it is told to, until reset", async () => {
    await send("/__fake/fail", "POST", { routes: ["users"] })
    expect(await codeOf(await call(`/metrics/users?${RANGE}`))).toBe("query_resource_limit")
    expect((await call(`/metrics/events?${RANGE}`)).status).toBe(200)
    await call("/__fake/reset", { method: "POST" })
    expect((await call(`/metrics/users?${RANGE}`)).status).toBe(200)
  })

  it("acknowledges ingest without recording anything", async () => {
    const response = await call("/v1/batch", { method: "POST", token: null, body: "{}" })
    expect(response.status).toBe(202)
  })
})

async function bucketsOf(grain: string) {
  const response = await call(`/metrics/events?${RANGE}&timeGrain=${grain}`)
  return metricResult.parse(await response.json()).points.map((point) => point.bucket)
}

describe("metric routes", () => {
  it.each(SUCCESS_REQUESTS)("$name parses as a MetricResult", async ({ path }) => {
    const response = await call(path)
    expect(response.status).toBe(200)
    expect(response.headers.get("content-type")).toBe("application/json;charset=utf-8")
    const body = metricResult.parse(await response.json())
    expect(body.points.length).toBeGreaterThan(0)
  })

  it.each(PROBLEM_REQUESTS.filter(({ name }) => name !== "cohort_not_found"))(
    "$name is reproducible",
    async ({ name, path }) => {
      const response = await call(path)
      const status = name === "metric_not_found" ? 404 : 400
      expect(await codeOf(response, status)).toBe(name)
    },
  )

  it("is byte-identical across repeated requests", async () => {
    for (const { path } of SUCCESS_REQUESTS) {
      expect(await (await call(path)).text()).toBe(await (await call(path)).text())
    }
  })

  it("does not depend on the order of different parameters", async () => {
    const left = await call(`/metrics/events?${RANGE}&groupBy=source`)
    const right = await call("/metrics/events?groupBy=source&to=2026-07-31&from=2026-07-01")
    expect(await left.text()).toBe(await right.text())
  })

  it("changes its values with the filter", async () => {
    const plain = await (await call(`/metrics/events?${RANGE}`)).text()
    const filter = encodeURIComponent('{"dimension":"source","op":"eq","value":"web"}')
    const filtered = await (await call(`/metrics/events?${RANGE}&filter=${filter}`)).text()
    expect(filtered).not.toBe(plain)
  })

  it("narrows a grouped dimension by a filter on it", async () => {
    const filter = encodeURIComponent('{"dimension":"source","op":"eq","value":"web"}')
    const response = await call(`/metrics/events?${RANGE}&groupBy=source&filter=${filter}`)
    const { points } = metricResult.parse(await response.json())
    expect(new Set(points.map((point) => point.group.source))).toEqual(new Set(["web"]))
  })

  it("keeps the empty string and null group values distinct", async () => {
    const response = await call(`/metrics/events?${RANGE}&groupBy=prop:plan`)
    const { points } = metricResult.parse(await response.json())
    const values = new Set(points.map((point) => point.group["prop:plan"]))
    expect(values.has("")).toBe(true)
    expect(values.has(null)).toBe(true)
  })

  it("emits Monday weeks, first-of-month months, and space-separated hours", async () => {
    expect((await bucketsOf("week"))[0]).toBe("2026-06-29")
    expect((await bucketsOf("month"))[0]).toBe("2026-07-01")
    expect((await bucketsOf("hour"))[1]).toBe("2026-07-01 01:00:00")
    expect((await bucketsOf("day"))[0]).toBe("2026-07-01")
  })

  it("accepts the shorthand and OR forms of a filter", async () => {
    const shorthand = encodeURIComponent("prop:plan:eq:pro|prop:plan:eq:enterprise")
    expect((await call(`/metrics/events?${RANGE}&filter=${shorthand}`)).status).toBe(200)
    const or = encodeURIComponent(
      '{"or":[{"dimension":"source","op":"eq","value":"web"},{"dimension":"source","op":"eq","value":"app"}]}',
    )
    expect((await call(`/metrics/events?${RANGE}&filter=${or}`)).status).toBe(200)
  })

  it("rejects nine filters and a repeated scalar parameter", async () => {
    const one = `&filter=${encodeURIComponent("source:eq:web")}`
    expect(await codeOf(await call(`/metrics/events?${RANGE}${one.repeat(9)}`))).toBe(
      "invalid_filter",
    )
    expect(await codeOf(await call(`/metrics/events?${RANGE}&timeGrain=day&timeGrain=week`))).toBe(
      "invalid_query_parameter",
    )
    expect(await codeOf(await call(`/metrics/events?${RANGE}&groupBy=source,host,route`))).toBe(
      "invalid_query_parameter",
    )
  })

  it("accepts session dimensions on page views, users and custom only", async () => {
    const filter = `&filter=${encodeURIComponent("session:channel:eq:organic_search")}`
    expect((await call(`/metrics/page-views?${RANGE}${filter}`)).status).toBe(200)
    expect((await call(`/metrics/users?${RANGE}${filter}`)).status).toBe(200)
    const custom = "&events=page_view&aggregation=unique_count"
    expect((await call(`/metrics/custom?${RANGE}${custom}${filter}`)).status).toBe(200)
    expect(await codeOf(await call(`/metrics/sessions?${RANGE}${filter}`))).toBe("invalid_filter")
    expect(await codeOf(await call(`/metrics/events?${RANGE}&groupBy=session:channel`))).toBe(
      "invalid_query_parameter",
    )
    expect(
      await codeOf(await call(`/metrics/page-views?${RANGE}&groupBy=session:organization`)),
    ).toBe("invalid_query_parameter")
  })

  it("groups page views by a session attribute with that attribute's values", async () => {
    const response = await call(
      `/metrics/page-views?${RANGE}&timeGrain=month&groupBy=route,session:referrer_host`,
    )
    const { points } = metricResult.parse(await response.json())
    const referrers = new Set(points.map((point) => point.group["session:referrer_host"]))
    expect(referrers).toEqual(
      new Set(["google.com", "twitter.com", "news.ycombinator.com", "github.com", null]),
    )
  })

  it("totals the whole range below the sum of the days for distinct users", async () => {
    const custom = `/metrics/custom?${RANGE}&events=page_view&aggregation=unique_count`
    const daily = metricResult.parse(await (await call(`${custom}&timeGrain=day`)).json())
    const whole = metricResult.parse(await (await call(`${custom}&timeGrain=none`)).json())
    const sum = daily.points.reduce((total, point) => total + point.value, 0)
    const peak = Math.max(...daily.points.map((point) => point.value))
    expect(whole.points).toHaveLength(1)
    expect(whole.points[0]?.bucket).toBeNull()
    expect(whole.points[0]?.value).toBeLessThan(sum)
    expect(whole.points[0]?.value).toBeGreaterThanOrEqual(peak)
  })

  it("totals counts as the sum of the days, one point per group", async () => {
    const path = `/metrics/sessions?${RANGE}&groupBy=channel`
    const daily = metricResult.parse(await (await call(`${path}&timeGrain=day`)).json())
    const whole = metricResult.parse(await (await call(`${path}&timeGrain=none`)).json())
    const organic = (points: typeof daily.points) =>
      points
        .filter((point) => point.group.channel === "organic_search")
        .reduce((total, point) => total + point.value, 0)
    expect(whole.points.every((point) => point.bucket === null)).toBe(true)
    expect(whole.points.filter((point) => point.group.channel === "organic_search")).toHaveLength(1)
    expect(organic(whole.points)).toBe(organic(daily.points))
  })

  describe("sessions containing an event", () => {
    const SESSIONS = `/metrics/sessions?${RANGE}&timeGrain=day&measure=count`
    const answer = async (path: string) => metricResult.parse(await (await call(path)).json())
    const total = (points: { value: number }[]) => points.reduce((sum, p) => sum + p.value, 0)

    it("selects a small part of the same sessions, bucket by bucket", async () => {
      const all = await answer(SESSIONS)
      const selected = await answer(`${SESSIONS}&containsEvent=client_error`)
      expect(selected.points).toHaveLength(all.points.length)
      for (const [index, point] of selected.points.entries()) {
        expect(point.value).toBeLessThanOrEqual(all.points[index]?.value ?? 0)
      }
      expect(total(selected.points)).toBeGreaterThan(0)
      expect(total(selected.points) / total(all.points)).toBeLessThan(0.05)
    })

    it("sums the days for the whole range, and has none before capture began", async () => {
      const path = `/metrics/sessions?${RANGE}&measure=count&containsEvent=client_error`
      const daily = await answer(`${path}&timeGrain=day`)
      const whole = await answer(`${path}&timeGrain=none`)
      expect(whole.points).toHaveLength(1)
      expect(whole.points[0]?.value).toBe(total(daily.points))
      const before = "from=2025-06-01&to=2025-06-11&containsEvent=client_error"
      const ungrouped = await answer(`/metrics/sessions?${before}&timeGrain=day`)
      expect(ungrouped.points.length).toBeGreaterThan(0)
      expect(total(ungrouped.points)).toBe(0)
      const grouped = await answer(`/metrics/sessions?${before}&timeGrain=day&groupBy=channel`)
      expect(grouped.points).toHaveLength(0)
      const rate = await answer(`/metrics/sessions?${before}&timeGrain=day&measure=bounce_rate`)
      expect(total(rate.points)).toBe(0)
    })

    it("refuses what kansoku refuses", async () => {
      for (const bad of ["", "a,,b", "Client", Array(21).fill("a").join(",")]) {
        expect(await codeOf(await call(`${SESSIONS}&containsEvent=${bad}`))).toBe(
          "invalid_contains_event",
        )
      }
      expect(await codeOf(await call(`${SESSIONS}&containsEvent=a&containsEvent=b`))).toBe(
        "invalid_query_parameter",
      )
      expect(
        await codeOf(await call(`/metrics/page-views?${RANGE}&containsEvent=client_error`)),
      ).toBe("unsupported_query_parameter")
    })
  })

  it("attributes conversions consistently: converted over the rate is one population", async () => {
    const path = `/metrics/acquisition?${RANGE}&timeGrain=none&conversionEvents=user_registered`
    const converted = metricResult.parse(
      await (await call(`${path}&measure=converted_users`)).json(),
    )
    const rate = metricResult.parse(await (await call(`${path}&measure=conversion_rate`)).json())
    expect(converted.points.length).toBeGreaterThan(0)
    for (const point of converted.points) {
      const match = rate.points.find((other) => other.group.channel === point.group.channel)
      expect(match?.value).toBeGreaterThan(0)
      expect(match?.value).toBeLessThan(1)
      expect(Number.isInteger(point.value)).toBe(true)
    }
  })

  it("requires conversion events exactly for the conversion measures", async () => {
    const acquisition = `/metrics/acquisition?${RANGE}`
    expect(await codeOf(await call(`${acquisition}&measure=converted_users`))).toBe(
      "invalid_conversion_events",
    )
    expect(
      await codeOf(await call(`${acquisition}&measure=users&conversionEvents=user_registered`)),
    ).toBe("invalid_conversion_events")
    expect(
      await codeOf(await call(`${acquisition}&measure=conversion_rate&conversionEvents=a,,b`)),
    ).toBe("invalid_conversion_events")
  })

  it("refuses the whole range where kansoku does", async () => {
    expect(await codeOf(await call(`/metrics/retention?${RANGE}&timeGrain=none`))).toBe(
      "invalid_query_parameter",
    )
    expect(await codeOf(await call(`/metrics/users?${RANGE}&window=rolling7&timeGrain=none`))).toBe(
      "invalid_query_parameter",
    )
    const ratio = "&events=a&aggregation=ratio&denominatorEvents=page_view&timeGrain=none"
    expect(await codeOf(await call(`/metrics/custom?${RANGE}${ratio}`))).toBe("invalid_metric")
  })

  it("rejects a grain the route does not take", async () => {
    expect(await codeOf(await call(`/metrics/conversion?${RANGE}&timeGrain=day`))).toBe(
      "invalid_query_parameter",
    )
    expect(await codeOf(await call(`/metrics/retention?${RANGE}&timeGrain=week`))).toBe(
      "invalid_query_parameter",
    )
    expect(await codeOf(await call(`/metrics/experiments?${RANGE}&timeGrain=hour`))).toBe(
      "invalid_query_parameter",
    )
  })

  it("rejects event filters on a strict funnel and accepts user ones", async () => {
    const steps = "&steps=a,b&mode=strict"
    const event = encodeURIComponent("source:eq:web")
    expect(await codeOf(await call(`/metrics/funnel?${RANGE}${steps}&filter=${event}`))).toBe(
      "invalid_filter",
    )
    const trait = encodeURIComponent("user:plan:eq:pro")
    expect((await call(`/metrics/funnel?${RANGE}${steps}&filter=${trait}`)).status).toBe(200)
  })

  it("omits immature retention offsets and keeps offset zero", async () => {
    const response = await call("/metrics/retention?from=2026-07-01&to=2026-07-10&days=1,7")
    const { points } = metricResult.parse(await response.json())
    const offsetsFor = (cohortDay: string) =>
      points.filter((point) => point.group.cohort === cohortDay).map((point) => point.group.offset)
    expect(offsetsFor("2026-07-01")).toEqual(["0", "1", "7"])
    expect(offsetsFor("2026-07-08")).toEqual(["0", "1"])
    expect(offsetsFor("2026-07-09")).toEqual(["0"])
  })

  it("omits every cumulative offset until the whole horizon has closed", async () => {
    const response = await call(
      "/metrics/retention?from=2026-07-01&to=2026-07-10&days=1,7&mode=on_or_after",
    )
    const { points } = metricResult.parse(await response.json())
    const offsets = points.filter((point) => point.group.cohort === "2026-07-05")
    expect(offsets.map((point) => point.group.offset)).toEqual(["0"])
  })

  it("shapes funnels with cumulative reach, timings, and entries", async () => {
    const steps = "&steps=a,b,c"
    const count = metricResult.parse(await (await call(`/metrics/funnel?${RANGE}${steps}`)).json())
    expect(count.points.map((point) => point.group.index)).toEqual(["1", "2", "3"])
    const values = count.points.map((point) => point.value)
    expect(values).toEqual(values.toSorted((left, right) => right - left))
    const timing = metricResult.parse(
      await (await call(`/metrics/funnel?${RANGE}${steps}&measure=time_to_convert`)).json(),
    )
    expect(timing.points.map((point) => point.group.measure)).toEqual([
      "p50_seconds",
      "p90_seconds",
      "p50_seconds",
      "p90_seconds",
    ])
    const totals = metricResult.parse(
      await (await call(`/metrics/funnel?${RANGE}${steps}&counting=totals`)).json(),
    )
    const entries = totals.points.at(-1)
    expect(entries?.group).toEqual({ step: null, index: null, measure: "entries" })
  })

  it("orders paths by step, then value, folds the rest, and ends with (end)", async () => {
    const response = await call(`/metrics/paths?${RANGE}&start=signup&steps=3&top=2`)
    const { points } = metricResult.parse(await response.json())
    expect(points.every((point) => point.bucket === null)).toBe(true)
    const stepOne = points.filter((point) => point.group.step === "1")
    expect(stepOne.some((point) => point.group.from === "(other)")).toBe(true)
    expect(stepOne.find((point) => point.group.from !== "(other)")?.group.from).toBe("signup")
    const steps = points.map((point) => Number(point.group.step))
    expect(steps).toEqual(steps.toSorted((left, right) => left - right))
    const lastStepRows = points.filter((point) => point.group.step === "3")
    expect(lastStepRows.length).toBeLessThanOrEqual(3)
    const withEnd = await call(`/metrics/paths?${RANGE}&start=signup&steps=2&top=20`)
    const body = metricResult.parse(await withEnd.json())
    expect(body.points.some((point) => point.group.to === "(end)")).toBe(true)
  })

  it("names experiment results and exposes every measure per variant", async () => {
    const exposures = metricResult.parse(
      await (await call(`/metrics/experiments?${RANGE}&experiment=x`)).json(),
    )
    expect(exposures.metric).toBe("experiment_exposures")
    expect(exposures.points[0]?.group).toMatchObject({ experiment: "x" })
    const conversion = metricResult.parse(
      await (await call(`/metrics/experiments/conversion?${RANGE}&experiment=x&event=y`)).json(),
    )
    const measures = new Set(conversion.points.map((point) => point.group.measure))
    expect(measures).toEqual(new Set(["exposed", "converted", "conversion_rate"]))
    const diagnostics = metricResult.parse(
      await (await call(`/metrics/experiments?${RANGE}&measure=diagnostics`)).json(),
    )
    expect(diagnostics.metric).toBe("experiment_diagnostics")
    expect(diagnostics.points[0]?.bucket).toBeNull()
    expect(await codeOf(await call(`/metrics/experiments/conversion?${RANGE}&event=y`))).toBe(
      "invalid_query_parameter",
    )
  })

  it("keeps new + returning + resurrecting and the stickiness ratio coherent", async () => {
    const { points } = metricResult.parse(await (await call(`/metrics/stickiness?${RANGE}`)).json())
    const onFirst = points.filter((point) => point.bucket === "2026-07-01")
    const value = (measure: string) =>
      onFirst.find((point) => point.group.measure === measure)?.value ?? 0
    expect(value("ratio")).toBeCloseTo(value("daily_active") / value("rolling30_active"), 3)
  })

  it("defaults acquisition to channel and feature adoption to the feature property", async () => {
    const acquisition = metricResult.parse(
      await (await call(`/metrics/acquisition?${RANGE}`)).json(),
    )
    expect(acquisition.points[0]?.group).toHaveProperty("channel")
    const adoption = metricResult.parse(
      await (await call(`/metrics/feature-adoption?${RANGE}`)).json(),
    )
    expect(adoption.points[0]?.group).toHaveProperty("prop:feature")
  })
})

describe("cohorts", () => {
  const page = connectionOf(cohort)

  it("creates, reads, updates, pages, and deletes", async () => {
    const created = cohort.parse(
      await (await send("/cohorts", "POST", FIXTURE_COHORTS.behavioural)).json(),
    )
    const staticOne = cohort.parse(
      await (await send("/cohorts", "POST", FIXTURE_COHORTS.static)).json(),
    )
    expect(cohort.parse(await (await call(`/cohorts/${created.id}`)).json())).toEqual(created)

    const renamed = { ...FIXTURE_COHORTS.behavioural, name: "renamed" }
    const updated = cohort.parse(
      await (await send(`/cohorts/${created.id}`, "PUT", renamed)).json(),
    )
    expect(updated.definition.name).toBe("renamed")
    expect(await (await call(`/cohorts/${staticOne.id}`, { method: "DELETE" })).json()).toBe(true)
    expect(await codeOf(await call(`/cohorts/${staticOne.id}`), 404)).toBe("cohort_not_found")
  })

  it("walks Relay pages forward and backward with opaque cursors", async () => {
    const created: Cohort[] = []
    for (const name of ["a", "b", "c"]) {
      const body = await (await send("/cohorts", "POST", { name, kind: "static" })).json()
      created.push(cohort.parse(body))
    }
    const ids = created.map(({ id }) => id).toSorted()
    const first = page.parse(await (await call("/cohorts?first=2")).json())
    expect(first.edges.map((edge) => edge.node.id)).toEqual(ids.slice(0, 2))
    expect(first.pageInfo.hasNextPage).toBe(true)
    expect(first.pageInfo.hasPreviousPage).toBe(false)
    const after = encodeURIComponent(first.pageInfo.endCursor ?? "")
    const second = page.parse(await (await call(`/cohorts?first=2&after=${after}`)).json())
    expect(second.edges.map((edge) => edge.node.id)).toEqual(ids.slice(2))
    expect(second.pageInfo.hasNextPage).toBe(false)
    expect(second.pageInfo.hasPreviousPage).toBe(true)
    const last = page.parse(await (await call("/cohorts?last=1")).json())
    expect(last.edges.map((edge) => edge.node.id)).toEqual(ids.slice(2))
  })

  it("answers paging faults with the Relay error body", async () => {
    const both = await call("/cohorts?first=1&last=1")
    expect(both.status).toBe(400)
    expect(relayPageError.parse(await both.json())).toMatchObject({
      code: "invalid_cursor_arguments",
      parameter: "last",
    })
    const foreign = Buffer.from("d:someid").toString("base64url")
    const wrong = relayPageError.parse(await (await call(`/cohorts?after=${foreign}`)).json())
    expect(wrong.code).toBe("invalid_cursor")
    expect((await call("/cohorts?first=101")).status).toBe(400)
  })

  it("validates definitions", async () => {
    const invalid = async (body: unknown) => codeOf(await send("/cohorts", "POST", body))
    expect(await invalid({ name: "x", kind: "nope" })).toBe("invalid_cohort")
    expect(await invalid({ name: "", kind: "static" })).toBe("invalid_cohort")
    const both = { did: "a", didNot: "b", withinDays: 1 }
    expect(await invalid({ name: "x", kind: "behavioural", conditions: [both] })).toBe(
      "invalid_cohort",
    )
    const trait = { dimension: "prop:plan", op: "eq", value: "pro" }
    expect(await invalid({ name: "x", kind: "behavioural", traits: [trait] })).toBe(
      "invalid_cohort",
    )
    await send("/cohorts", "POST", { name: "dup", kind: "static" })
    expect(await invalid({ name: "dup", kind: "static" })).toBe("invalid_cohort")
  })

  it("preserves a cohort's kind on update", async () => {
    const created = cohort.parse(
      await (await send("/cohorts", "POST", FIXTURE_COHORTS.static)).json(),
    )
    const change = { ...FIXTURE_COHORTS.behavioural, name: FIXTURE_COHORTS.static.name }
    expect(await codeOf(await send(`/cohorts/${created.id}`, "PUT", change))).toBe("invalid_cohort")
  })

  it("replaces static members, deduplicates, and reports the size", async () => {
    const { id } = cohort.parse(
      await (await send("/cohorts", "POST", FIXTURE_COHORTS.static)).json(),
    )
    const members = `/cohorts/${id}/members`
    const replaced = await send(members, "PUT", { userIds: ["bob", "alice", "bob"] })
    expect(await replaced.json()).toEqual({ size: 2 })
    const listed = connectionOf(z.string()).parse(
      await (await call(`${members}?${RANGE}&first=1`)).json(),
    )
    expect(listed.edges[0]?.node).toBe("alice")
    expect(listed.pageInfo.hasNextPage).toBe(true)
    const size = await (await call(`/cohorts/${id}/size?${RANGE}`)).json()
    expect(size).toEqual({ size: 2 })
    const tooMany = Array.from({ length: 50_001 }, (_, index) => `u${index}`)
    expect(await codeOf(await send(members, "PUT", { userIds: tooMany }))).toBe("invalid_cohort")
  })

  it("derives a behavioural cohort's members from the seed, consistently with its size", async () => {
    const { id } = cohort.parse(
      await (await send("/cohorts", "POST", FIXTURE_COHORTS.behavioural)).json(),
    )
    const size = (await (await call(`/cohorts/${id}/size?${RANGE}`)).json()) as { size: number }
    expect(size.size).toBeGreaterThan(0)
    const members = connectionOf(z.string()).parse(
      await (await call(`/cohorts/${id}/members?${RANGE}&first=100`)).json(),
    )
    expect(members.edges.length).toBe(Math.min(size.size, 100))
    expect(await codeOf(await send(`/cohorts/${id}/members`, "PUT", { userIds: ["a"] }))).toBe(
      "invalid_cohort",
    )
  })
})

describe("metric definitions", () => {
  it("creates simple and ratio definitions and runs them by name", async () => {
    const simple = savedMetric.parse(
      await (await send("/metric-definitions", "POST", FIXTURE_DEFINITIONS.simple)).json(),
    )
    const ratio = savedMetric.parse(
      await (await send("/metric-definitions", "POST", FIXTURE_DEFINITIONS.ratio)).json(),
    )
    const listed = connectionOf(savedMetric).parse(
      await (await call("/metric-definitions?first=20")).json(),
    )
    expect(listed.edges.map((edge) => edge.node.id).toSorted()).toEqual(
      [simple.id, ratio.id].toSorted(),
    )
    const run = metricResult.parse(
      await (await call(`/metrics/custom?${RANGE}&metric=paid_revenue`)).json(),
    )
    expect(run.metric).toBe("paid_revenue")
    expect(run.points[0]?.group).toHaveProperty("prop:plan")
    const shares = metricResult.parse(
      await (await call(`/metrics/custom?${RANGE}&metric=paid_share`)).json(),
    )
    expect(shares.points[0]?.bucket).toBeNull()
  })

  it("validates definitions and misses", async () => {
    const invalid = async (body: unknown) => codeOf(await send("/metric-definitions", "POST", body))
    const base = { name: "x", eventNames: ["a"], aggregation: "count", filters: [], groupBy: [] }
    expect(await invalid({ ...base, aggregation: "sum" })).toBe("invalid_metric")
    expect(await invalid({ ...base, eventNames: [] })).toBe("invalid_metric")
    expect(await invalid({ ...base, groupBy: ["a", "b", "c"] })).toBe("invalid_metric")
    expect(
      await invalid({
        name: "r",
        numerator: { ...base, groupBy: ["source"] },
        denominator: base,
      }),
    ).toBe("invalid_metric")
    await send("/metric-definitions", "POST", base)
    expect(await invalid(base)).toBe("invalid_metric")
    expect(
      await codeOf(await call("/metric-definitions/00000000-0000-4000-8000-000000000000"), 404),
    ).toBe("metric_not_found")
  })

  it("rejects mixing a saved metric with ad-hoc parameters", async () => {
    const path = `/metrics/custom?${RANGE}&metric=x&events=a`
    expect(await codeOf(await call(path))).toBe("invalid_metric")
  })

  it("rejects a bucketed ratio", async () => {
    const path = `/metrics/custom?${RANGE}&events=a&aggregation=ratio&denominatorEvents=b&timeGrain=day`
    expect(await codeOf(await call(path))).toBe("invalid_metric")
  })
})

describe("percentiles", () => {
  const P75 = `/metrics/custom?${RANGE}&events=web_vital&aggregation=percentile&property=value`

  it("answers an ad-hoc percentile by day that grows with the quantile", async () => {
    const p75 = metricResult.parse(await (await call(`${P75}&quantile=0.75`)).json())
    const p95 = metricResult.parse(await (await call(`${P75}&quantile=0.95`)).json())
    expect(p75.points.length).toBeGreaterThan(0)
    expect(p75.points.some((point) => !Number.isInteger(point.value))).toBe(true)
    expect(p95.points.length).toBe(p75.points.length)
    for (const [index, point] of p75.points.entries()) {
      expect(p95.points[index]?.bucket).toBe(point.bucket)
      expect(p95.points[index]?.value).toBeGreaterThan(point.value)
    }
  })

  it("answers one point per group for the whole range", async () => {
    const whole = metricResult.parse(
      await (await call(`${P75}&quantile=0.75&timeGrain=none&groupBy=route`)).json(),
    )
    expect(whole.points.length).toBeGreaterThan(1)
    expect(whole.points.every((point) => point.bucket === null)).toBe(true)
    expect(new Set(whole.points.map((point) => point.group.route)).size).toBe(whole.points.length)
  })

  it("rejects what kansoku rejects", async () => {
    const custom = `/metrics/custom?${RANGE}&events=web_vital`
    const codes = async (query: string) => codeOf(await call(`${custom}&${query}`))
    expect(await codes("aggregation=percentile&quantile=0.75")).toBe("invalid_metric")
    expect(await codes("aggregation=percentile&property=value")).toBe("invalid_metric")
    expect(await codes("aggregation=percentile&property=value&quantile=0")).toBe("invalid_metric")
    expect(await codes("aggregation=percentile&property=value&quantile=1")).toBe("invalid_metric")
    expect(await codes("aggregation=percentile&property=value&quantile=abc")).toBe(
      "invalid_query_parameter",
    )
    expect(await codes("aggregation=sum&property=value&quantile=0.75")).toBe("invalid_metric")
    expect(await codes("aggregation=ratio&denominatorEvents=page_view&quantile=0.5")).toBe(
      "invalid_metric",
    )
    expect(
      await codes(
        "aggregation=count&denominatorEvents=page_view&denominatorAggregation=percentile",
      ),
    ).toBe("invalid_metric")
    expect(await codes("aggregation=percentile&property=value&denominatorEvents=page_view")).toBe(
      "invalid_metric",
    )
  })

  it("saves a percentile definition with its quantile and runs it by name", async () => {
    const body = {
      name: "lcp_p75",
      eventNames: ["web_vital"],
      aggregation: "percentile",
      aggregationProperty: "value",
      quantile: 0.75,
      filters: ["prop:metric:eq:LCP"],
      groupBy: [],
      timeGrain: "day",
    }
    const saved = savedMetric.parse(await (await send("/metric-definitions", "POST", body)).json())
    const read = savedMetric.parse(await (await call(`/metric-definitions/${saved.id}`)).json())
    expect(read.definition).toMatchObject({ aggregation: "percentile", quantile: 0.75 })
    const run = metricResult.parse(
      await (await call(`/metrics/custom?${RANGE}&metric=lcp_p75`)).json(),
    )
    expect(run.points.length).toBeGreaterThan(0)
    expect(await codeOf(await call(`/metrics/custom?${RANGE}&metric=lcp_p75&quantile=0.95`))).toBe(
      "invalid_metric",
    )
    const invalid = async (definition: unknown) =>
      codeOf(await send("/metric-definitions", "POST", definition))
    expect(await invalid({ ...body, name: "a", quantile: undefined })).toBe("invalid_metric")
    expect(await invalid({ ...body, name: "b", quantile: 1 })).toBe("invalid_metric")
    expect(await invalid({ ...body, name: "c", aggregation: "count" })).toBe("invalid_metric")
    const side = { ...body, timeGrain: null }
    expect(await invalid({ name: "d", numerator: side, denominator: side })).toBe("invalid_metric")
  })
})

describe("diagnostic events", () => {
  const errors = (range: string, extra = "") =>
    call(`/metrics/custom?${range}&events=client_error&aggregation=count${extra}`).then(
      async (response) => metricResult.parse(await response.json()),
    )

  it("has no errors before capture began, and rare ones after", async () => {
    const before = await errors("from=2025-06-01&to=2025-07-01")
    expect(before.points.length).toBe(30)
    expect(before.points.every((point) => point.value === 0)).toBe(true)
    const after = await errors(RANGE)
    const total = after.points.reduce((sum, point) => sum + point.value, 0)
    expect(total).toBeGreaterThan(0)
    const views = metricResult.parse(
      await (await call(`/metrics/custom?${RANGE}&events=page_view&aggregation=count`)).json(),
    )
    expect(total).toBeLessThan(views.points.reduce((sum, point) => sum + point.value, 0))
  })

  it("groups errors by their sanitized message and type", async () => {
    const byMessage = await errors(RANGE, "&groupBy=prop:message&timeGrain=none")
    const messages = byMessage.points.map((point) => point.group["prop:message"])
    expect(messages).toContain("Failed to fetch")
    const byType = await errors(RANGE, "&groupBy=prop:type&timeGrain=none")
    expect(byType.points.map((point) => point.group["prop:type"])).toContain("TypeError")
  })

  it("counts fewer people than errors, and only the days since capture began", async () => {
    const people = (range: string) =>
      call(
        `/metrics/custom?${range}&events=client_error&aggregation=unique_count&timeGrain=none`,
      ).then(async (response) => metricResult.parse(await response.json()).points[0]?.value ?? 0)
    const whole = await errors(RANGE, "&timeGrain=none")
    expect(await people(RANGE)).toBeLessThan(whole.points[0]?.value ?? 0)
    // Straddling the date: the December half adds nothing.
    expect(await people("from=2025-12-15&to=2026-01-15")).toBeGreaterThan(0)
    expect(await people("from=2025-11-15&to=2025-12-15")).toBe(0)
    const straddle = await errors("from=2025-12-15&to=2026-01-15", "&timeGrain=day")
    const december = straddle.points.filter((point) => (point.bucket ?? "") < "2026-01-01")
    expect(december.every((point) => point.value === 0)).toBe(true)
    expect(straddle.points.some((point) => point.value > 0)).toBe(true)
    const wholeStraddle = await errors("from=2025-12-15&to=2026-01-15", "&timeGrain=none")
    expect(wholeStraddle.points[0]?.value).toBe(
      straddle.points.reduce((sum, point) => sum + point.value, 0),
    )
  })

  it("agrees with itself across grains, and never has more people than errors", async () => {
    const byDay = await errors(RANGE, "&timeGrain=day")
    const byWeek = await errors(RANGE, "&timeGrain=week")
    const total = (answer: { points: { value: number }[] }) =>
      answer.points.reduce((sum, point) => sum + point.value, 0)
    expect(total(byWeek)).toBe(total(byDay))
    const route = "&groupBy=route&timeGrain=none"
    const perRoute = await errors(RANGE, route)
    const people = metricResult.parse(
      await (
        await call(`/metrics/custom?${RANGE}&events=client_error&aggregation=unique_count${route}`)
      ).json(),
    )
    for (const point of perRoute.points) {
      const seen = people.points.find((row) => row.group.route === point.group.route)
      expect(seen?.value).toBeGreaterThan(0)
      expect(seen?.value).toBeLessThanOrEqual(point.value)
    }
  })

  it("gives each vital plausible p75s that cross its boundaries, and two rare pages", async () => {
    const vital = async (metric: string, extra = "") =>
      metricResult.parse(
        await (
          await call(
            `/metrics/custom?${RANGE}&events=web_vital&aggregation=percentile&property=value&quantile=0.75&timeGrain=none&groupBy=route&filter=prop:metric:eq:${metric}${extra}`,
          )
        ).json(),
      )
    const lcp = (await vital("LCP")).points.map((point) => point.value)
    expect(Math.min(...lcp)).toBeGreaterThan(1500)
    expect(Math.max(...lcp)).toBeLessThan(5000)
    expect(lcp.some((value) => value <= 2500)).toBe(true)
    expect(lcp.some((value) => value > 2500)).toBe(true)
    const cls = (await vital("CLS")).points.map((point) => point.value)
    expect(Math.max(...cls)).toBeLessThan(0.4)
    const samples = metricResult.parse(
      await (
        await call(
          `/metrics/custom?${RANGE}&events=web_vital&aggregation=count&timeGrain=none&groupBy=route&filter=prop:metric:eq:LCP`,
        )
      ).json(),
    )
    const of = (route: string) => samples.points.find((point) => point.group.route === route)?.value
    expect(of("/careers")).toBeLessThan(5)
    expect(of("/contact")).toBeLessThan(5)
    expect(of("/")).toBeGreaterThan(100)
  })

  it("has no percentile point before capture began", async () => {
    const answer = metricResult.parse(
      await (
        await call(
          "/metrics/custom?from=2025-06-01&to=2025-07-01&events=web_vital&aggregation=percentile&property=value&quantile=0.75",
        )
      ).json(),
    )
    expect(answer.points).toEqual([])
  })
})

describe("schema catalog", () => {
  it("serves the vendored contract without a token", async () => {
    const response = await call("/v1/schemas", { token: null })
    expect(response.status).toBe(200)
    expect(response.headers.get("content-type")).toBe("application/json;charset=utf-8")
    const catalog = schemaCatalog.parse(await response.json())
    expect(catalog.catalogVersion).toBe(6)
    expect(Object.keys(catalog.events)).toContain("page_view")
  })
})

describe("a cohort's coherent story", () => {
  async function cohortOf(name: string): Promise<string> {
    const response = await call("/cohorts", {
      method: "POST",
      body: JSON.stringify({ ...FIXTURE_COHORTS.static, name }),
      headers: { "Content-Type": "application/json" },
    })
    return ((await response.json()) as Cohort).id
  }
  async function points(path: string) {
    const response = await call(path)
    expect(response.status).toBe(200)
    return metricResult.parse(await response.json()).points
  }
  const filter = (op: string, id: string) => `filter=${encodeURIComponent(`cohort:${op}:${id}`)}`
  const byBucket = (rows: { bucket: string | null; value: number }[]) =>
    new Map(rows.map((row) => [row.bucket, row.value]))

  it("keeps a filtered answer at or below the unfiltered one, at every bucket", async () => {
    const id = await cohortOf("subset")
    const all = byBucket(await points(`/metrics/events?${RANGE}`))
    const some = await points(`/metrics/events?${RANGE}&${filter("eq", id)}`)
    expect(some).toHaveLength(all.size)
    for (const row of some) {
      expect(row.value).toBeLessThanOrEqual(all.get(row.bucket) ?? 0)
      expect(row.value).toBeGreaterThan(0)
    }
  })

  it("adds eq and neq up to the whole, within rounding", async () => {
    const id = await cohortOf("whole")
    const all = await points(`/metrics/events?${RANGE}`)
    const inside = byBucket(await points(`/metrics/events?${RANGE}&${filter("eq", id)}`))
    const outside = byBucket(await points(`/metrics/events?${RANGE}&${filter("neq", id)}`))
    for (const row of all) {
      const sum = (inside.get(row.bucket) ?? 0) + (outside.get(row.bucket) ?? 0)
      expect(Math.abs(sum - row.value)).toBeLessThanOrEqual(1)
    }
  })

  it("splits a grouping by the cohort's own fraction, adding up to the whole", async () => {
    const id = await cohortOf("split")
    const rows = await points(`/metrics/users?${RANGE}&groupBy=cohort:${id}`)
    const total = (value: string) =>
      rows
        .filter((row) => row.group[`cohort:${id}`] === value)
        .reduce((sum, row) => sum + row.value, 0)
    const share = total("in") / (total("in") + total("out"))
    expect(Math.abs(share - fractionOf(id))).toBeLessThan(0.02)
    const whole = await points(`/metrics/users?${RANGE}`)
    const sum = whole.reduce((all, row) => all + row.value, 0)
    expect(Math.abs(total("in") + total("out") - sum)).toBeLessThanOrEqual(whole.length)
  })

  it("agrees between a filter and a grouping, whichever way it was asked", async () => {
    const id = await cohortOf("agrees")
    const filtered = await points(`/metrics/users?${RANGE}&${filter("eq", id)}`)
    const grouped = await points(`/metrics/users?${RANGE}&groupBy=cohort:${id}`)
    const inside = grouped.filter((row) => row.group[`cohort:${id}`] === "in")
    expect(inside.map((row) => row.value)).toEqual(filtered.map((row) => row.value))
  })

  it("gives one point per group for a one-day rolling window split by a cohort", async () => {
    const id = await cohortOf("overlap")
    const rows = await points(
      `/metrics/users?from=2026-07-01&to=2026-07-02&window=rolling30&groupBy=cohort:${id}`,
    )
    expect(rows.map((row) => row.group[`cohort:${id}`])).toEqual(["in", "out"])
  })

  it("makes a filtered funnel's first step no larger than the unfiltered one", async () => {
    const id = await cohortOf("funnel")
    const steps = "steps=signup_started,signup_completed"
    const first = (rows: { group: Record<string, string | null>; value: number }[]) =>
      rows.find((row) => row.group.index === "1")?.value ?? Number.NaN
    const all = first(await points(`/metrics/funnel?${RANGE}&${steps}`))
    const some = first(await points(`/metrics/funnel?${RANGE}&${steps}&${filter("eq", id)}`))
    expect(some).toBeLessThanOrEqual(all)
  })

  it("does not let a cohort change another dimension's split", async () => {
    const id = await cohortOf("two")
    const rows = await points(`/metrics/events?${RANGE}&groupBy=source,cohort:${id}`)
    const plain = await points(`/metrics/events?${RANGE}&groupBy=source`)
    const totalOf = (source: string, list: typeof rows) =>
      list.filter((row) => row.group.source === source).reduce((sum, row) => sum + row.value, 0)
    const buckets = new Set(plain.map((row) => row.bucket)).size
    expect(Math.abs(totalOf("web", rows) - totalOf("web", plain))).toBeLessThanOrEqual(buckets)
  })

  it("answers cohort_not_found for a cohort that does not exist", async () => {
    const unknown = "00000000-0000-4000-8000-00000000dead"
    expect(await codeOf(await call(`/metrics/events?${RANGE}&${filter("eq", unknown)}`), 404)).toBe(
      "cohort_not_found",
    )
    expect(
      await codeOf(await call(`/metrics/events?${RANGE}&groupBy=cohort:${unknown}`), 404),
    ).toBe("cohort_not_found")
  })

  it("derives a cohort's fraction from its id alone, within its documented range", () => {
    const first = fractionOf("a")
    expect(fractionOf("a")).toBe(first)
    for (const id of ["a", "b", "c", "d", "e", "f"]) {
      expect(fractionOf(id)).toBeGreaterThanOrEqual(0.15)
      expect(fractionOf(id)).toBeLessThan(0.6)
    }
  })
})

describe("saved analyses", () => {
  const analysisPage = connectionOf(savedAnalysis)
  const funnel = {
    name: "  Visit to signup  ",
    description: "From any page view to a signup",
    kind: "funnel",
    documentVersion: 1,
    document: { tab: "funnel", range: { preset: "last-30-days" }, state: { steps: ["a", "b"] } },
  }
  const create = async (body: unknown) =>
    savedAnalysis.parse(await (await send("/analyses", "POST", body)).json())
  const list = async (query = "") =>
    analysisPage.parse(await (await call(`/analyses${query}`)).json())
  const names = (page: z.infer<typeof analysisPage>) => page.edges.map((edge) => edge.node.name)

  it("creates, reads, replaces and deletes with revisions", async () => {
    const response = await send("/analyses", "POST", funnel)
    expect(response.status).toBe(200)
    const raw = (await response.json()) as { revision: unknown }
    // As kansoku delivered IR-19: the revision is a JSON integer.
    expect(raw.revision).toBe(1)
    const created = savedAnalysis.parse(raw)
    expect(created).toMatchObject({ name: "Visit to signup", kind: "funnel", revision: "1" })
    expect(created.document).toEqual(funnel.document)
    const read = savedAnalysis.parse(await (await call(`/analyses/${created.id}`)).json())
    expect(read).toEqual(created)

    const replaced = savedAnalysis.parse(
      await (
        await send(`/analyses/${created.id}`, "PUT", { ...funnel, name: "Renamed", revision: 1 })
      ).json(),
    )
    expect(replaced).toMatchObject({ name: "Renamed", revision: "2", createdAt: created.createdAt })

    const stale = await send(`/analyses/${created.id}`, "PUT", { ...funnel, revision: "1" })
    expect(await codeOf(stale, 409)).toBe("analysis_revision_conflict")
    expect(
      await codeOf(await call(`/analyses/${created.id}?revision=1`, { method: "DELETE" }), 409),
    ).toBe("analysis_revision_conflict")
    const kept = savedAnalysis.parse(await (await call(`/analyses/${created.id}`)).json())
    expect(kept.name).toBe("Renamed")

    const deleted = await call(`/analyses/${created.id}?revision=2`, { method: "DELETE" })
    expect(deleted.status).toBe(200)
    expect(await deleted.json()).toBe(true)
    expect(await codeOf(await call(`/analyses/${created.id}`), 404)).toBe("analysis_not_found")
    expect(
      await codeOf(await call(`/analyses/${created.id}?revision=2`, { method: "DELETE" }), 404),
    ).toBe("analysis_not_found")
  })

  it("lists the most recently updated first, and a replace moves an analysis to the front", async () => {
    const first = await create({ ...funnel, name: "first" })
    await create({ ...funnel, name: "second" })
    await create({ ...funnel, name: "third" })
    expect(names(await list())).toEqual(["third", "second", "first"])
    await send(`/analyses/${first.id}`, "PUT", { ...funnel, name: "first", revision: "1" })
    expect(names(await list())).toEqual(["first", "third", "second"])
  })

  it("filters by kind across pages with stable cursors", async () => {
    for (const [index, kind] of ["funnel", "trends", "funnel", "retention", "funnel"].entries()) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- creation order is the list order
      await create({ ...funnel, kind, name: `${kind} ${index}` })
    }
    const one = await list("?kind=funnel&first=2")
    expect(names(one)).toEqual(["funnel 4", "funnel 2"])
    expect(one.pageInfo.hasNextPage).toBe(true)
    const two = await list(`?kind=funnel&first=2&after=${one.pageInfo.endCursor}`)
    expect(names(two)).toEqual(["funnel 0"])
    expect(two.pageInfo.hasNextPage).toBe(false)
    expect(await codeOf(await call("/analyses?kind=paths"))).toBe("invalid_query_parameter")
  })

  it("validates the envelope and names the field", async () => {
    const rejected = async (body: unknown) => {
      const response = await send("/analyses", "POST", body)
      expect(await codeOf(response)).toBe("invalid_analysis")
      return problemDetails.parse(await (await send("/analyses", "POST", body)).json()).detail
    }
    expect(await rejected({ ...funnel, name: "   " })).toContain("name")
    expect(await rejected({ ...funnel, name: "x".repeat(121) })).toContain("name")
    expect(await rejected({ ...funnel, description: "x".repeat(501) })).toContain("description")
    expect(await rejected({ ...funnel, kind: "paths" })).toContain("kind")
    expect(await rejected({ ...funnel, documentVersion: 0 })).toContain("documentVersion")
    expect(await rejected({ ...funnel, documentVersion: 1.5 })).toContain("documentVersion")
    for (const document of [[], "text", null]) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- one rejection at a time
      expect(await rejected({ ...funnel, document })).toContain("document")
    }
    expect(await rejected({ ...funnel, document: { blob: "x".repeat(32_768) } })).toContain(
      "document",
    )
    const saved = await create(funnel)
    const missing = await send(`/analyses/${saved.id}`, "PUT", funnel)
    expect(await codeOf(missing)).toBe("invalid_analysis")
    expect(await codeOf(await call(`/analyses/${saved.id}`, { method: "DELETE" }))).toBe(
      "invalid_analysis",
    )
  })

  it("refuses an analysis beyond the account's limit", async () => {
    fake = createFakeHandler({ analysisLimit: 2 })
    await create(funnel)
    await create(funnel)
    expect(await codeOf(await send("/analyses", "POST", funnel), 409)).toBe(
      "analysis_limit_reached",
    )
  })

  it("requires a service token", async () => {
    expect(await codeOf(await call("/analyses", { token: null }), 401)).toBe("unauthorized")
    expect(await codeOf(await call("/analyses", { token: "ksk_w_key" }), 403)).toBe("forbidden")
  })

  it("answers 404 for the whole resource after /__fake/absent, until a reset", async () => {
    const saved = await create(funnel)
    await send("/__fake/absent", "POST", { routes: ["/analyses"] })
    expect(await codeOf(await call("/analyses"), 404)).toBe("not_found")
    expect(await codeOf(await call(`/analyses/${saved.id}`), 404)).toBe("not_found")
    expect(await codeOf(await send("/analyses", "POST", funnel), 404)).toBe("not_found")
    expect((await call("/metric-definitions")).status).toBe(200)
    await call("/__fake/reset", { method: "POST" })
    expect((await call("/analyses")).status).toBe(200)
  })
})

describe("retention periods and separate events (kansoku's IR-20)", () => {
  const answer = async (query: string) =>
    metricResult.parse(await (await call(`/metrics/retention?${query}`)).json())
  const cell = (result: z.infer<typeof metricResult>, cohort: string, offset: number) =>
    result.points.find(
      (point) => point.group.cohort === cohort && point.group.offset === String(offset),
    )?.value
  const WEEKLY = "from=2026-06-01&to=2026-07-31&period=week&days=1,2,3,4,5,6,7"

  it("labels weekly cohorts by their Monday and leaves out weeks not yet closed", async () => {
    const result = await answer(WEEKLY)
    const cohorts = [...new Set(result.points.map((point) => point.group.cohort))]
    expect(cohorts[0]).toBe("2026-06-01")
    expect(cohorts.at(-1)).toBe("2026-07-27")
    expect(cohorts).toHaveLength(9)
    // The week after 2026-07-20 ends on 2026-08-03, after `to`.
    expect(cell(result, "2026-07-20", 1)).toBeUndefined()
    expect(cell(result, "2026-07-13", 1)).toBeDefined()
  })

  it("matures a month only once it has wholly closed", async () => {
    const until = (to: string) =>
      answer(`from=2026-06-01&to=${to}&period=month&days=1`).then((result) =>
        cell(result, "2026-06-01", 1),
      )
    expect(await until("2026-07-31")).toBeUndefined()
    expect(await until("2026-08-01")).toBeDefined()
  })

  it("refuses an unaligned period start and a person or visit term in a side filter", async () => {
    const unaligned = await call("/metrics/retention?from=2026-06-03&to=2026-07-31&period=week")
    expect(await codeOf(unaligned)).toBe("invalid_retention_period")
    for (const dimension of ["cohort", "user_id", "user:plan", "session:source"]) {
      const filter = encodeURIComponent(JSON.stringify({ dimension, op: "eq", value: "x" }))
      const side = await call(`/metrics/retention?${WEEKLY}&returnFilter=${filter}`)
      expect(await codeOf(side)).toBe("invalid_retention_filter")
    }
    const tooFar = await call(
      "/metrics/retention?from=2026-01-01&to=2026-07-31&period=month&days=13",
    )
    expect(await codeOf(tooFar)).toBe("invalid_retention_days")
  })

  it("refuses an invalid event name and a filter budget spent across both sides", async () => {
    const named = await call(`/metrics/retention?${WEEKLY}&startEvent=Sign%20Up`)
    expect(await codeOf(named)).toBe("invalid_retention_event")
    const term = (value: string) =>
      `=${encodeURIComponent(JSON.stringify({ dimension: "country_code", op: "eq", value }))}`
    const five = (name: string) => ["a", "b", "c", "d", "e"].map((v) => name + term(v)).join("&")
    const spent = await call(
      `/metrics/retention?${WEEKLY}&${five("startFilter")}&${five("filter")}`,
    )
    expect(await codeOf(spent)).toBe("invalid_filter")
  })

  it("defaults offsets by period", async () => {
    const result = await answer("from=2026-01-05&to=2026-07-27&period=week")
    const offsets = new Set(result.points.map((point) => point.group.offset))
    expect([...offsets].toSorted()).toEqual(["0", "1", "2", "4", "8"])
  })

  it("lowers returns for a return event and sizes for a start event", async () => {
    const plain = await answer(WEEKLY)
    const back = await answer(`${WEEKLY}&returnEvent=document_created`)
    const started = await answer(`${WEEKLY}&startEvent=signup_completed`)
    expect(cell(back, "2026-06-01", 0)).toBe(cell(plain, "2026-06-01", 0))
    expect(cell(back, "2026-06-01", 1) ?? 0).toBeLessThan(cell(plain, "2026-06-01", 1) ?? 0)
    expect(cell(started, "2026-06-01", 0) ?? 0).toBeLessThan(cell(plain, "2026-06-01", 0) ?? 0)
  })

  it("refuses IR-20's parameters in kansoku's words after /__fake/unsupported", async () => {
    await send("/__fake/unsupported", "POST", { parameters: ["period", "startEvent"] })
    const refused = await call(`/metrics/retention?${WEEKLY}`)
    expect(refused.status).toBe(400)
    const problem = problemDetails.parse(await refused.json())
    expect(problem.code).toBe("unsupported_query_parameter")
    expect(problem.detail).toBe("unsupported query parameter: period")
    expect((await call(`/metrics/retention?${RANGE}`)).status).toBe(200)
    await call("/__fake/reset", { method: "POST" })
    expect((await call(`/metrics/retention?${WEEKLY}`)).status).toBe(200)
  })

  it("answers today's daily question exactly as recorded", async () => {
    const result = await answer(`${RANGE}&days=1,7,14`)
    expect(result).toEqual(metricResult.parse(retentionFixture))
  })
})
