import { type Page, test as base, expect } from "@playwright/test"

export { expect }

export const FAKE = `http://127.0.0.1:${process.env.FAKE_PORT ?? "8090"}`

/** Fails on console errors, ignoring the network noise a test provokes on purpose. */
export const test = base.extend<{ consoleErrors: string[] }>({
  consoleErrors: [
    async ({ page }, use) => {
      const errors: string[] = []
      page.on("console", (message) => {
        if (message.type() === "error" && !/Failed to load resource/.test(message.text())) {
          errors.push(message.text())
        }
      })
      page.on("pageerror", (error) => errors.push(error.message))
      await use(errors)
      expect(errors).toEqual([])
    },
    { auto: true },
  ],
})

/** A page is interactive only once hydrated: keystrokes sent earlier reach no listener. */
export async function gotoShell(page: Page, path: string) {
  await page.goto(path)
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" })
  await expect(page.getByRole("navigation", { name: "Sections" })).toBeVisible()
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeAttached()
}

/** Opens a tab of a kind through the strip's new-tab menu, by the kind's label. */
export async function openTab(page: Page, label = "Placeholder") {
  await page.getByRole("button", { name: "New tab" }).click()
  const item = page.getByRole("menuitem", { name: label })
  await item.click()
  // Keystrokes are ignored while an overlay is still closing.
  await expect(item).toBeHidden()
}

export async function resetFake(page: Page) {
  await page.request.post(`${FAKE}/__fake/reset`)
}
