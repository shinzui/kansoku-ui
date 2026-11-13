import { expect, test } from "@playwright/test"

const fake = `http://127.0.0.1:${process.env.FAKE_PORT ?? "8090"}`

test("the application reaches the fake, and no token crosses to the browser", async ({
  page,
  request,
}) => {
  await request.post(`${fake}/__fake/reset`)
  const browserRequests: { url: string; headers: string; body: string }[] = []
  page.on("request", (sent) => {
    browserRequests.push({
      url: sent.url(),
      headers: JSON.stringify(sent.headers()),
      body: sent.postData() ?? "",
    })
  })

  await page.goto("/dev/api")
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" })
  await expect(
    page.getByRole("heading", { level: 1 }).or(page.getByText("Connections")),
  ).toBeVisible()
  await expect(page.getByText("Default — 127.0.0.1:8090 (active)")).toBeVisible()
  await expect(page.getByTestId("health")).toHaveText("live: ok, ready: ok")
  await expect(page.getByTestId("points")).toHaveText(/\d+ points/)
  // The users resource (EP-29): counts, five directory rows, the first user's profile and history.
  await expect(page.getByTestId("dev-users-counts")).toHaveText(
    /last 30 days: \d+ identified, \d+ anonymous/,
  )
  await expect(page.getByTestId("dev-users-list").getByRole("listitem")).toHaveCount(5)
  await expect(page.getByTestId("dev-user-profile")).toHaveText(/^user-\d{3}: \d+ events/)
  await expect(page.getByTestId("dev-user-events").getByRole("listitem")).toHaveCount(5)

  // The credential boundary: the browser only ever talks to the application's own origin,
  // and nothing it sends or receives carries the token.
  expect(browserRequests.length).toBeGreaterThan(0)
  for (const sent of browserRequests) {
    expect(new URL(sent.url).origin).toBe("http://localhost:3000")
    expect(`${sent.url}${sent.headers}${sent.body}`).not.toContain("ksk_s_")
  }
  expect(await page.content()).not.toContain("ksk_s_")

  // The fake saw the server's Bearer header, and its log never holds the value.
  const log = await (await request.get(`${fake}/__fake/requests`)).text()
  const entries = JSON.parse(log) as { path: string; hasAuthorization: boolean }[]
  expect(entries.find((entry) => entry.path === "/metrics/events")?.hasAuthorization).toBe(true)
  expect(entries.some((entry) => entry.path === "/health/ready")).toBe(true)
  expect(log).not.toContain("ksk_s_fake")
})

test("a kansoku problem document reaches the browser with its code", async ({ page, request }) => {
  await request.post(`${fake}/__fake/reset`)
  await page.goto("/dev/api")
  await expect(page.getByTestId("points")).toBeVisible()
  // The server function reports a failing probe as data, not as a crash.
  await request.post(`${fake}/__fake/health`, { data: { ready: false } })
  await page.reload()
  await expect(page.getByTestId("health")).toHaveText("live: ok, ready: failed")
  await request.post(`${fake}/__fake/reset`)
})
