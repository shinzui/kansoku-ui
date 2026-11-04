import { expect, FAKE, gotoShell, resetFake, test } from "./fixtures"

test.beforeEach(async ({ page }) => {
  await resetFake(page)
})

test("shows the connection and a green dot against the fake", async ({ page }) => {
  await gotoShell(page, "/")
  await expect(page.getByRole("button", { name: /Default/ })).toBeVisible()
  await expect(page.getByTestId("health-dot")).toHaveAttribute("data-health", "healthy")
  await expect(page.getByTestId("refreshed")).toContainText("just now")
})

test("the dot turns amber when kansoku is live but not ready", async ({ page }) => {
  await gotoShell(page, "/")
  await expect(page.getByTestId("health-dot")).toHaveAttribute("data-health", "healthy")
  await page.request.post(`${FAKE}/__fake/health`, { data: { ready: false } })
  await page.getByRole("button", { name: "Refresh all data" }).click()
  await expect(page.getByTestId("health-dot")).toHaveAttribute("data-health", "degraded")
  await page.getByTestId("health-dot").focus()
  await expect(page.getByRole("tooltip")).toContainText("clickhouse_query_reachable")
})

test("refresh-all re-runs the health query", async ({ page }) => {
  await gotoShell(page, "/")
  await expect(page.getByTestId("health-dot")).toHaveAttribute("data-health", "healthy")
  const countOf = async () => {
    const log = (await (await page.request.get(`${FAKE}/__fake/requests`)).json()) as {
      path: string
    }[]
    return log.filter((entry) => entry.path === "/health/ready").length
  }
  const before = await countOf()
  await page.getByRole("button", { name: "Refresh all data" }).click()
  await expect.poll(countOf).toBeGreaterThan(before)
})

test("the switcher changes the account, turning the dot red on a dead one", async ({ page }) => {
  await gotoShell(page, "/")
  await expect(page.getByTestId("health-dot")).toHaveAttribute("data-health", "healthy")
  await page.getByRole("button", { name: /Default/ }).click()
  await page.getByRole("option", { name: /Down/ }).click()
  await expect(page.getByTestId("health-dot")).toHaveAttribute("data-health", "down")
  const cookies = await page.context().cookies()
  expect(cookies.find((cookie) => cookie.name === "kansoku-ui.connection")?.value).toBe("down")

  await gotoShell(page, "/")
  await expect(page.getByRole("button", { name: /Down/ })).toBeVisible()
  await expect(page.getByTestId("health-dot")).toHaveAttribute("data-health", "down")
})

test("the theme toggle cycles, and the server renders the choice", async ({ page }) => {
  await gotoShell(page, "/")
  await expect(page.locator("html")).not.toHaveClass(/dark/)
  await page.getByTestId("theme-toggle").click()
  await expect(page.locator("html")).toHaveClass(/dark/)
  await gotoShell(page, "/")
  await expect(page.locator("html")).toHaveClass(/dark/)
  const html = await (await page.request.get("/")).text()
  expect(html).toContain('class="dark')
  await page.getByTestId("theme-toggle").click()
  await expect(page.getByTestId("theme-toggle")).toHaveAttribute("aria-label", "Theme: system")
  await page.getByTestId("theme-toggle").click()
  await expect(page.locator("html")).not.toHaveClass(/dark/)
})

test("settings lists the connections and the theme", async ({ page }) => {
  await gotoShell(page, "/settings")
  await expect(page.getByRole("main").getByText("127.0.0.1:8090")).toBeVisible()
  await expect(page.getByRole("main").getByText("Active")).toBeVisible()
  await page.getByRole("button", { name: "dark" }).click()
  await expect(page.locator("html")).toHaveClass(/dark/)
})
