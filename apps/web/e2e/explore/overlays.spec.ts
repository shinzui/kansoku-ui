import { readFile } from "node:fs/promises"

import { chart, expect, gotoShell, test } from "./fixtures"

const TAB = "00000000-0000-4000-8000-0000000000a2"
const at = (route: string, extra = "") =>
  `/explore/${TAB}?tabKind=metric&route=${route}&from=2026-07-01&to=2026-07-31&timeGrain=day&filters=%5B%5D${extra}`
const options = (page: Parameters<typeof gotoShell>[0]) =>
  page.getByTestId("chart-options:overlays")
const lines = (page: Parameters<typeof gotoShell>[0]) => chart(page).locator("g.ts-chart__line")

test("the section is there for a line and gone for a table", async ({ page }) => {
  await gotoShell(page, at("events"))
  await expect(chart(page)).toBeVisible()
  await expect(options(page)).toBeVisible()
  await page.getByRole("radio", { name: "Table", exact: true }).click()
  await expect(options(page)).toHaveCount(0)
})

test("a moving average adds a line, and survives a reload", async ({ page }) => {
  await gotoShell(page, at("events"))
  await expect(lines(page)).toHaveCount(1)
  await options(page).getByLabel("Moving average").fill("7")
  await expect(page).toHaveURL(/ma=7/)
  await expect(lines(page)).toHaveCount(2)
  await expect(page.getByTestId("overlay-caption")).toHaveText(
    "7-day moving average; no average where a day is missing",
  )
  await page.reload()
  await expect(lines(page)).toHaveCount(2)
  await expect(options(page).getByLabel("Moving average")).toHaveValue("7")
})

test("a preset sets the window, and clearing the field turns it off", async ({ page }) => {
  await gotoShell(page, at("events"))
  await expect(chart(page)).toBeVisible()
  await options(page).getByRole("button", { name: "28", exact: true }).click()
  await expect(page).toHaveURL(/ma=28/)
  await options(page).getByLabel("Moving average").fill("")
  await expect(page).not.toHaveURL(/ma=/)
  await expect(page.getByTestId("overlay-caption")).toHaveCount(0)
})

test("a cumulative total is offered only for what can be summed, and clears an average", async ({
  page,
}) => {
  await gotoShell(page, at("events", "&ma=7"))
  await expect(chart(page)).toBeVisible()
  await options(page).locator("label", { hasText: "Cumulative total" }).click()
  await expect(page).toHaveURL(/cum=true/)
  await expect(page).not.toHaveURL(/ma=/)
  await expect(options(page).getByLabel("Moving average")).toHaveValue("")
  await expect(page.getByTestId("overlay-caption")).toHaveText("Running total over the range")
  await expect(lines(page)).toHaveCount(1)
})

test("unique users cannot be summed over time, so they offer no running total", async ({
  page,
}) => {
  await gotoShell(page, at("users"))
  await expect(chart(page)).toBeVisible()
  await expect(options(page)).toBeVisible()
  await expect(options(page).getByText("Cumulative total")).toHaveCount(0)
})

test("a URL with both draws the running total", async ({ page }) => {
  await gotoShell(page, at("events", "&ma=7&cum=true"))
  await expect(chart(page)).toBeVisible()
  await expect(page.getByTestId("overlay-caption")).toHaveText("Running total over the range")
})

test("a reference line, a band, and a note draw, survive a reload, and can go", async ({
  page,
}) => {
  await gotoShell(page, at("events"))
  await expect(chart(page)).toBeVisible()

  const referenced = page.getByTestId("overlay-lines")
  await referenced.getByLabel("Line value").fill("400")
  await referenced.getByLabel("Line label").fill("target")
  await referenced.getByRole("button", { name: "Add line" }).click()
  await expect(page).toHaveURL(/lines=/)
  await expect(chart(page)).toContainText("target")

  const banded = page.getByTestId("overlay-bands")
  await banded.getByLabel("Band start").fill("2026-07-13")
  await banded.getByLabel("Band end").fill("2026-07-20")
  await banded.getByLabel("Band label").fill("campaign")
  await banded.getByRole("button", { name: "Add band" }).click()
  await expect(page).toHaveURL(/bands=/)
  await expect(chart(page)).toContainText("campaign")

  const noted = page.getByTestId("overlay-notes")
  await noted.getByLabel("Note date").fill("2026-07-10")
  await noted.getByLabel("Note text").fill("Launch")
  await noted.getByRole("button", { name: "Add note" }).click()
  await expect(page).toHaveURL(/notes=/)
  await expect(chart(page)).toContainText("Launch")

  await page.reload()
  await expect(chart(page)).toContainText("target")
  await expect(chart(page)).toContainText("campaign")
  await expect(chart(page)).toContainText("Launch")

  await page.getByRole("button", { name: /Remove line at 400/ }).click()
  await page.getByRole("button", { name: /Remove band/ }).click()
  await page.getByRole("button", { name: /Remove note on/ }).click()
  await expect(page).not.toHaveURL(/lines=|bands=|notes=/)
  await expect(chart(page)).not.toContainText("Launch")
})

test("a reversed band is refused, with the reason", async ({ page }) => {
  await gotoShell(page, at("events"))
  await expect(chart(page)).toBeVisible()
  const banded = page.getByTestId("overlay-bands")
  await banded.getByLabel("Band start").fill("2026-07-20")
  await banded.getByLabel("Band end").fill("2026-07-13")
  await expect(page.getByTestId("band-refused")).toContainText("ends after it starts")
  await expect(banded.getByRole("button", { name: "Add band" })).toBeDisabled()
})

test("a note outside the range is kept, greyed, and not drawn", async ({ page }) => {
  const notes = encodeURIComponent(JSON.stringify([{ at: "2026-09-01", text: "Later" }]))
  await gotoShell(page, at("events", `&notes=${notes}`))
  await expect(chart(page)).toBeVisible()
  await expect(chart(page)).not.toContainText("Later")
  await expect(page.getByTestId("overlay-notes")).toContainText("outside the range")
})

test("a clicked point can take a note, which reaches the downloaded SVG", async ({ page }) => {
  await gotoShell(page, at("events", "&kind=column"))
  await expect(chart(page)).toBeVisible()
  await chart(page).focus()
  await page.keyboard.press("ArrowRight")
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL(/sheet=point/)
  const form = page.getByTestId("add-note")
  await form.getByLabel("Add a note on this date").fill("From a point")
  await form.getByRole("button", { name: "Add" }).click()
  await expect(page).toHaveURL(/notes=/)
  await expect(page).toHaveURL(/2026-07-0/)
  await page.getByRole("button", { name: "Close", exact: true }).click()
  await expect(chart(page)).toContainText("From a point")

  const download = page.waitForEvent("download")
  await page.getByRole("button", { name: "Download" }).click()
  await page.getByRole("menuitem", { name: "Download SVG" }).click()
  const file = await (await download).path()
  expect(await readFile(file, "utf8")).toContain("From a point")
})

test("kinds without overlays ignore them, without an error", async ({ page }) => {
  const extras = encodeURIComponent(
    JSON.stringify([{ axis: "x", from: "2026-07-13", to: "2026-07-20", label: "campaign" }]),
  )
  const notes = encodeURIComponent(JSON.stringify([{ at: "2026-07-10", text: "Launch" }]))
  await gotoShell(
    page,
    at(
      "events",
      `&groupBy=%5B%22source%22%5D&kind=column-stacked&ma=7&cum=true&bands=${extras}&notes=${notes}`,
    ),
  )
  await expect(chart(page)).toBeVisible()
  await expect(chart(page)).not.toContainText("campaign")
  await expect(chart(page)).not.toContainText("Launch")
  await expect(page.getByTestId("overlay-caption")).toHaveCount(0)
  await expect(options(page)).toHaveCount(0)
})

test("a stickiness tab in panels ignores an average", async ({ page }) => {
  await gotoShell(page, at("stickiness", "&ma=7"))
  await expect(chart(page)).toBeVisible()
  await expect(page.getByRole("radio", { name: "Panels" })).toBeChecked()
  await expect(page.getByTestId("overlay-caption")).toHaveCount(0)
})
