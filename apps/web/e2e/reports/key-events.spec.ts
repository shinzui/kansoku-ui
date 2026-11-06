import type { Page } from "@playwright/test"

import { createDefinition } from "../saved/fixtures"
import { expect, gotoShell, resetFake, test } from "../shell/fixtures"

const uniqueUsers = (name: string, event: string) => ({
  name,
  eventNames: [event],
  aggregation: "unique_count",
  aggregationProperty: null,
  filters: [] as string[],
  groupBy: [],
  timeGrain: null,
})

/** The saved ratio a key event is (ADR-10), written as another client would. */
export function keyEventDefinition(
  role: "conversion" | "important",
  event: string,
  description = "",
) {
  const name = `key:${role}:${event}`
  return {
    name,
    description: description === "" ? null : description,
    numerator: uniqueUsers(`${name} numerator`, event),
    denominator: uniqueUsers(`${name} denominator`, "page_view"),
  }
}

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
