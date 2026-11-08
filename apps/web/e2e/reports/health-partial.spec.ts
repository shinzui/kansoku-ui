import { parseDate } from "@internationalized/date"
import type { Page } from "@playwright/test"

import { expect, gotoShell, resetFake, test } from "../shell/fixtures"

const filter = encodeURIComponent(JSON.stringify([{ dimension: "device_class", value: "mobile" }]))
const tabs = (page: Page) => page.getByRole("navigation", { name: "Report tabs" })
const params = (page: Page) => new URL(page.url()).searchParams
const range = (page: Page) => page.getByTestId("report-range")

/** Read the parent route's authoritative date from its editor, retrying if setup crosses midnight. */
async function selectToday(page: Page) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await gotoShell(page, `/reports/health?filter=${filter}&measure=sessions`)
    await page.getByRole("button", { name: "Custom range" }).click()
    const day = (await page.getByLabel("From (UTC)").getAttribute("max"))!
    await page.getByRole("button", { name: "Cancel", exact: true }).click()
    await page.getByRole("button", { name: "Period" }).click()
    await page.getByRole("option", { name: "Today", exact: true }).click()
    await expect(range(page)).toContainText("In progress")
    if (params(page).get("from") === day) return parseDate(day)
  }
  throw new Error("UTC midnight kept changing during Today setup")
}

test.beforeEach(async ({ page }) => {
  await resetFake(page)
})

test("Today renders on the server, preserves filters, and makes complete-day destinations explicit", async ({
  page,
}) => {
  const day = await selectToday(page)
  const to = day.add({ days: 1 }).toString()
  expect(params(page).get("from")).toBe(day.toString())
  expect(params(page).get("to")).toBe(to)
  expect(params(page).get("measure")).toBe("sessions")
  await expect(page.getByTestId("report-tile-errors").getByTestId("stat-value")).toHaveText(/\d/)
  await expect(page.getByTestId("stat-delta")).toHaveCount(0)
  await expect(range(page)).not.toContainText(" vs ")
  await expect(page.getByTestId("report-partial-note").first()).toContainText(`${to} at 00:00 UTC`)
  await expect(page.getByTestId("health-errors-subtitle")).not.toContainText("the period before")
  const html = await (await page.request.get(page.url())).text()
  expect(html).toContain("In progress")
  expect(html.match(/data-testid="stat-value"/g)?.length ?? 0).toBeGreaterThanOrEqual(9)
  expect(html).not.toContain('data-testid="stat-delta"')

  for (const name of ["Web", "Marketing"]) {
    await tabs(page).getByRole("link", { name, exact: true }).click()
    await expect(page.getByTestId("report-notice")).toContainText("has no complete days")
    await expect(range(page)).toContainText(" vs ")
    expect(params(page).get("to")).toBe(to)
    expect(params(page).get("filter")).toContain("mobile")
    await tabs(page).getByRole("link", { name: "Health", exact: true }).click()
    await expect(range(page)).toContainText("In progress")
    expect(params(page).get("from")).toBe(day.toString())
  }
  await page.getByTestId("breakdown-error-pages").getByTestId("ranked-row").first().click()
  await expect(page).toHaveURL(/\/reports\/segment/)
  await expect(page.getByTestId("report-notice")).toContainText("requires complete UTC days")
  await expect(range(page)).toContainText(" vs ")
  expect(params(page).get("tab")).toBe("health")
  expect(params(page).get("to")).toBe(to)
  await page.getByRole("link", { name: "Back to Health" }).click()
  await expect(range(page)).toContainText("In progress")
  await page.goBack()
  await expect(page).toHaveURL(/\/reports\/segment/)
  await page.goForward()
  await expect(range(page)).toContainText("In progress")
  await page.reload()
  await expect(range(page)).toContainText("In progress")
  expect(params(page).get("to")).toBe(to)
})

test("custom inclusive dates apply once, validate, cancel, reload and restore comparisons", async ({
  page,
}) => {
  const day = await selectToday(page)
  const to = day.add({ days: 1 }).toString()
  const from = day.subtract({ days: 2 }).toString()
  const original = page.url()
  await page.getByRole("button", { name: "Custom range" }).click()
  await expect(page.getByLabel("From (UTC)")).toHaveValue(day.toString())
  await expect(page.getByLabel("Last day (UTC)")).toHaveValue(day.toString())
  await page.getByLabel("Last day (UTC)").fill(to)
  await expect(page.getByRole("button", { name: "Apply", exact: true })).toBeDisabled()
  await page.getByLabel("From (UTC)").fill(day.subtract({ days: 366 }).toString())
  await page.getByLabel("Last day (UTC)").fill(day.toString())
  await expect(page.getByRole("button", { name: "Apply", exact: true })).toBeDisabled()
  await page.getByRole("button", { name: "Cancel", exact: true }).click()
  expect(page.url()).toBe(original)
  await page.getByRole("button", { name: "Custom range" }).click()
  await page.getByLabel("From (UTC)").fill(from)
  await page.getByRole("button", { name: "Apply", exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`from=${from}`))
  expect(params(page).get("to")).toBe(to)
  expect(params(page).get("filter")).toContain("mobile")
  await expect(page.getByTestId("stat-delta")).toHaveCount(0)
  await page.reload()
  await expect(range(page)).toContainText("In progress")
  await page.getByRole("button", { name: "Custom range" }).click()
  await expect(page.getByLabel("From (UTC)")).toHaveValue(from)
  await expect(page.getByLabel("Last day (UTC)")).toHaveValue(day.toString())
  await page.getByRole("button", { name: "Cancel", exact: true }).click()
  await tabs(page).getByRole("link", { name: "Web", exact: true }).click()
  await expect(page.getByTestId("report-notice")).toContainText(`ends at ${day} at 00:00 UTC`)
  expect(params(page).get("to")).toBe(to)
  await tabs(page).getByRole("link", { name: "Health", exact: true }).click()
  await expect(range(page)).toContainText("In progress")
  await page.getByRole("button", { name: "Period" }).click()
  await page.getByRole("option", { name: "Last 7 days", exact: true }).click()
  await expect(range(page)).not.toContainText("In progress")
  await expect(page.getByTestId("report-tile-errors").getByTestId("stat-delta")).toContainText(
    "vs previous period",
  )
  expect(params(page).get("to")).toBe(day.toString())
  await page.goBack()
  await expect(range(page)).toContainText("In progress")
  expect(params(page).get("from")).toBe(from)
  await page.goForward()
  await expect(range(page)).not.toContainText("In progress")
})

test("partial, empty and complete Health visual inspection artifacts", async ({ page }, info) => {
  const day = await selectToday(page)
  for (const theme of ["light", "dark"]) {
    await page
      .context()
      .addCookies([{ name: "kansoku-ui.theme", value: theme, domain: "localhost", path: "/" }])
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 1000 })
      await page.context().addCookies([
        {
          name: "kansoku-ui.right-sidebar",
          value: encodeURIComponent(JSON.stringify({ open: width > 600, width: 360 })),
          domain: "localhost",
          path: "/",
        },
      ])
      for (const state of ["partial", "empty", "complete"]) {
        const query =
          state === "empty"
            ? "from=2025-06-01&to=2025-07-01"
            : state === "partial"
              ? `from=${day}&to=${day.add({ days: 1 })}`
              : ""
        await gotoShell(page, `/reports/health?${query}`)
        await expect(page.getByTestId("report-tile-errors").getByTestId("stat-value")).toBeVisible()
        if (state === "empty") await expect(page.getByTestId("health-no-vitals")).toBeVisible()
        else
          await expect(
            page.getByTestId("report-tile-vital-lcp").getByTestId("stat-value"),
          ).toBeVisible()
        await page.screenshot({
          animations: "disabled",
          path: info.outputPath(`${state}-${theme}-${width}.png`),
          fullPage: true,
        })
        if (state === "partial") {
          await page.getByRole("button", { name: "Custom range" }).click()
          await expect(page.getByRole("dialog", { name: "Custom report range" })).toBeVisible()
          await page.screenshot({
            animations: "disabled",
            path: info.outputPath(`calendar-${theme}-${width}.png`),
          })
          await page.getByRole("button", { name: "Cancel", exact: true }).click()
          await expect(page.getByRole("dialog", { name: "Custom report range" })).toBeHidden()
        }
        await page
          .getByRole("heading", { name: "Core Web Vitals", exact: true })
          .scrollIntoViewIfNeeded()
        await page.screenshot({
          animations: "disabled",
          path: info.outputPath(`${state}-vitals-${theme}-${width}.png`),
        })
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
          true,
        )
      }
    }
  }
})
