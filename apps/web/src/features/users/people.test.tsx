import type { MeiboPerson, PeopleAnswer } from "@kansoku-ui/api/server"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, render, screen, waitFor, within } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { MembersPreview } from "@/features/cohorts/members-preview"

const ADA = "user_01m9aaaaaaaaaaaaaaaaaaaaaa"
const ada: MeiboPerson = {
  principalId: "person_00ada",
  kind: "person",
  handle: "ada",
  displayName: "Ada Lovelace",
  lifecycle: "active",
  avatar: "present",
  description: "Writes the analytical engine's programs",
  teams: [{ id: "team_00eng", handle: "engineering", displayName: "Engineering" }],
}

const boundary = vi.hoisted(() => ({
  listCohortMembers: vi.fn(),
  getCohortSize: vi.fn(),
  lookupPeople: vi.fn(),
}))
vi.mock("@/server/kansoku", () => ({
  listCohortMembers: boundary.listCohortMembers,
  getCohortSize: boundary.getCohortSize,
}))
vi.mock("@/server/meibo", () => ({ lookupPeople: boundary.lookupPeople }))
vi.mock("@/lib/connection", () => ({
  useConnection: () => ({ active: { id: "default", name: "Default" } }),
}))
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<typeof import("@tanstack/react-router")>()),
  Link: ({ children }: { children: ReactNode }) => <a data-testid="member-link">{children}</a>,
}))

const clients: QueryClient[] = []
function renderMembers() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  clients.push(client)
  return render(
    <QueryClientProvider client={client}>
      <MembersPreview id="cohort-1" range={{ from: "2026-11-01", to: "2026-12-01" }} />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  boundary.getCohortSize.mockResolvedValue({ ok: true, data: { size: 2 } })
  boundary.listCohortMembers.mockResolvedValue({
    ok: true,
    data: {
      edges: [
        { node: ADA, cursor: "1" },
        { node: "user-001", cursor: "2" },
      ],
      pageInfo: { hasNextPage: false, hasPreviousPage: false },
    },
  })
})

afterEach(() => {
  cleanup()
  for (const client of clients.splice(0)) client.clear()
  vi.clearAllMocks()
})

describe("directory people", () => {
  it("names a Shōmei-shaped member with their avatar and teams, and asks only about them", async () => {
    boundary.lookupPeople.mockResolvedValue({
      state: "ok",
      people: { [ADA]: ada },
    } satisfies PeopleAnswer)
    renderMembers()
    const name = await screen.findByTestId("person-name")
    expect(name.textContent).toContain("Ada Lovelace")
    expect(name.textContent).toContain("@ada · Engineering")
    expect(name.closest("li")?.querySelector("img")?.getAttribute("src")).toBe(
      "/api/meibo/avatar/person_00ada",
    )
    // Another product's ID is shown as it always was, and never asked about.
    const links = screen.getAllByTestId("member-link")
    expect(within(links[1]!).getByText("user-001")).toBeTruthy()
    expect(boundary.lookupPeople).toHaveBeenCalledWith({ data: { ids: [ADA] } })
  })

  it("shows bare IDs when the directory is unavailable", async () => {
    boundary.lookupPeople.mockResolvedValue({ state: "unavailable" } satisfies PeopleAnswer)
    renderMembers()
    await waitFor(() => expect(boundary.lookupPeople).toHaveBeenCalled())
    expect(await screen.findByText(ADA)).toBeTruthy()
    expect(screen.queryByTestId("person-name")).toBeNull()
  })

  it("asks nothing when no member is Shōmei-shaped", async () => {
    boundary.listCohortMembers.mockResolvedValue({
      ok: true,
      data: {
        edges: [{ node: "user-001", cursor: "1" }],
        pageInfo: { hasNextPage: false, hasPreviousPage: false },
      },
    })
    renderMembers()
    expect(await screen.findByText("user-001")).toBeTruthy()
    expect(boundary.lookupPeople).not.toHaveBeenCalled()
  })
})
