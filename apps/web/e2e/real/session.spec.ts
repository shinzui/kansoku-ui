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
