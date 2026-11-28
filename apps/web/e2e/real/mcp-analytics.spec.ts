import { expect, test } from "@playwright/test"

const server = process.env.KANSOKU_MCP_BROWSER_SERVER
const session = process.env.KANSOKU_MCP_BROWSER_SESSION
const backend = process.env.KANSOKU_MCP_BACKEND_ORIGIN

test("MCP analytics shows the packed SDK's real dispatch and isolates connections", async ({
  page,
}) => {
  test.skip(
    !server || !session || !backend,
    "Run test:mcp-live to create the owned backend and packed SDK fixture",
  )
  const leaked: string[] = []
  page.on("request", (request) => {
    if (
      new URL(request.url()).origin === backend ||
      Object.keys(request.headers()).some(
        (name) => name === "authorization" || name === "x-api-key",
      )
    ) {
      leaked.push(new URL(request.url()).pathname)
    }
  })
  await page.goto("/")
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" })
  await page.getByRole("link", { name: "MCP Analytics" }).click()
  await page.getByLabel("MCP server").fill(server!)
  await page.getByRole("button", { name: "Today so far" }).click()
  await expect(page.getByText(/UTC .*partial day/)).toBeVisible()
  await expect(page.getByTestId("mcp-total-calls")).toContainText("3")
  await expect(page.getByTestId("mcp-total-failed-calls")).toContainText("1")
  await expect(page.getByTestId("mcp-total-failure-rate")).toContainText("33.3%")
  await expect(page.getByTestId("mcp-total-linked-calls")).toContainText("2 of 3")
  await expect(page.getByTestId("mcp-total-observed-sessions")).toContainText("1")

  await page.getByRole("button", { name: `Open session ${session} on ${server}` }).press("Enter")
  const sheet = page.getByRole("dialog", { name: "MCP session" })
  const toolRows = sheet.getByRole("listitem").filter({ hasText: "search" })
  await expect(toolRows).toHaveCount(2)
  await expect(toolRows.nth(0)).toContainText("Success")
  await expect(toolRows.nth(1)).toContainText("Tool error")
  await page.keyboard.press("Escape")
  await expect(sheet).toBeHidden()
  await page.getByRole("button", { name: `Inspect failures for search on ${server}` }).click()
  const quality = page.getByRole("table", { name: "MCP tool quality" })
  await expect(
    quality.getByRole("row").filter({ hasText: "Unreported" }).getByRole("cell").nth(1),
  ).toHaveText("1")

  await page.getByRole("button", { name: /Connection/ }).click()
  await page.getByRole("option", { name: /Empty account/ }).click()
  await expect(page.getByTestId("mcp-total-calls").getByText("0", { exact: true })).toBeVisible()
  await expect(page.getByTestId("mcp-total-failure-rate")).toContainText("Unavailable")
  await expect(page.getByText("No linked sessions in this UTC range.")).toBeVisible()
  await expect(page.getByRole("button", { name: /Open session/ })).toHaveCount(0)
  expect(leaked).toEqual([])
})
