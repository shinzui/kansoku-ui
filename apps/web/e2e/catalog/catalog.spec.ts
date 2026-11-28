import { expect, gotoShell, test } from "../shell/fixtures"

test("lists the registered events, and search narrows them", async ({ page }) => {
  await gotoShell(page, "/events")
  const table = page.getByTestId("catalog-table")
  await expect(table.getByRole("row")).toHaveCount(20)
  await page.getByLabel("Search events").fill("page")
  await expect(table.getByRole("row")).toHaveCount(3)
  await expect(table.getByRole("link", { name: "page_view" })).toBeVisible()
  await page.getByLabel("Search events").fill("durationMs")
  await expect(table.getByRole("row")).toHaveCount(3)
  await expect(table.getByRole("link", { name: "page_leave" })).toBeVisible()
  await expect(table.getByRole("link", { name: "mcp_tool_call" })).toBeVisible()
})

test("the list is server-rendered", async ({ page }) => {
  const html = await (await page.request.get("/events")).text()
  expect(html).toContain("registered events")
})

test("an event's detail shows its versions and dimensions", async ({ page }) => {
  await gotoShell(page, "/events")
  await page.getByTestId("catalog-table").getByRole("link", { name: "page_view" }).click()
  await expect(page).toHaveURL(/\/events\/page_view/)
  await expect(page.getByRole("heading", { name: "page_view", level: 1 })).toBeVisible()
  const version = page.getByTestId("version-1")
  await expect(version).toBeVisible()
  await expect(version.getByText("url", { exact: true })).toBeVisible()
  await expect(version.getByText("required", { exact: true })).toBeVisible()
  await expect(page.getByTestId("dimension-url")).toContainText("usable")
})

test("explore this event opens a filtered tab", async ({ page }) => {
  await gotoShell(page, "/events/page_view")
  await page.getByRole("button", { name: "Explore this event" }).click()
  await expect(page).toHaveURL(/\/explore\//)
  await expect(page).toHaveURL(/filters=.*event_name/)
  await expect(page.getByLabel("Filter value", { exact: true })).toHaveValue("page_view")
})

test("count this event opens a stat tab", async ({ page }) => {
  await gotoShell(page, "/events/page_view")
  await page.getByRole("button", { name: "Count this event" }).click()
  await expect(page).toHaveURL(/kind=stat/)
  await expect(page.getByTestId("stat-value")).toBeVisible()
})

test("an unknown event explains itself", async ({ page }) => {
  await gotoShell(page, "/events/does_not_exist")
  await expect(page.getByTestId("event-not-found")).toBeVisible()
  await page.getByRole("link", { name: "Back to the event catalog" }).click()
  await expect(page).toHaveURL(/\/events$/)
})
