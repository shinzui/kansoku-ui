import { expect, test } from "@playwright/test"

test("the shell renders in Paper Mono with a server-side theme", async ({ page }) => {
  const errors: string[] = []
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text())
  })
  page.on("pageerror", (error) => errors.push(error.message))

  await page.goto("/")
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" })
  const heading = page.getByRole("heading", { level: 1 })
  await expect(heading).toBeVisible()

  // document.fonts.check returns true even when no face matches, so assert a loaded FontFace.
  await expect
    .poll(() =>
      page.evaluate(() =>
        [...document.fonts].some(
          (face) => face.family.includes("Paper Mono") && face.status === "loaded",
        ),
      ),
    )
    .toBe(true)
  await expect(heading).toHaveCSS("font-family", /Paper Mono/)
  await expect(page.locator("html")).not.toHaveClass(/dark/)

  await page.getByTestId("theme-toggle").click()
  await expect(page.locator("html")).toHaveClass(/dark/)
  const cookies = await page.context().cookies()
  expect(cookies.find((cookie) => cookie.name === "kansoku-ui.theme")?.value).toBe("dark")

  await page.reload()
  await expect(page.locator("html")).toHaveClass(/dark/)
  const body = await (await page.request.get("/")).text()
  expect(body).toContain('class="dark"')

  expect(errors).toEqual([])
})
