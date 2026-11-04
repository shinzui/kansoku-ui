import { expect, test } from "@playwright/test"

test("the placeholder renders in Paper Mono with a working theme toggle and sheet", async ({
  page,
}) => {
  const errors: string[] = []
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text())
  })
  page.on("pageerror", (error) => errors.push(error.message))

  await page.goto("/")
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" })
  const heading = page.getByRole("heading", { name: "kansoku", level: 1 })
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

  await page.getByRole("button", { name: "Open sheet" }).click()
  await expect(page.getByText("Right sheet placeholder")).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(page.getByText("Right sheet placeholder")).toBeHidden()

  await page.getByRole("button", { name: "Toggle theme" }).click()
  await expect(page.locator("html")).toHaveClass(/dark/)
  const cookies = await page.context().cookies()
  expect(cookies.find((cookie) => cookie.name === "kansoku-ui.theme")?.value).toBe("dark")

  await page.reload()
  await expect(page.locator("html")).toHaveClass(/dark/)
  const body = await (await page.request.get("/")).text()
  expect(body).toContain('class="dark"')

  expect(errors).toEqual([])
})
