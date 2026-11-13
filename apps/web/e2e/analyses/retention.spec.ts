import type { Page } from "@playwright/test"

import { chart, expect, FAKE, openKind, panel, resetFake, test } from "./fixtures"

async function openAdvanced(page: Page) {
  await page.getByTestId("retention-advanced").getByRole("button", { name: "Advanced" }).click()
}

async function chooseEvent(page: Page, side: string, event: string) {
  await page.getByTestId(side).getByRole("button", { name: event, exact: true }).click()
}

async function choosePeriods(page: Page, label: string) {
  await page
    .getByTestId("retention-period")
    .getByRole("button", { name: /Periods/ })
    .click()
  const option = page.getByRole("option", { name: label, exact: true })
  await option.click()
  await expect(option).toBeHidden()
}

test.beforeEach(async ({ page }) => {
  await openKind(page, "Retention", "retention-builder")
})

test("leads with the average curve over the cohort table, hatching immature cells", async ({
  page,
}) => {
  await expect(chart(page)).toBeVisible()
  await expect(panel(page).getByTestId("retention-average")).toBeVisible()
  const table = panel(page).getByTestId("retention-table")
  const cells = table.locator(".ts-chart__rect rect")
  await expect(cells.first()).toBeAttached()
  // Every cohort and the Average row, by People, D0 and each offset some cohort has reached.
  expect(await cells.count()).toBeGreaterThan(30 * 4)
  const hatched = await cells.evaluateAll(
    (rects) =>
      rects.filter((rect) =>
        `${rect.getAttribute("fill")}${rect.getAttribute("style")}`.includes("hatch"),
      ).length,
  )
  expect(hatched).toBeGreaterThan(0)
  // Also the chart's accessible description; the visible note is the paragraph.
  await expect(
    panel(page).locator("p", { hasText: "Hatched cells are not yet observable." }),
  ).toBeVisible()
  await expect(table).toContainText("%")
})

test("switches to curves and to counts", async ({ page }) => {
  await expect(chart(page)).toBeVisible()
  await page.locator("label", { hasText: "Show percentages" }).click()
  await expect(page).toHaveURL(/percent=false/)
  await expect(panel(page).getByTestId("retention-table")).not.toContainText("%")
  await page.getByRole("radio", { name: "Curves" }).click()
  await expect(panel(page).locator("g.ts-chart__line").first()).toBeVisible()
  await expect(page).toHaveURL(/kind=retention-curves/)
})

test("offsets add sorted, deduplicate, and reset", async ({ page }) => {
  const add = page.getByLabel("Add offset")
  await add.fill("3")
  await add.press("Enter")
  await expect(page.getByTestId("offsets")).toHaveText(/^1\s*3\s*7\s*14\s*30$/)
  await add.fill("7")
  await add.press("Enter")
  await expect(page.getByTestId("offsets").locator("button")).toHaveCount(5)
  await page.getByRole("button", { name: "Remove offset 3", exact: true }).click()
  await expect(page.getByTestId("offsets").locator("button")).toHaveCount(4)
  await page.getByRole("button", { name: "Reset" }).click()
  await expect(page).toHaveURL(/days=/)
})

test("a range past today is refused before the request", async ({ page }) => {
  await expect(chart(page)).toBeVisible()
  await page.getByLabel("To (exclusive)").fill("2999-01-01")
  await expect(page.getByTestId("query-problems")).toContainText("complete UTC days")
  await expect(page.getByRole("button", { name: "Run" })).toBeDisabled()
})

test("the server's unclosed window renders verbatim when it arrives anyway", async ({
  page,
  context,
}) => {
  // A browser clock ahead of the server's passes the pre-flight; kansoku's answer still explains.
  await context.addInitScript(() => {
    const ahead = 2 * 86_400_000
    const RealDate = Date
    class Ahead extends RealDate {
      constructor(...args: []) {
        super(...args)
        if (args.length === 0) this.setTime(RealDate.now() + ahead)
      }
      static override now() {
        return RealDate.now() + ahead
      }
    }
    globalThis.Date = Ahead as DateConstructor
  })
  await page.reload()
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)
  await page.getByLabel("To (exclusive)").fill(tomorrow)
  const error = page.getByTestId("chart-error")
  await expect(error).toContainText("unclosed_observation_window", { timeout: 10_000 })
  await expect(error).toContainText("permanent")
  await expect(page.getByRole("button", { name: "Retry" })).toHaveCount(0)
})

test("organizations reveal attribution", async ({ page }) => {
  await openAdvanced(page)
  await expect(page.getByRole("button", { name: /Attribution/ })).toHaveCount(0)
  await page
    .getByRole("radiogroup", { name: "Aggregate" })
    .getByRole("radio", { name: "Organizations" })
    .click()
  await expect(page.getByRole("button", { name: /Attribution/ })).toBeVisible()
  await expect(page).toHaveURL(/aggregate=organizations/)
})

const FIXED = "from=2026-07-01&to=2026-07-31"
const GROUPED = `route=retention&${FIXED}&timeGrain=day&filters=%5B%5D&days=%5B1%2C7%2C14%5D&groupBy=%5B%22source%22%5D`

test("the matrix has a People column, period columns and an Average row", async ({ page }) => {
  await page.getByRole("radio", { name: "Matrix" }).click()
  await expect(chart(page)).toBeVisible()
  await expect(chart(page)).toContainText("People")
  await expect(chart(page)).toContainText("D0")
  await expect(chart(page)).toContainText("D7")
  await expect(chart(page)).toContainText("Average")
  await expect(chart(page)).not.toContainText("+7")
})

test("grouped curves draw one toggling line per segment, or the cohort days", async ({ page }) => {
  await page.goto(
    `/explore/00000000-0000-4000-8000-0000000000cc?tabKind=retention&${GROUPED}&kind=retention-curves`,
  )
  await expect(chart(page)).toBeVisible()
  const legend = panel(page).getByRole("group", { name: "Series visibility" }).getByRole("button")
  await expect(legend).toHaveCount(4)
  const lines = panel(page).locator("g.ts-chart__line")
  const strokes = () =>
    lines
      .locator("path")
      .evaluateAll((paths) => new Set(paths.map((path) => path.getAttribute("stroke"))).size)
  await expect.poll(strokes).toBe(4)
  await legend.first().click()
  await expect.poll(strokes).toBe(3)

  await page
    .getByRole("radiogroup", { name: "Lines" })
    .getByRole("radio", { name: "Cohort days" })
    .click()
  await expect(page).toHaveURL(/curves=cohorts/)
  await expect(legend).toHaveCount(0)
})

test("the trend draws day-N lines and survives a reload", async ({ page }) => {
  await expect(chart(page)).toBeVisible()
  await page.getByRole("radio", { name: "Trend" }).click()
  await expect(page).toHaveURL(/kind=retention-trend/)
  await expect(panel(page).locator("g.ts-chart__line").first()).toBeVisible()
  await page.reload()
  await expect(panel(page).locator("g.ts-chart__line").first()).toBeVisible()
  await expect(page.getByRole("radio", { name: "Trend" })).toBeChecked()
})

test("a grouped trend shows one offset, chosen in the tab", async ({ page }) => {
  await page.goto(
    `/explore/00000000-0000-4000-8000-0000000000cd?tabKind=retention&${GROUPED}&kind=retention-trend`,
  )
  await expect(chart(page)).toBeVisible()
  await page.getByRole("button", { name: /Offset/ }).click()
  await page.getByRole("option", { name: "Day 7" }).click()
  await expect(page).toHaveURL(/trendOffset=7/)
  await expect(panel(page).locator("g.ts-chart__line").first()).toBeVisible()
})

test.describe("the cohort analysis panel", () => {
  test("a new tab asks today's daily question with custom offsets", async ({ page }) => {
    const period = page.getByTestId("retention-period")
    await expect(period.getByRole("radio", { name: "Days" })).toBeChecked()
    await expect(period.getByRole("button", { name: /Periods/ })).toContainText("Custom offsets")
    await expect(page.getByTestId("offsets")).toBeVisible()
    await expect(
      page.getByTestId("retention-start").getByRole("button", { name: "Any activity" }),
    ).toHaveAttribute("aria-pressed", "true")
    await expect(chart(page)).toBeVisible()
    await expect(page).not.toHaveURL(/period=/)
  })

  test("weekly cohorts with a start and a return event reach the query", async ({ page }) => {
    await chooseEvent(page, "retention-start", "user_registered")
    await chooseEvent(page, "retention-return", "feature_used")
    await page.getByTestId("retention-period").getByRole("radio", { name: "Weeks" }).click()
    await expect(
      page.getByTestId("retention-period").getByRole("button", { name: /Periods/ }),
    ).toContainText("7 periods")
    await choosePeriods(page, "5 periods")
    await expect(page).toHaveURL(/period=week/)
    await expect(page).toHaveURL(/days=%5B1%2C2%2C3%2C4%2C5%5D/)
    await expect(page).toHaveURL(/startEvent=user_registered/)
    await expect(page).toHaveURL(/returnEvent=feature_used/)
    await expect(page.getByTestId("retention-start-event")).toHaveText("user_registered")
    await expect(page.getByTestId("retention-return-event")).toHaveText("feature_used")
    await expect(page.getByTestId("offsets")).toHaveCount(0)
    await expect(chart(page)).toBeVisible()
    const summary = page.getByTestId("retention-summary")
    await expect(page.getByTestId("retention-sentence")).toHaveText(
      /^[\d,]+ people in \d+ weekly cohorts\. /,
    )
    await expect(summary).toContainText("Retained at W1")
    await expect(summary).toContainText(/Retained at W[1-5]/)
    await expect(summary).toContainText("People in cohorts")
    const table = panel(page).getByTestId("retention-table")
    for (const label of ["People", "W0", "W1", "Average"]) await expect(table).toContainText(label)
    await page.reload()
    await expect(
      page.getByTestId("retention-period").getByRole("radio", { name: "Weeks" }),
    ).toBeChecked()
    await expect(
      page.getByTestId("retention-return").getByRole("button", { name: "feature_used" }),
    ).toHaveAttribute("aria-pressed", "true")
  })

  test("the last answer keeps its own period's labels while a weekly one loads", async ({
    page,
  }) => {
    await expect(page.getByTestId("retention-sentence")).toContainText("daily cohorts")
    let release = () => {}
    const held = new Promise<void>((resolve) => (release = resolve))
    await page.route("**/_serverFn/**", async (route) => {
      await held
      await route.continue()
    })
    await page.getByTestId("retention-period").getByRole("radio", { name: "Weeks" }).click()
    await expect(page.getByRole("button", { name: "Running…" })).toBeVisible()
    const sentence = page.getByTestId("retention-sentence")
    await expect(sentence).toContainText("daily cohorts")
    await expect(panel(page).getByTestId("retention-table")).not.toContainText("W1")
    release()
    await expect(sentence).toContainText("weekly cohorts")
    await expect(panel(page).getByTestId("retention-table")).toContainText("W1")
  })

  test("a weekly range starting midweek says where cohorts start", async ({ page }) => {
    await page.getByLabel("From").fill("2026-06-03")
    await page.getByTestId("retention-period").getByRole("radio", { name: "Weeks" }).click()
    await expect(page.getByTestId("retention-aligned")).toHaveText("Cohorts start Monday 1 Jun.")
  })

  test("a kansoku without weekly cohorts explains itself instead of a raw problem", async ({
    page,
  }) => {
    const parameters = ["period", "startEvent", "returnEvent", "startFilter", "returnFilter"]
    await page.request.post(`${FAKE}/__fake/unsupported`, { data: { parameters } })
    try {
      await page.reload()
      await expect(chart(page)).toBeVisible()
      await page.getByTestId("retention-period").getByRole("radio", { name: "Weeks" }).click()
      const notice = page.getByTestId("retention-unsupported")
      await expect(notice).toHaveText(
        "This kansoku does not support weekly or monthly cohorts or separate events yet.",
      )
      await expect(panel(page)).not.toContainText("unsupported_query_parameter")
      await page.getByTestId("retention-period").getByRole("radio", { name: "Days" }).click()
      await expect(notice).toHaveCount(0)
      await expect(chart(page)).toBeVisible()
    } finally {
      await resetFake(page)
    }
  })

  test("saved cohorts filter both events, never one side", async ({ page }) => {
    const side = page.getByTestId("retention-start")
    await side.getByRole("button", { name: /Add filter/ }).click()
    await side.getByRole("button", { name: /Filter dimension/ }).click()
    await expect(page.getByRole("option").first()).toBeVisible()
    await expect(page.getByRole("option", { name: "cohort", exact: true })).toHaveCount(0)
    await page.keyboard.press("Escape")
    const both = page
      .locator("div", { has: page.getByText("Filters on both events", { exact: true }) })
      .last()
    await both.getByRole("button", { name: /Add filter/ }).click()
    await both
      .getByRole("button", { name: /Filter dimension/ })
      .last()
      .click()
    await expect(page.getByRole("option", { name: "cohort", exact: true })).toBeVisible()
  })
})
