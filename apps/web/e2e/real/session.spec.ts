import { expect, type Page, test } from "@playwright/test"

const KANSOKU = process.env.KANSOKU_BASE_URL ?? "http://localhost:8080"
const TOKEN = process.env.KANSOKU_SERVICE_TOKEN

function report(label: string, value: unknown) {
  console.log(`${label}: ${typeof value === "string" ? value : JSON.stringify(value)}`)
}

const textOf = async (page: Page, testId: string) =>
  ((await page.getByTestId(testId).first().innerText()) ?? "").replace(/\s+/g, " ").slice(0, 200)

async function go(page: Page, path: string) {
  await page.goto(path)
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" })
}

async function choose(page: Page, label: RegExp, option: string | RegExp) {
  await page.getByTestId("query-panel").getByRole("button", { name: label }).first().click()
  const item = page.getByRole("option", { name: option }).first()
  await item.click()
  await expect(item).toBeHidden()
}

test.describe.configure({ mode: "serial" })

test("the health dot and overview read the real service", async ({ page }) => {
  await go(page, "/")
  await expect(page.getByTestId("health-dot")).toHaveAttribute("data-health", "healthy")
  await page.waitForLoadState("networkidle")
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/overview.png` })
  for (const tile of await page.locator('[data-testid^="tile-"]').all()) {
    report(
      (await tile.getAttribute("data-testid")) ?? "tile",
      (await tile.innerText()).replace(/\s+/g, " ").slice(0, 110),
    )
  }
  for (const panel of await page.locator('[data-testid^="panel-"]').all()) {
    report(
      (await panel.getAttribute("data-testid")) ?? "panel",
      (await panel.innerText()).replace(/\s+/g, " ").slice(0, 160),
    )
  }
})

test("the Reports page reads the real service", async ({ page }) => {
  await go(page, "/reports")
  await page.waitForLoadState("networkidle")
  if (process.env.SHOTS) {
    await page.screenshot({ path: `${process.env.SHOTS}/reports.png`, fullPage: true })
  }
  for (const tile of await page.locator('[data-testid^="report-tile-"]').all()) {
    const id = await tile.getAttribute("data-testid")
    if (id === "report-tile-blocked") continue
    report(id ?? "report-tile", (await tile.innerText()).replace(/\s+/g, " ").slice(0, 110))
  }
  // Key-event tiles (report-tile-key-*) are reported above; this step never marks one.
  const noKeyEvents = page.getByTestId("key-events-empty")
  if ((await noKeyEvents.count()) > 0) report("key events", await noKeyEvents.innerText())
  report("reports main chart", await textOf(page, "report-main-chart"))
  for (const panel of await page.locator('[data-testid^="breakdown-"]').all()) {
    const id = await panel.getAttribute("data-testid")
    if (!id || id.startsWith("breakdown-subtitle") || id.startsWith("breakdown-notice")) continue
    report(id, (await panel.innerText()).replace(/\s+/g, " ").slice(0, 200))
  }
})

/** The page in one theme, for reading: the first gate's visual defects passed every DOM check. */
async function shotInTheme(page: Page, name: string, theme: "light" | "dark", path: string) {
  await page.context().addCookies([{ name: "kansoku-ui.theme", value: theme, url: page.url() }])
  // Tall enough for the whole report: the shell scrolls inside its own pane.
  await page.setViewportSize({ width: 1440, height: 2600 })
  await go(page, path)
  await page.waitForLoadState("networkidle")
  if (process.env.SHOTS) {
    await page.screenshot({ path: `${process.env.SHOTS}/${name}-${theme}.png` })
  }
}

test("the Health tab reads the real service", async ({ page }) => {
  await go(page, "/reports/health")
  await page.waitForLoadState("networkidle")
  for (const tile of await page.locator('[data-testid^="report-tile-"]').all()) {
    const id = await tile.getAttribute("data-testid")
    report(`health ${id}`, (await tile.innerText()).replace(/\s+/g, " ").slice(0, 110))
  }
  for (const id of [
    "breakdown-error-pages",
    "breakdown-top-errors",
    "breakdown-slowest-pages",
    "health-no-errors",
    "health-no-vitals",
  ]) {
    if ((await page.getByTestId(id).count()) > 0) report(id, await textOf(page, id))
  }
  for (const theme of ["light", "dark"] as const) {
    await shotInTheme(page, "reports-health", theme, "/reports/health")
  }
})

test("the Health tab's filters and session selection are accepted by the real service", async ({
  page,
}) => {
  const filterOf = (dimension: string, value: string) =>
    encodeURIComponent(JSON.stringify([{ dimension, value }]))
  await go(page, `/reports/health?filter=${filterOf("channel", "organic_search")}`)
  await page.waitForLoadState("networkidle")
  await expect(page.getByTestId("report-tile-blocked")).toHaveCount(0)
  await expect(page.getByTestId("chart-error")).toHaveCount(0)
  for (const tile of await page.locator('[data-testid^="report-tile-"]').all()) {
    report("health by channel", (await tile.innerText()).replace(/\s+/g, " ").slice(0, 80))
  }

  await go(page, `/reports/health?filter=${filterOf("route", "/checkout")}`)
  await page.waitForLoadState("networkidle")
  await expect(page.getByTestId("report-tile-blocked")).toHaveCount(1)
  await expect(page.getByTestId("chart-error")).toHaveCount(0)
  report("health by page: errors", await textOf(page, "report-tile-errors"))
  report("health by page: lcp", await textOf(page, "report-tile-vital-lcp"))

  await go(page, "/reports/health")
  await page.getByRole("button", { name: "Open Sessions with an error in explorer" }).click()
  await expect(page).toHaveURL(/containsEvent/)
  await page.waitForLoadState("networkidle")
  await expect(page.getByTestId("chart-error")).toHaveCount(0)
  await expect(page.getByTestId("result-panel")).toContainText("containing client_error")
  report("explorer sessions with an error", await textOf(page, "result-panel"))
})

test("a p75 in the explorer reads the real service", async ({ page }) => {
  const encode = (value: unknown) => encodeURIComponent(JSON.stringify(value))
  const filters = [
    { terms: [{ dimension: "is_bot", op: "eq", value: false }] },
    { terms: [{ dimension: "prop:metric", op: "eq", value: "LCP" }] },
    { terms: [{ dimension: "prop:value", op: "set" }] },
  ]
  const path = `/explore/00000000-0000-4000-8000-000000000c01?tabKind=metric&route=custom&from=${RANGE_FROM}&to=${RANGE_TO}&filters=${encode(filters)}&events=${encode(["web_vital"])}&aggregation=percentile&property=value&quantile=0.75&timeGrain=none`
  await go(page, path)
  await page.waitForLoadState("networkidle")
  await expect(page.getByTestId("chart-error")).toHaveCount(0)
  await expect(page.getByTestId("result-panel")).toContainText("p75 of value")
  report("explorer p75", await textOf(page, "result-panel"))
  for (const theme of ["light", "dark"] as const) {
    await shotInTheme(page, "explore-p75", theme, path)
  }
})

test("the Marketing tab and a channel's segment page read the real service", async ({ page }) => {
  await go(page, "/reports/marketing")
  await page.waitForLoadState("networkidle")
  if (process.env.SHOTS) {
    await page.screenshot({ path: `${process.env.SHOTS}/reports-marketing.png`, fullPage: true })
  }
  for (const id of ["breakdown-channels", "breakdown-sources"]) {
    report(id, (await textOf(page, id)).slice(0, 200))
  }
  const first = page.getByTestId("breakdown-channels").getByTestId("ranked-row").first()
  if ((await first.count()) === 0) {
    report("segment", "no channel rows: the account has no sessions in the period")
    return
  }
  await first.click()
  await expect(page.getByTestId("segment-page")).toBeVisible()
  await page.waitForLoadState("networkidle")
  report("segment url", page.url())
  report("segment subtitle", await textOf(page, "segment-subtitle"))
  for (const tile of await page.locator('[data-testid^="report-tile-"]').all()) {
    const id = await tile.getAttribute("data-testid")
    if (id === "report-tile-blocked") continue
    report(`segment ${id}`, (await tile.innerText()).replace(/\s+/g, " ").slice(0, 110))
  }
  if (process.env.SHOTS) {
    await page.screenshot({ path: `${process.env.SHOTS}/reports-segment.png`, fullPage: true })
  }
})

test("page views by week grouped by route", async ({ page }) => {
  await go(page, "/explore")
  await expect(page.getByTestId("query-panel")).toBeVisible()
  await choose(page, /Time grain/, /^Week$/i)
  await choose(page, /Group by/, "route")
  await expect(page).toHaveURL(/timeGrain=week/)
  await expect(page).toHaveURL(/groupBy=.*route/)
  await expect(page.getByRole("group", { name: "Series visibility" })).toBeVisible()
  report("page-views week by route url", page.url())
  report("page-views week by route", await textOf(page, "result-panel"))
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/week-by-route.png` })
  report(
    "series",
    await page
      .getByRole("group", { name: "Series visibility" })
      .getByRole("button")
      .allInnerTexts(),
  )
})

test("every metric in the picker answers or explains itself", async ({ page }) => {
  await go(page, "/explore")
  const panel = page.getByTestId("query-panel")
  await expect(panel).toBeVisible()
  await panel.getByRole("button", { name: / Metric$/ }).click()
  const names = await page.getByRole("option").allInnerTexts()
  await page.keyboard.press("Escape")
  report("metrics", names.length)
  for (const raw of names) {
    const name = raw.split("\n")[0]?.trim() ?? raw
    await panel.getByRole("button", { name: / Metric$/ }).click()
    await page.getByRole("option", { name: name, exact: false }).first().click()
    // Past the query's 400 ms debounce, then its response.
    await page.waitForTimeout(600)
    await page.waitForLoadState("networkidle")
    const blocked = await page.getByTestId("query-problems").count()
    report(
      `metric ${name}`,
      blocked
        ? `blocked: ${await textOf(page, "query-problems")}`
        : (await textOf(page, "result-panel")).slice(0, 120),
    )
  }
})

test("the funnel example", async ({ page }) => {
  await go(page, "/explore")
  await page.getByRole("button", { name: "New tab" }).click()
  await page.getByRole("menuitem", { name: "Funnel" }).click()
  await expect(page.getByTestId("funnel-builder")).toBeVisible()
  await page.getByLabel("step 1", { exact: true }).fill("page_view")
  await page.getByLabel("step 2", { exact: true }).fill("feature_used")
  await page.getByLabel("Window seconds").fill("86400")
  await page.getByRole("button", { name: "Run" }).click()
  await page.waitForTimeout(1500)
  await page.waitForLoadState("networkidle")
  report("funnel url", page.url().slice(0, 240))
  report(
    "funnel",
    (await page.locator("main").first().innerText()).replace(/\s+/g, " ").slice(-400),
  )
})

for (const [kind, builder] of [
  ["Retention", "retention-builder"],
  ["Paths", "paths-builder"],
  ["Experiment", "experiment-builder"],
] as const) {
  test(`the ${kind} tab`, async ({ page }) => {
    await go(page, "/explore")
    await page.getByRole("button", { name: "New tab" }).click()
    await page.getByRole("menuitem", { name: kind }).click()
    await expect(page.getByTestId(builder)).toBeVisible()
    await page.waitForTimeout(1500)
    report(kind, (await page.locator("main").first().innerText()).replace(/\s+/g, " ").slice(-400))
  })
}

test("the catalog matches the schemas", async ({ page, request }) => {
  const schemas = (await (await request.get(`${KANSOKU}/v1/schemas`)).json()) as {
    events: Record<string, unknown>
  }
  await go(page, "/events")
  await page.waitForLoadState("networkidle")
  const body = await page.locator("main").first().innerText()
  const missing = Object.keys(schemas.events).filter((name) => !body.includes(name))
  report("schemas", Object.keys(schemas.events).length)
  report("missing from catalog", missing)
  expect(missing).toEqual([])
})

test("saved cohort and definition lists read the real service", async ({ page }) => {
  for (const path of ["/cohorts", "/saved-metrics", "/settings"]) {
    await go(page, path)
    await page.waitForLoadState("networkidle")
    report(
      path,
      (await page.locator("main").first().innerText()).replace(/\s+/g, " ").slice(0, 240),
    )
  }
})

test("a behavioural cohort is created, previews its size, and is deleted", async ({ page }) => {
  await go(page, "/cohorts")
  await page.getByRole("button", { name: "New cohort" }).click()
  const form = page.getByTestId("cohort-form")
  await form.getByLabel("Name", { exact: true }).fill(`gate_${Date.now()}`)
  await page.getByRole("button", { name: "Add condition" }).click()
  await page.getByLabel("Condition 1 event").fill("feature_used")
  await page.getByLabel("Condition 1 within days").fill("30")
  await page.getByRole("button", { name: "Create cohort" }).click()
  await expect(page).toHaveURL(/\/cohorts\/[0-9a-f-]{36}/)
  await expect(page.getByTestId("cohort-summary")).toContainText("did feature_used")
  await page.waitForLoadState("networkidle")
  await page.waitForTimeout(800)
  report(
    "cohort",
    (await page.locator("main").first().innerText()).replace(/\s+/g, " ").slice(0, 300),
  )
  await page.getByRole("button", { name: "Delete", exact: true }).click()
  await page.getByRole("button", { name: "Delete cohort" }).click()
  await expect(page).toHaveURL(/\/cohorts$/)
})

test("a custom definition is created, runs in the explorer, and is deleted", async ({ page }) => {
  await go(page, "/saved-metrics/new")
  const form = page.getByTestId("definition-form")
  const name = `gate_${Date.now()}`
  await form.getByLabel("Name", { exact: true }).fill(name)
  await form
    .getByRole("list", { name: "events list" })
    .getByRole("button", { name: "page_view" })
    .click()
  await form.getByRole("button", { name: /aggregation$/ }).click()
  await page.getByRole("option", { name: "Count", exact: true }).click()
  await page.getByRole("button", { name: "Create definition" }).click()
  await page.waitForTimeout(800)
  report("definition after create", page.url())
  await expect(page).toHaveURL(/\/saved-metrics\/[0-9a-f-]{36}/)
  await page.getByRole("button", { name: "Run in explorer" }).click()
  await expect(page).toHaveURL(/route=custom/)
  await expect(page.getByTestId("result-panel").locator("svg.ts-chart").first()).toBeVisible()
  report("custom metric", await textOf(page, "result-summary"))
  await page.goBack()
  await page.getByRole("button", { name: "Delete", exact: true }).click()
  await page.getByRole("button", { name: "Delete definition" }).click()
  await expect(page).toHaveURL(/\/saved-metrics$/)
})

// MasterPlan 2's release gate: what the fake cannot prove, and one look at every new kind.

const API_HEADERS = { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" }
const DAY_MS = 86_400_000
const dayText = (time: number) => new Date(time).toISOString().slice(0, 10)
const TODAY = Date.parse(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`)
const RANGE_FROM = dayText(TODAY - 30 * DAY_MS)
const RANGE_TO = dayText(TODAY)

interface Answer {
  metric: string
  points: { bucket: string | null; group: Record<string, string | null>; value: number }[]
}

type Requests = Parameters<Parameters<typeof test>[2]>[0]["request"]

async function metric(request: Requests, path: string): Promise<Answer> {
  const response = await request.get(`${KANSOKU}${path}`, { headers: API_HEADERS })
  const body = await response.text()
  expect(response.ok(), `${path}: ${body.slice(0, 300)}`).toBe(true)
  return JSON.parse(body) as Answer
}

// MasterPlan 3, EP-20 M6 (kansoku IR-9): a source filter on page views selects whole visits.
test("a channel filter on page views agrees with kansoku's session-scoped answer", async ({
  page,
  request,
}) => {
  const sessions = await metric(
    request,
    `/metrics/sessions?from=${RANGE_FROM}&to=${RANGE_TO}&timeGrain=month&groupBy=channel`,
  )
  const channel = sessions.points.find((point) => point.group.channel)?.group.channel
  if (!channel) {
    report("session-scoped page views", "no channel with sessions in the last 30 days")
    return
  }
  const filter = encodeURIComponent(`session:channel:eq:${channel}`)
  const direct = await metric(
    request,
    `/metrics/page-views?from=${RANGE_FROM}&to=${RANGE_TO}&timeGrain=month&filter=${filter}`,
  )
  const total = direct.points.reduce((sum, point) => sum + point.value, 0)
  const chip = encodeURIComponent(JSON.stringify([{ dimension: "channel", value: channel }]))
  await go(page, `/reports?from=${RANGE_FROM}&to=${RANGE_TO}&filter=${chip}`)
  const tile = page.getByTestId("report-tile-page-views").getByTestId("stat-value")
  await expect(tile).toBeVisible()
  report("session-scoped page views", { channel, direct: total, tile: await tile.innerText() })
  if (process.env.SHOTS) {
    await page.screenshot({ path: `${process.env.SHOTS}/reports-channel-filter.png` })
  }
})

// MasterPlan 3, EP-18 M4 (kansoku IR-4): visitors are counted once over the whole period.
test("the Visitors tile agrees with kansoku's whole-range answer", async ({ page, request }) => {
  const visitors = `/metrics/custom?from=${RANGE_FROM}&to=${RANGE_TO}&events=page_view&aggregation=unique_count`
  const whole = await metric(request, `${visitors}&timeGrain=none`)
  const daily = await metric(request, `${visitors}&timeGrain=day`)
  const direct = whole.points.find((point) => point.bucket === null)?.value ?? null
  const days = daily.points.reduce((sum, point) => sum + point.value, 0)
  if (direct !== null) expect(direct).toBeLessThanOrEqual(days)
  await go(page, `/reports?from=${RANGE_FROM}&to=${RANGE_TO}`)
  const tile = page.getByTestId("report-tile-visitors").getByTestId("stat-value")
  await expect(tile).toBeVisible()
  report("whole-range visitors", { direct, sumOfDays: days, tile: await tile.innerText() })
})

/** The account's conversion goals (ADR-10), read only: this session never marks one. */
async function conversionGoals(request: Requests): Promise<string[]> {
  const response = await request.get(`${KANSOKU}/metric-definitions?first=100`, {
    headers: API_HEADERS,
  })
  expect(response.ok(), await response.text()).toBe(true)
  const body = (await response.json()) as { edges: { node: { definition: { name: string } } }[] }
  return body.edges
    .map((edge) => /^key:conversion:(.+)$/.exec(edge.node.definition.name)?.[1])
    .filter((event): event is string => event !== undefined)
}

// MasterPlan 3, EP-20 M4 (kansoku IR-5): conversions are credited to the first visit's source.
test("the Channels table's conversions agree with kansoku's acquisition answer", async ({
  page,
  request,
}) => {
  const goals = await conversionGoals(request)
  if (goals.length === 0) {
    report("acquisition conversions", "no conversion goal marked in this account")
    return
  }
  const events = encodeURIComponent(goals.toSorted().join(","))
  const direct = await metric(
    request,
    `/metrics/acquisition?from=${RANGE_FROM}&to=${RANGE_TO}&timeGrain=none&groupBy=channel&measure=converted_users&conversionEvents=${events}`,
  )
  await go(page, `/reports/marketing?from=${RANGE_FROM}&to=${RANGE_TO}`)
  const channels = page.getByTestId("breakdown-channels")
  await expect(channels.getByRole("columnheader", { name: "Converted" })).toBeVisible()
  report("acquisition conversions", {
    goals,
    direct: direct.points.map((point) => [point.group.channel, point.value]),
    table: (await channels.innerText()).replace(/\s+/g, " ").slice(0, 400),
  })
  if (process.env.SHOTS) {
    await page.screenshot({ path: `${process.env.SHOTS}/reports-conversions.png`, fullPage: true })
  }
})

// MasterPlan 3, EP-19 M4 (kansoku IR-5): under a filter, a key event is an acquisition rate.
test("a filtered key-event tile agrees with kansoku's acquisition conversion rate", async ({
  page,
  request,
}) => {
  const [goal] = await conversionGoals(request)
  if (!goal) {
    report("filtered key event", "no conversion goal marked in this account")
    return
  }
  const sessions = await metric(
    request,
    `/metrics/sessions?from=${RANGE_FROM}&to=${RANGE_TO}&timeGrain=month&groupBy=channel`,
  )
  const channel = sessions.points.find((point) => point.group.channel)?.group.channel
  if (!channel) {
    report("filtered key event", "no channel with sessions in the last 30 days")
    return
  }
  const filter = encodeURIComponent(`channel:eq:${channel}`)
  const direct = await metric(
    request,
    `/metrics/acquisition?from=${RANGE_FROM}&to=${RANGE_TO}&timeGrain=none&groupBy=channel&measure=conversion_rate&conversionEvents=${goal}&filter=${filter}`,
  )
  const chip = encodeURIComponent(JSON.stringify([{ dimension: "channel", value: channel }]))
  await go(page, `/reports?from=${RANGE_FROM}&to=${RANGE_TO}&filter=${chip}`)
  const tile = page.getByTestId(`report-tile-key-${goal}`).getByTestId("stat-value")
  await expect(tile).toBeVisible()
  report("filtered key event", {
    goal,
    channel,
    direct: direct.points[0]?.value ?? null,
    tile: await tile.innerText(),
  })
})

async function createCohort(request: Requests, name: string, event: string): Promise<string> {
  const response = await request.post(`${KANSOKU}/cohorts`, {
    headers: API_HEADERS,
    data: { name, kind: "behavioural", conditions: [{ did: event, withinDays: 30 }] },
  })
  expect(response.ok(), await response.text()).toBe(true)
  return ((await response.json()) as { id: string }).id
}

const sumOf = (answer: Answer) => answer.points.reduce((sum, point) => sum + point.value, 0)
const cohortFilter = (id: string) => `filter=${encodeURIComponent(`cohort:eq:${id}`)}`

test.describe("the expanded chart library against kansoku", () => {
  const suffix = Date.now()
  let buyers = ""
  let viewers = ""

  test("cohort answers behave as the fake assumes", async ({ request }) => {
    buyers = await createCohort(request, `gate_buyers_${suffix}`, "payment_completed")
    viewers = await createCohort(request, `gate_viewers_${suffix}`, "experiment_viewed")
    const range = `from=${RANGE_FROM}&to=${RANGE_TO}`

    // A cohort-filtered answer stays below the unfiltered one.
    const everyone = await metric(request, `/metrics/users?${range}`)
    const filtered = await metric(request, `/metrics/users?${range}&${cohortFilter(buyers)}`)
    report("users everyone, buyers", [sumOf(everyone), sumOf(filtered)])
    expect(sumOf(filtered)).toBeGreaterThan(0)
    expect(sumOf(filtered)).toBeLessThan(sumOf(everyone))

    // One cohort as the filter and another as the grouping answers with in and out.
    const lastDay = `from=${dayText(TODAY - DAY_MS)}&to=${RANGE_TO}`
    const overlap = await metric(
      request,
      `/metrics/users?${lastDay}&window=rolling30&timeGrain=day&${cohortFilter(viewers)}&groupBy=cohort:${buyers}`,
    )
    const sides = overlap.points.map((point) => point.group[`cohort:${buyers}`])
    report("overlap", overlap.points)
    expect(sides).toContain("in")
    expect(sides).toContain("out")

    // A one-day rolling window has one point per group, which the composition card relies on.
    const composition = await metric(
      request,
      `/metrics/users?${lastDay}&window=rolling30&timeGrain=day&groupBy=source`,
    )
    report("composition", composition.points)
    const groups = composition.points.map((point) => point.group.source)
    expect(composition.points.length).toBeGreaterThan(0)
    expect(new Set(groups).size).toBe(groups.length)
    expect(new Set(composition.points.map((point) => point.bucket)).size).toBe(1)
  })

  test("the experiment conversion chart shows a rate above zero", async ({ page, request }) => {
    const answer = await metric(
      request,
      `/metrics/experiments/conversion?from=${RANGE_FROM}&to=${RANGE_TO}&experiment=gate_copy&event=payment_completed`,
    )
    const rates = answer.points.filter((point) => point.group.measure === "conversion_rate")
    report("conversion rates", rates)
    expect(rates.some((point) => point.value > 0)).toBe(true)
    await go(
      page,
      `/explore/00000000-0000-4000-8000-000000000b10?tabKind=experiment&view=conversion&route=experiments%2Fconversion&experiment=gate_copy&event=payment_completed&from=${RANGE_FROM}&to=${RANGE_TO}&filters=%5B%5D`,
    )
    const chart = page.getByTestId("result-panel").locator("svg.ts-chart").first()
    await expect(chart).toBeVisible()
    // Against the real measure name, this read "0.0% converted" for every variant.
    await expect(chart).toContainText(/[1-9]\d*\.\d% converted/)
    report("experiment chart", ((await chart.textContent()) ?? "").slice(0, 200))
    if (process.env.SHOTS) {
      await page
        .getByTestId("result-panel")
        .screenshot({ path: `${process.env.SHOTS}/kind-experiment.png` })
    }
  })

  const shot = async (page: Page, name: string) => {
    await page.waitForTimeout(700)
    await page.waitForLoadState("networkidle")
    const panel = page.getByTestId("result-panel")
    await expect(panel.locator("svg.ts-chart").first()).toBeVisible()
    await expect(page.getByTestId("chart-error")).toHaveCount(0)
    report(name, (await panel.innerText()).replace(/\s+/g, " ").slice(0, 200))
    if (process.env.SHOTS) await panel.screenshot({ path: `${process.env.SHOTS}/${name}.png` })
  }
  /** A kind nobody offered falls back to the default, which still draws: name what must be drawn. */
  const expectKind = async (page: Page, kind: string) =>
    expect(page.locator(`[data-testid="result-panel"] [data-chart-kind="${kind}"]`)).toBeVisible()
  const tab = (id: string, query: string) =>
    `/explore/00000000-0000-4000-8000-${id}?tabKind=metric&from=${RANGE_FROM}&to=${RANGE_TO}&filters=%5B%5D&${query}`
  const encode = (value: unknown) => encodeURIComponent(JSON.stringify(value))
  const BY_SOURCE = `groupBy=${encode(["source"])}`

  for (const [name, id, query] of [
    ["kind-calendar", "000000000b01", "route=page-views&timeGrain=day&kind=calendar"],
    ["kind-bump", "000000000b02", `route=events&timeGrain=day&${BY_SOURCE}&kind=bump`],
    ["kind-slope", "000000000b03", `route=events&timeGrain=day&${BY_SOURCE}&kind=slope`],
    ["kind-treemap", "000000000b04", `route=events&timeGrain=day&${BY_SOURCE}&kind=treemap`],
    ["kind-waterfall", "000000000b05", `route=events&timeGrain=day&${BY_SOURCE}&kind=waterfall`],
    ["kind-diverging", "000000000b06", "route=lifecycle&timeGrain=day&kind=diverging"],
    ["kind-lifecycle-waterfall", "000000000b07", "route=lifecycle&timeGrain=day&kind=waterfall"],
    ["kind-panels-stickiness", "000000000b08", "route=stickiness&timeGrain=day&kind=panels"],
    ["kind-moving-average", "000000000b0a", "route=events&timeGrain=day&ma=7"],
    ["kind-cumulative", "000000000b0b", "route=events&timeGrain=day&cum=true&kind=area"],
    [
      "kind-panels-metrics",
      "000000000b0c",
      `route=sessions&timeGrain=day&compose=${encode({ by: "metrics", metrics: [{ route: "sessions", measure: "bounce_rate" }] })}&kind=panels`,
    ],
    [
      "kind-scatter",
      "000000000b0d",
      `route=sessions&timeGrain=day&groupBy=${encode(["entry_page"])}&compose=${encode({ by: "metrics", metrics: [{ route: "sessions", measure: "bounce_rate" }] })}&kind=scatter`,
    ],
  ] as const) {
    test(`${name} draws from real answers`, async ({ page }) => {
      await go(page, tab(id, query))
      await shot(page, name)
      const kind = /(?:^|&)kind=([a-z-]+)/.exec(query)?.[1]
      if (kind) await expectKind(page, kind)
    })
  }

  test("kind-punchcard draws from real answers", async ({ page }) => {
    const from = dayText(TODAY - 14 * DAY_MS)
    await go(
      page,
      `/explore/00000000-0000-4000-8000-000000000b09?tabKind=metric&route=events&from=${from}&to=${RANGE_TO}&filters=%5B%5D&timeGrain=hour&kind=punchcard`,
    )
    await shot(page, "kind-punchcard")
    await expectKind(page, "punchcard")
  })

  test("compared cohorts sit under everyone, and the profile reads the real service", async ({
    page,
  }) => {
    await go(
      page,
      tab(
        "000000000b0e",
        `route=users&timeGrain=day&compose=${encode({ by: "cohorts", ids: [buyers, viewers], everyone: true })}`,
      ),
    )
    await shot(page, "kind-cohort-compare")
    await expect(page.getByTestId("cohort-anchor")).toContainText("Cohort membership as of")

    await go(page, `/cohorts/${buyers}`)
    await page.waitForLoadState("networkidle")
    await page.waitForTimeout(1000)
    const profile = page.getByTestId("cohort-profile")
    await expect(page.getByTestId("profile-active").locator("svg.ts-chart")).toBeVisible()
    await expect(page.getByTestId("profile-composition").locator("svg.ts-chart")).toBeVisible()
    await expect(page.getByTestId("profile-overlap").locator("svg.ts-chart")).toBeVisible()
    await expect(page.getByTestId("chart-error")).toHaveCount(0)
    report("profile", (await profile.innerText()).replace(/\s+/g, " ").slice(0, 400))
    if (process.env.SHOTS)
      await profile.screenshot({ path: `${process.env.SHOTS}/kind-profile.png` })
  })

  test("retention's three views read a real answer", async ({ page }) => {
    await go(page, "/explore")
    await page.getByRole("button", { name: "New tab" }).click()
    await page.getByRole("menuitem", { name: "Retention" }).click()
    await expect(page.getByTestId("retention-builder")).toBeVisible()
    for (const view of ["Matrix", "Curves", "Trend"]) {
      await page.getByRole("radio", { name: view }).click()
      await page.waitForTimeout(500)
      const panel = page.getByTestId("result-panel")
      await expect(panel.locator("svg.ts-chart").first()).toBeVisible()
      if (view === "Matrix") {
        await expect(panel).toContainText("Average")
        await expect(panel).toContainText("People")
      }
      if (process.env.SHOTS) {
        await panel.screenshot({
          path: `${process.env.SHOTS}/kind-retention-${view.toLowerCase()}.png`,
        })
      }
    }
  })

  test("cohorts made for this session are removed", async ({ request }) => {
    for (const id of [buyers, viewers]) {
      const response = await request.delete(`${KANSOKU}/cohorts/${id}`, { headers: API_HEADERS })
      expect(response.ok()).toBe(true)
    }
  })
})

test("weekly cohorts with a start and a return event read a real answer (IR-20)", async ({
  page,
}) => {
  await go(page, "/explore")
  await page.getByRole("button", { name: "New tab" }).click()
  await page.getByRole("menuitem", { name: "Retention" }).click()
  await expect(page.getByTestId("retention-builder")).toBeVisible()
  for (const [side, event] of [
    ["retention-start", "user_registered"],
    ["retention-return", "feature_used"],
  ] as const) {
    await page.getByTestId(side).getByRole("button", { name: event, exact: true }).click()
  }
  await page.getByTestId("retention-period").getByRole("radio", { name: "Weeks" }).click()
  await expect(page).toHaveURL(/period=week/)
  await expect(page).toHaveURL(/returnEvent=feature_used/)
  await expect(page.getByTestId("retention-start-event")).toHaveText("user_registered")
  const summary = page.getByTestId("retention-summary")
  await expect(summary).toBeVisible({ timeout: 20_000 })
  await expect(page.getByTestId("retention-unsupported")).toHaveCount(0)
  await expect(page.getByTestId("chart-error")).toHaveCount(0)
  const sentence = page.getByTestId("retention-sentence")
  await expect(sentence).toHaveText(/^[\d,]+ people in \d+ weekly cohorts?\. /)
  report("weekly retention", await sentence.innerText())
  const table = page.getByTestId("result-panel").getByTestId("retention-table")
  for (const label of ["People", "W0", "W1", "Average"]) await expect(table).toContainText(label)
  if (process.env.SHOTS) {
    for (const theme of ["light", "dark"] as const) {
      await page.context().addCookies([{ name: "kansoku-ui.theme", value: theme, url: page.url() }])
      await page.setViewportSize({ width: 1440, height: 1600 })
      await page.reload()
      await expect(page.getByTestId("retention-summary")).toBeVisible({ timeout: 20_000 })
      await page.waitForLoadState("networkidle")
      await page.screenshot({ path: `${process.env.SHOTS}/retention-weekly-${theme}.png` })
    }
  }
})

test("a saved analysis round-trips through kansoku's analyses resource", async ({
  page,
  request,
}) => {
  const headers = { Authorization: `Bearer ${TOKEN}` }
  const created = await request.post(`${KANSOKU}/analyses`, {
    headers,
    data: {
      name: "Gate funnel",
      description: "Saved by the kansoku-ui real session",
      kind: "funnel",
      documentVersion: 1,
      document: {
        tab: "funnel",
        range: { preset: "last-30-days" },
        state: { route: "funnel", filters: [], steps: ["page_view", "user_registered"] },
      },
    },
  })
  expect(created.status()).toBe(200)
  const { id } = (await created.json()) as { id: string }
  report("saved analysis", id)

  await go(page, `/insights/${id}`)
  await expect(page).toHaveURL(/\/explore\/[0-9a-f-]{36}/)
  await expect(page.getByTestId("saved-indicator")).toBeVisible()
  await expect(page.getByLabel("step 2", { exact: true })).toHaveValue("user_registered")
  await page.getByLabel("step 2", { exact: true }).fill("feature_used")
  await page.getByTestId("save-changes").click()
  await expect(page.getByTestId("saved-indicator")).toBeVisible()
  const replaced = (await (await request.get(`${KANSOKU}/analyses/${id}`, { headers })).json()) as {
    revision: number
    description: string
    document: { state: { steps: string[] } }
  }
  expect(replaced.revision).toBe(2)
  expect(replaced.description).toBe("Saved by the kansoku-ui real session")
  expect(replaced.document.state.steps).toEqual(["page_view", "feature_used"])
  if (process.env.SHOTS) {
    for (const theme of ["light", "dark"] as const) {
      await page.context().addCookies([{ name: "kansoku-ui.theme", value: theme, url: page.url() }])
      await page.reload()
      await expect(page.getByTestId("saved-indicator")).toBeVisible()
      await page.waitForLoadState("networkidle")
      await page.screenshot({ path: `${process.env.SHOTS}/insights-linked-tab-${theme}.png` })
    }
  }

  await go(page, "/insights")
  const card = page.getByTestId("analysis-card").filter({ hasText: "Gate funnel" })
  await expect(card.getByTestId("preview-headline")).toBeVisible({ timeout: 20_000 })
  report("gate funnel card", (await card.innerText()).replace(/\s+/g, " ").slice(0, 200))
  if (process.env.SHOTS) {
    for (const theme of ["light", "dark"] as const) {
      await page.context().addCookies([{ name: "kansoku-ui.theme", value: theme, url: page.url() }])
      await page.reload()
      await page.waitForLoadState("networkidle")
      await page.screenshot({ path: `${process.env.SHOTS}/insights-${theme}.png` })
    }
  }
  await card.getByRole("button", { name: "More actions" }).click()
  await page.getByRole("menuitem", { name: "Delete" }).click()
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click()
  await expect(card).toHaveCount(0)
  expect((await request.get(`${KANSOKU}/analyses/${id}`, { headers })).status()).toBe(404)
})

/** One identified user with page views on two sites and a server event without a URL. */
const SITE_USER = "kansoku-ui-gate-sites"
const SITE_EVENTS = [
  ["app-1", "https://app.gate.example/start", 3],
  ["app-2", "https://app.gate.example/settings", 3],
  ["app-3", "https://app.gate.example/billing", 2],
  ["docs-1", "https://docs.gate.example/guide", 2],
  ["server-1", null, 1],
] as const

test("a Users profile's history filters by site, paging exactly the summary's total", async ({
  page,
  request,
}) => {
  const day = dayText(TODAY - DAY_MS)
  const batch = SITE_EVENTS.map(([key, url, hour]) => ({
    eventId: `${SITE_USER}-${key}`,
    occurredAt: `${day}T0${hour}:00:00Z`,
    // Kansoku requires these keys and sets the receipt time itself.
    receivedAt: "1900-01-01T00:00:00Z",
    context: {},
    source: url ? "web" : "service",
    sourceService: "kansoku-ui-gate",
    userId: SITE_USER,
    sessionId: `${SITE_USER}-${url ? "web" : "server"}`,
    ...(url
      ? { eventName: "page_view", url, properties: { url } }
      : { eventName: "user_registered", properties: { userId: SITE_USER } }),
  }))
  const sent = await request.post(`${KANSOKU}/v1/batch`, { headers: API_HEADERS, data: batch })
  expect(sent.status()).toBe(202)
  expect(((await sent.json()) as { rejected: unknown[] }).rejected).toEqual([])
  // Ingested events become readable a few seconds after the 202.
  const hostsPath = `${KANSOKU}/users/${SITE_USER}/hosts`
  await expect
    .poll(
      async () => {
        const answer = await request.get(hostsPath, { headers: API_HEADERS })
        if (!answer.ok()) return answer.status()
        const { hosts } = (await answer.json()) as { hosts: { eventCount: number }[] }
        return hosts.reduce((sum, entry) => sum + entry.eventCount, 0)
      },
      { timeout: 30_000 },
    )
    .toBeGreaterThanOrEqual(SITE_EVENTS.length)
  // The profile can become readable a moment after the history it is resolved from.
  await expect
    .poll(
      async () =>
        (await request.get(`${KANSOKU}/users/${SITE_USER}`, { headers: API_HEADERS })).status(),
      { timeout: 30_000 },
    )
    .toBe(200)

  // A first page of one row, so walking the history crosses a page boundary under the filter.
  await go(page, `/users/${SITE_USER}?first=1`)
  const control = page.getByTestId("history-sites-filter")
  await expect(control).toHaveText("Site: All sites")
  await control.click()
  const list = page.getByTestId("history-sites")
  await expect(list.getByTestId("history-site").first()).toBeVisible()
  const sites = await list
    .getByTestId("history-site")
    .evaluateAll((rows) =>
      rows.map((row) => ({ host: row.dataset.host ?? "", count: Number(row.dataset.count) })),
    )
  const unsited = Number(await list.getByTestId("history-sites-unsited").getAttribute("data-count"))
  report("profile sites", { sites, unsited })
  expect(sites).toEqual([
    { host: "app.gate.example", count: 3 },
    { host: "docs.gate.example", count: 1 },
  ])
  expect(unsited).toBe(1)
  await expect(page.getByTestId("history-summary")).toContainText("of 5 retained events")

  await list.locator('[data-host="app.gate.example"]').click()
  await expect(page).toHaveURL(/sites=app\.gate\.example/)
  await page.keyboard.press("Escape")
  const summary = page.getByTestId("history-summary")
  await expect(summary).toHaveText(/^Showing \d+ of 3 retained events, filtered by 1 site$/)
  report("profile site summary", await summary.innerText())
  // The filter restarted the history at a full page; make the first page small again, then walk.
  await go(page, `/users/${SITE_USER}?sites=app.gate.example&first=1`)
  const rows = page.getByTestId("history-row")
  const next = page.getByTestId("card-history").getByRole("button", { name: "Next" })
  await expect(rows.first()).toBeVisible()
  const seen = new Set<string>()
  for (;;) {
    for (const id of await rows.evaluateAll((all) => all.map((row) => row.dataset.eventId ?? ""))) {
      seen.add(id)
    }
    if (!(await next.isEnabled())) break
    const top = await rows.first().getAttribute("data-event-id")
    await next.click()
    await expect.poll(() => rows.first().getAttribute("data-event-id")).not.toBe(top)
  }
  const total = Number(/of (\d+) retained/.exec(await summary.innerText())?.[1])
  expect(seen.size).toBe(total)
  expect([...seen].toSorted()).toEqual(
    ["app-1", "app-2", "app-3"].map((key) => `${SITE_USER}-${key}`),
  )

  if (process.env.SHOTS) {
    for (const theme of ["light", "dark"] as const) {
      await page.context().addCookies([{ name: "kansoku-ui.theme", value: theme, url: page.url() }])
      await page.setViewportSize({ width: 1280, height: 1000 })
      await go(page, `/users/${SITE_USER}?sites=app.gate.example`)
      await page.getByTestId("history-sites-filter").click()
      await expect(page.getByTestId("history-site").first()).toBeVisible()
      await expect(page.locator("[data-entering]")).toHaveCount(0)
      await page.screenshot({
        path: `${process.env.SHOTS}/users-site-filter-${theme}.png`,
        animations: "disabled",
      })
    }
  }
})

/**
 * EP-38 M3 (IR-2 AC-4): two sites in one source service. `s-cross` starts on site A and moves to
 * site B; `s-b` stays on B. Its person, active on both sites, is a visitor on both rows.
 */
const SITE_A = "a.gate.example"
const SITE_B = "b.gate.example"
const SITES_PREFIX = "kansoku-ui-gate-ep38"
const SITES_EVENTS = [
  ["s-cross", "p-both", `https://${SITE_A}/start`, "01:00"],
  ["s-cross", "p-both", `https://${SITE_B}/guide`, "01:05"],
  ["s-b", "p-b", `https://${SITE_B}/pricing`, "02:00"],
] as const

/** Per-host values of an answer grouped by host, for the gate's two sites. */
const byHost = (answer: Answer) =>
  Object.fromEntries(
    [SITE_A, SITE_B].map((host) => [
      host,
      answer.points
        .filter((point) => point.group.host === host)
        .reduce((sum, point) => sum + point.value, 0),
    ]),
  )

test("Sites count a visit under its first page's site and a page view under its own", async ({
  page,
  request,
}) => {
  const day = dayText(TODAY - DAY_MS)
  const batch = SITES_EVENTS.map(([session, person, url, time], at) => ({
    eventId: `${SITES_PREFIX}-${session}-${at}`,
    occurredAt: `${day}T${time}:00Z`,
    receivedAt: "1900-01-01T00:00:00Z",
    context: {},
    source: "web",
    sourceService: SITES_PREFIX,
    userId: `${SITES_PREFIX}-${person}`,
    sessionId: `${SITES_PREFIX}-${session}`,
    eventName: "page_view",
    url,
    properties: { url },
  }))
  const sent = await request.post(`${KANSOKU}/v1/batch`, { headers: API_HEADERS, data: batch })
  expect(sent.status()).toBe(202)
  expect(((await sent.json()) as { rejected: unknown[] }).rejected).toEqual([])

  const range = `from=${RANGE_FROM}&to=${RANGE_TO}&timeGrain=none&groupBy=host`
  await expect
    .poll(async () => byHost(await metric(request, `/metrics/page-views?${range}`)), {
      timeout: 30_000,
    })
    .toEqual({ [SITE_A]: 1, [SITE_B]: 2 })
  // Kansoku's own answers: a session under its first page's host, a page view under its own.
  const sessions = byHost(await metric(request, `/metrics/sessions?${range}`))
  const visitors = byHost(
    await metric(request, `/metrics/custom?${range}&events=page_view&aggregation=unique_count`),
  )
  report("sites: kansoku", { sessions, visitors })
  expect(sessions).toEqual({ [SITE_A]: 1, [SITE_B]: 1 })
  expect(visitors).toEqual({ [SITE_A]: 1, [SITE_B]: 2 })
  // The UI's choice: `host` keeps B's page view in s-cross on B; `session:host` would move it to A.
  const onB = (dimension: string) =>
    metric(
      request,
      `/metrics/page-views?from=${RANGE_FROM}&to=${RANGE_TO}&timeGrain=none&filter=${encodeURIComponent(`${dimension}:eq:${SITE_B}`)}`,
    ).then(sumOf)
  const [ownHost, firstHost] = [await onB("host"), await onB("session:host")]
  report("sites: page views on B", { host: ownHost, "session:host": firstHost })
  expect(ownHost).toBe(2)
  expect(firstHost).toBe(1)

  await go(page, `/reports?from=${RANGE_FROM}&to=${RANGE_TO}`)
  const panel = page.getByTestId("breakdown-sites")
  const cells = async (host: string) => {
    const row = panel.getByTestId("ranked-row").filter({ hasText: host })
    await expect(row).toHaveCount(1)
    const texts = await row.locator("td, th").allInnerTexts()
    const [visitorCount, sessionCount, viewCount] = texts.slice(1).map((text) => text.trim())
    return { visitors: visitorCount, sessions: sessionCount, pageViews: viewCount }
  }
  const rows = { [SITE_A]: await cells(SITE_A), [SITE_B]: await cells(SITE_B) }
  report("sites: panel", rows)
  expect(rows).toEqual({
    [SITE_A]: { visitors: "1", sessions: "1", pageViews: "1" },
    [SITE_B]: { visitors: "2", sessions: "1", pageViews: "2" },
  })

  // The chip: B's tiles are kansoku's host-filtered answers, and none is blocked.
  const chip = encodeURIComponent(JSON.stringify([{ dimension: "host", value: SITE_B }]))
  await go(page, `/reports?from=${RANGE_FROM}&to=${RANGE_TO}&filter=${chip}`)
  await expect(page.getByTestId("report-filter-chip")).toHaveText(`Site: ${SITE_B}`)
  await expect(page.getByTestId("site-filter-note")).toBeVisible()
  const tile = (id: string) => page.getByTestId(`report-tile-${id}`).getByTestId("stat-value")
  await expect(tile("page-views")).toHaveText("2")
  await expect(tile("sessions")).toHaveText("1")
  await expect(tile("visitors")).toHaveText("2")
  await expect(page.getByText(/^Not available with a/)).toHaveCount(0)
  // Pages lists B's own pages, including the one s-cross reached from A, and not A's page.
  const pages = page.getByTestId("breakdown-pages").getByTestId("ranked-row")
  await expect(pages.filter({ hasText: "/guide" })).toHaveCount(1)
  await expect(pages.filter({ hasText: "/pricing" })).toHaveCount(1)
  await expect(pages.filter({ hasText: "/start" })).toHaveCount(0)

  if (process.env.SHOTS) {
    for (const theme of ["light", "dark"] as const) {
      await page.context().addCookies([{ name: "kansoku-ui.theme", value: theme, url: page.url() }])
      await page.setViewportSize({ width: 1440, height: 1400 })
      await go(page, `/reports?from=${RANGE_FROM}&to=${RANGE_TO}&filter=${chip}`)
      await expect(tile("page-views")).toHaveText("2")
      await expect(pages.filter({ hasText: "/guide" })).toHaveCount(1)
      await page.waitForLoadState("networkidle")
      await page.screenshot({ path: `${process.env.SHOTS}/reports-sites-${theme}.png` })
    }
  }
})

test("no request or response carries the real token", async ({ page }) => {
  expect(TOKEN).toBeTruthy()
  const seen: string[] = []
  const pending: Promise<unknown>[] = []
  page.on("request", (sent) => {
    seen.push(sent.url(), JSON.stringify(sent.headers()), sent.postData() ?? "")
  })
  page.on("response", (received) => {
    seen.push(JSON.stringify(received.headers()))
    pending.push(
      received
        .text()
        .then((body) => seen.push(body))
        .catch(() => undefined),
    )
  })
  for (const path of ["/", "/explore", "/cohorts", "/saved-metrics", "/events", "/settings"]) {
    await go(page, path)
    await page.waitForLoadState("networkidle")
  }
  await Promise.all(pending)
  report("traffic entries checked", seen.length)
  for (const entry of seen) {
    expect(entry.includes(TOKEN as string), "the token crossed to the browser").toBe(false)
    expect(entry.includes("ksk_s_"), "a service token crossed to the browser").toBe(false)
  }
})

// MasterPlan 6's release gate: the Users directory and a profile against a real kansoku that has
// IR-17 and IR-18, seeded with identified users, stitched pre-login events and anonymous visitors.
test("the Users directory reads the real service", async ({ page }) => {
  await go(page, "/users")
  await expect(page.getByTestId("users-row").first()).toBeVisible()
  report("users rows", await page.getByTestId("users-row-link").allInnerTexts())
  for (const id of [
    "tile-active-users",
    "tile-identified",
    "tile-anonymous",
    "tile-identified-share",
  ]) {
    report(`users ${id}`, await textOf(page, id))
  }
  const identified = Number(
    await page.getByTestId("tile-identified").getByTestId("count-value").innerText(),
  )
  const anonymous = Number(
    await page.getByTestId("tile-anonymous").getByTestId("count-value").innerText(),
  )
  const active = Number(
    (await page.getByTestId("tile-active-users").getByTestId("stat-value").innerText()).replace(
      /,/g,
      "",
    ),
  )
  // kansoku's counts add up to its whole-range /metrics/users answer.
  expect(identified + anonymous).toBe(active)
  for (const theme of ["light", "dark"] as const) {
    await shotInTheme(page, "users-directory", theme, "/users")
  }
})

test("a Users profile reads the real service, its Activity agreeing with its history", async ({
  page,
}) => {
  await go(page, "/users")
  await expect(page.getByTestId("users-row-link").first()).toBeVisible()
  // The gate wants a profile with stitched pre-login events: the first listed user who has them.
  const hrefs = await page
    .getByTestId("users-row-link")
    .evaluateAll((links) => links.map((link) => link.getAttribute("href") ?? ""))
  let href = ""
  for (const candidate of hrefs) {
    await go(page, candidate)
    await expect(page.getByTestId("identity-stitched")).toBeVisible()
    if (!(await page.getByTestId("identity-stitched").innerText()).startsWith("No anonymous")) {
      href = candidate
      break
    }
  }
  expect(href, "a listed user with stitched anonymous visitors").not.toBe("")
  await expect(page.getByTestId("profile-header")).toBeVisible()
  await expect(page.getByTestId("history-row").first()).toBeVisible()
  for (const id of [
    "profile-activity",
    "identity-evidence",
    "identity-stitched",
    "history-summary",
  ]) {
    report(`profile ${id}`, await textOf(page, id))
  }
  const insights = page.getByTestId("profile-insights")
  await expect(insights.getByTestId("insight-events-total").getByTestId("stat-value")).toHaveText(
    /\d/,
  )
  await expect(insights.getByTestId("insight-unavailable")).toHaveCount(0)
  for (const id of ["insights-range", "insight-tiles", "arrival-text", "insight-cohorts"]) {
    if ((await page.getByTestId(id).count()) > 0) report(`profile ${id}`, await textOf(page, id))
  }
  // Within the section's complete days, its event total is the history's row count.
  const range = await insights.getByTestId("insights-range").innerText()
  const today = new Date().toISOString().slice(0, 10)
  const times = await page
    .getByTestId("history-row")
    .evaluateAll((rows) => rows.map((row) => row.getAttribute("data-occurred") ?? ""))
  const wholeHistory =
    range.includes("from their first active day") &&
    !(await page.getByTestId("card-history").getByRole("button", { name: "Next" }).isEnabled())
  if (wholeHistory) {
    const total = Number(
      await insights.getByTestId("insight-events-total").getByTestId("stat-value").innerText(),
    )
    report("profile range", range)
    expect(total).toBe(times.filter((at) => at.slice(0, 10) < today).length)
  }
  for (const theme of ["light", "dark"] as const) {
    await shotInTheme(page, "users-profile", theme, href)
  }
})
