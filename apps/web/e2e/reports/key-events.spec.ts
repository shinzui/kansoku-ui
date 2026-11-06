import type { Page } from "@playwright/test"

import { createDefinition } from "../saved/fixtures"
import { expect, gotoShell, resetFake, test } from "../shell/fixtures"
import { keyEventDefinition } from "./fixtures"

const control = (page: Page) => page.getByTestId("key-event-control")
const role = (page: Page, name: string) => control(page).getByRole("radio", { name })

/** Waits for the mark to reach kansoku: the control is disabled while it is written. */
async function choose(page: Page, name: string) {
  await role(page, name).click()
  await expect(role(page, name)).toBeChecked()
  await expect(role(page, name)).toBeEnabled()
}

const catalogRow = (page: Page, event: string) =>
  page
    .getByTestId("catalog-table")
    .getByRole("row")
    .filter({ has: page.getByRole("link", { name: event, exact: true }) })

test.beforeEach(async ({ page }) => {
  await resetFake(page)
})

test("marking, re-marking and unmarking a key event", async ({ page }) => {
  await gotoShell(page, "/events/user_registered")
  await expect(role(page, "Not a key event")).toBeChecked()
  await choose(page, "Conversion goal")
  await expect(control(page).getByRole("link", { name: "Edit description" })).toBeVisible()

  await gotoShell(page, "/events")
  await expect(catalogRow(page, "user_registered").getByTestId("key-event-badge")).toHaveText(
    "Conversion",
  )
  await gotoShell(page, "/saved-metrics")
  const table = page.getByTestId("definitions-table")
  await expect(table.getByRole("link", { name: "key:conversion:user_registered" })).toBeVisible()
  await expect(table.getByTestId("key-event-badge")).toHaveText("Conversion")

  await gotoShell(page, "/events/user_registered")
  await choose(page, "Important")
  await gotoShell(page, "/saved-metrics")
  await expect(table.getByRole("link", { name: "key:important:user_registered" })).toBeVisible()
  await expect(table.getByRole("link", { name: "key:conversion:user_registered" })).toHaveCount(0)

  await gotoShell(page, "/events/user_registered")
  await choose(page, "Not a key event")
  await gotoShell(page, "/saved-metrics")
  await expect(page.getByTestId("definitions-empty")).toBeVisible()
})

test("the catalog's badge is in the server-rendered HTML", async ({ page }) => {
  await createDefinition(page, keyEventDefinition("important", "feature_used", ""))
  const html = await (await page.request.get("/events")).text()
  expect(html).toContain('data-testid="key-event-badge"')
})

test("page_view cannot be a key event", async ({ page }) => {
  await gotoShell(page, "/events/page_view")
  await expect(control(page)).toContainText("cannot be a key event")
  await expect(control(page).getByRole("radio")).toHaveCount(0)
})

test("a ninth key event cannot be marked", async ({ page }) => {
  // Eight distinct names: the fake's catalog has fewer events, and kansoku does not check names.
  for (let index = 0; index < 8; index += 1) {
    await createDefinition(page, keyEventDefinition("important", `event_${index}`, ""))
  }
  await gotoShell(page, "/events/user_registered")
  await expect(page.getByTestId("key-event-limit")).toContainText("8 key events")
  await expect(role(page, "Conversion goal")).toBeDisabled()
  await expect(role(page, "Important")).toBeDisabled()
})

test("a metric named like a key event but shaped otherwise is not one", async ({ page }) => {
  const definition = keyEventDefinition("conversion", "user_registered", "")
  await createDefinition(page, {
    ...definition,
    denominator: { ...definition.denominator, eventNames: ["session_start"] },
  })
  await gotoShell(page, "/saved-metrics")
  const table = page.getByTestId("definitions-table")
  await expect(table.getByRole("link", { name: "key:conversion:user_registered" })).toBeVisible()
  await expect(table.getByTestId("key-event-badge")).toHaveCount(0)
  await gotoShell(page, "/events/user_registered")
  await expect(role(page, "Not a key event")).toBeChecked()
  await expect(control(page)).toContainText("is named like a key event but is not one")
})

test("a failed mark shows kansoku's problem", async ({ page }) => {
  await gotoShell(page, "/events/user_registered")
  // Another client marks it first: the name is now taken.
  await createDefinition(page, {
    ...keyEventDefinition("conversion", "user_registered", ""),
    numerator: {
      ...keyEventDefinition("conversion", "user_registered", "").numerator,
      filters: ["device_class:eq:mobile"],
    },
  })
  await role(page, "Conversion goal").click()
  await expect(page.getByTestId("key-event-error")).toContainText("invalid_metric")
})

const tile = (page: Page, id: string) => page.getByTestId(`report-tile-${id}`)
const KEY_TILES = ["key-converted", "key-user_registered", "key-feature_used"]

test.describe("on the Reports page", () => {
  test.beforeEach(async ({ page }) => {
    await createDefinition(page, keyEventDefinition("conversion", "user_registered"))
    await createDefinition(page, keyEventDefinition("important", "feature_used"))
  })

  test("shows Converted and a tile per key event, with rates and deltas", async ({ page }) => {
    await gotoShell(page, "/reports")
    const strip = page.getByRole("region", { name: "Key events" })
    await expect(strip.getByTestId(/^report-tile-/)).toHaveCount(3)
    for (const id of KEY_TILES) {
      await expect(tile(page, id).getByTestId("stat-value")).toContainText("%")
      await expect(tile(page, id).getByTestId("stat-delta")).toContainText("previous period")
      await expect(tile(page, id).getByTestId("stat-caption")).toContainText("on an average day")
    }
    await expect(tile(page, "key-converted")).toContainText("Converted")
    await expect(tile(page, "key-user_registered")).toContainText("Conversion goal")
    await expect(tile(page, "key-feature_used")).toContainText("Important event")
  })

  test("their rates are in the server-rendered HTML", async ({ page }) => {
    const html = await (await page.request.get("/reports")).text()
    for (const id of KEY_TILES) expect(html).toContain(`data-testid="report-tile-${id}"`)
    // Six headline tiles and three key-event tiles.
    expect(html.match(/data-testid="stat-value"/g)).toHaveLength(9)
  })

  test("under a source or device filter, count the people that traffic brought", async ({
    page,
  }) => {
    for (const [dimension, value] of [
      ["channel", "organic_search"],
      ["device_class", "mobile"],
    ] as const) {
      const filter = encodeURIComponent(JSON.stringify([{ dimension, value }]))
      await gotoShell(page, `/reports?filter=${filter}`)
      for (const id of KEY_TILES) {
        await expect(tile(page, id).getByTestId("stat-value")).toContainText("%")
        await expect(tile(page, id).getByTestId("stat-caption")).toContainText("of these visitors")
      }
    }
  })

  test("under a page filter, say why they are not available", async ({ page }) => {
    const pricing = encodeURIComponent(JSON.stringify([{ dimension: "route", value: "/pricing" }]))
    await gotoShell(page, `/reports?filter=${pricing}`)
    for (const id of KEY_TILES) {
      await expect(tile(page, id).getByTestId("report-tile-blocked")).toContainText("Page")
      await expect(tile(page, id).getByTestId("stat-value")).toHaveCount(0)
    }
  })

  test("filtered, open in the explorer as people converted by source", async ({ page }) => {
    const channel = encodeURIComponent(
      JSON.stringify([{ dimension: "channel", value: "organic_search" }]),
    )
    await gotoShell(page, `/reports?filter=${channel}`)
    await tile(page, "key-user_registered")
      .getByRole("button", { name: "Open user_registered in explorer" })
      .click()
    await expect(page).toHaveURL(/route=acquisition/)
    await expect(page).toHaveURL(/converted_users/)
  })

  test("open in the explorer as daily people", async ({ page }) => {
    await gotoShell(page, "/reports")
    await tile(page, "key-user_registered")
      .getByRole("button", { name: "Open user_registered in explorer" })
      .click()
    await expect(page).toHaveURL(/\/explore\//)
    await expect(page).toHaveURL(/aggregation=unique_count/)
    await expect(page).toHaveURL(/user_registered/)
  })
})

test("with no key events, the Reports page says how to mark one", async ({ page }) => {
  await gotoShell(page, "/reports")
  const empty = page.getByTestId("key-events-empty")
  await expect(empty).toContainText("No key events yet")
  await empty.getByRole("link", { name: "event catalog" }).click()
  await expect(page).toHaveURL(/\/events$/)
})

test("a mis-shaped key: metric draws no tile", async ({ page }) => {
  const definition = keyEventDefinition("conversion", "user_registered")
  await createDefinition(page, {
    ...definition,
    numerator: { ...definition.numerator, filters: ["device_class:eq:mobile"] },
  })
  await gotoShell(page, "/reports")
  await expect(page.getByTestId("key-events-empty")).toBeVisible()
})
