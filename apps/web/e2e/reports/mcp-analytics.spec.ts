import { expect, FAKE, gotoShell, resetFake, test } from "../shell/fixtures"

test.beforeEach(async ({ page }) => resetFake(page))

test("shows exact MCP totals, explicit gaps and the scoped keyboard session sheet", async ({
  page,
}) => {
  await gotoShell(page, "/")
  await page.getByRole("link", { name: "MCP Analytics" }).click()
  await expect(page.getByRole("heading", { name: "MCP Analytics" })).toBeVisible()
  await page.getByLabel("MCP server").fill("docs")
  await page.getByRole("button", { name: "Apply" }).click()
  await expect(page.getByTestId("mcp-total-calls")).toContainText("4")
  await expect(page.getByTestId("mcp-total-failure-rate")).toContainText("25%")
  await expect(page.getByTestId("mcp-total-p95-latency")).toContainText("670 ms")
  await expect(page.getByTestId("mcp-total-linked-calls")).toContainText("3 of 4")
  await expect(page.getByRole("table", { name: "Reported capability categories" })).toContainText(
    "export",
  )
  await expect(page.getByText("Unknown tool requests")).toBeVisible()
  await page.getByLabel("Group by").selectOption("model")
  const quality = page.getByRole("table", { name: "MCP tool quality" })
  await expect(quality).toContainText("reference")
  await expect(quality).toContainText("Unreported")
  await page.getByLabel("Group by").selectOption("tool")
  await page.getByRole("button", { name: "Inspect failures for search on docs" }).click()
  await expect(quality).toContainText("Unreported")
  await expect(quality).toContainText("300 ms")

  const open = page.getByRole("button", { name: /Open session .*0010 on docs/ })
  await open.press("Enter")
  const sheet = page.getByRole("dialog", { name: "MCP session" })
  await expect(
    sheet.getByRole("list", { name: "Session activity" }).getByRole("listitem"),
  ).toHaveCount(4)
  const rows = sheet.getByRole("listitem")
  await expect(rows.nth(0)).toContainText("Initialized")
  await expect(rows.nth(1)).toContainText("Success")
  await expect(rows.nth(2)).toContainText("Tool list response")
  await expect(rows.nth(3)).toContainText("Tool error")
  await page.reload()
  await expect(sheet).toContainText("Tool error")
  await expect(page).toHaveURL(/server=docs/)
  await page.goBack()
  await expect(sheet).toBeHidden()
  await expect(page.getByTestId("mcp-total-calls")).toContainText("4")
})

test("supports stateless reports, pagination, a narrowed query and a partial empty day", async ({
  page,
}) => {
  await gotoShell(page, "/mcp-analytics?server=stateless")
  await expect(page.getByTestId("mcp-total-linked-calls")).toContainText("0 of 1")
  await expect(page.getByTestId("mcp-total-observed-sessions")).toContainText("0")
  await expect(page.getByText("No linked sessions in this UTC range.")).toBeVisible()

  await page.getByLabel("MCP server").fill("busy")
  await page.getByRole("button", { name: "Apply" }).click()
  await expect(page.getByRole("alert")).toContainText("more than 1,000 groups")
  await page.getByLabel("Exact tool").fill("tool-1000")
  await page.getByRole("button", { name: "Filter tools" }).click()
  await expect(page.getByRole("table", { name: "MCP tool quality" })).toContainText("tool-1000")
  const pages = page.getByRole("navigation", { name: "Session pages" })
  const first = page.getByRole("table", { name: "MCP sessions" }).getByRole("button").first()
  const before = await first.getAttribute("aria-label")
  await pages.getByRole("button", { name: "Next" }).click()
  await expect(first).not.toHaveAttribute("aria-label", before!)
  await pages.getByRole("button", { name: "Previous" }).click()
  await expect(first).toHaveAttribute("aria-label", before!)

  await page.getByRole("button", { name: "Today so far" }).click()
  await expect(page.getByText(/UTC .*partial day/)).toBeVisible()
  await expect(
    page.getByRole("heading", { name: "No completed calls in this UTC range" }),
  ).toBeVisible()
  await expect(page.getByTestId("mcp-total-p95-latency")).toContainText("Unavailable")
  await expect(page.getByTestId("mcp-total-failure-rate")).toContainText("Unavailable")
})

test("distinguishes an invalid range, a backend failure and an unsupported service", async ({
  page,
}) => {
  await gotoShell(page, "/mcp-analytics?from=2026-02-02&to=2026-01-01")
  await expect(page.getByRole("alert")).toContainText("Choose 1–366 complete UTC days")
  await page.request.post(`${FAKE}/__fake/fail`, { data: { routes: ["/mcp/overview"] } })
  await gotoShell(page, "/mcp-analytics")
  await expect(page.getByRole("alert")).toContainText("MCP analytics is unavailable")
  await page.request.post(`${FAKE}/__fake/fail`, { data: { routes: [] } })
  await page.getByRole("button", { name: "Retry" }).click()
  await expect(page.getByTestId("mcp-total-calls")).toBeVisible()
  await page.request.post(`${FAKE}/__fake/absent`, { data: { routes: ["/mcp"] } })
  await gotoShell(page, "/mcp-analytics")
  await expect(page.getByRole("alert")).toContainText("Update the backend")
  await resetFake(page)
})
