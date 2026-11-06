import { type Page, test as base, expect } from "@playwright/test"

export { expect }

export const FAKE = `http://127.0.0.1:${process.env.FAKE_PORT ?? "8090"}`

/**
 * A request the previous test's page left unanswered when it closed: the dev server reports it as
 * an internal error, and Vite replays that to the next page that connects.
 */
const ABORTED_BY_A_CLOSED_PAGE = /^\[vite\] Internal Server Error\s+aborted\s+at abortIncoming/

/** Fails on console errors, ignoring the network noise a test provokes on purpose. */
export const test = base.extend<{ consoleErrors: string[] }>({
  consoleErrors: [
    async ({ page }, use) => {
      const errors: string[] = []
      page.on("console", (message) => {
        const text = message.text()
        if (
          message.type() === "error" &&
          !/Failed to load resource/.test(text) &&
          !ABORTED_BY_A_CLOSED_PAGE.test(text)
        ) {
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

/** One placeholder tab in a fresh browser: a shared URL, so no other kind's default is involved. */
export async function gotoPlaceholderTab(page: Page) {
  const id = crypto.randomUUID()
  await gotoShell(page, `/explore/${id}?tabKind=placeholder&note=`)
  await expect(page.getByLabel("Note")).toBeVisible()
}

export async function resetFake(page: Page) {
  await page.request.post(`${FAKE}/__fake/reset`)
}
