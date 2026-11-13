// @vitest-environment jsdom
import { FileTextIcon } from "lucide-react"
import { beforeEach, describe, expect, it } from "vitest"
import { z } from "zod"

import { registerTabKind } from "./registry"
import {
  adoptTab,
  closeOthers,
  closeTab,
  duplicateTab,
  findLinkedTab,
  hydrateTabs,
  linkTab,
  moveTab,
  openTab,
  readTabs,
  renameTab,
  resetTabsForTests,
  setActive,
  setSplit,
  TABS_STORAGE_KEY,
  unlinkTab,
  updateState,
} from "./store"

registerTabKind("note", {
  label: "Note",
  icon: FileTextIcon,
  searchSchema: z.object({ note: z.string() }),
  component: () => null,
  createDefault: () => ({ note: "" }),
})

const titles = () => readTabs().tabs.map((tab) => tab.title)

beforeEach(() => {
  window.localStorage.clear()
  resetTabsForTests()
  hydrateTabs()
})

describe("tab store", () => {
  it("is empty and unhydrated until hydrateTabs runs", () => {
    resetTabsForTests()
    expect(readTabs()).toEqual({ tabs: [], activeId: null, splitId: null, hydrated: false })
    hydrateTabs()
    expect(readTabs().hydrated).toBe(true)
  })

  it("opens a tab with the kind's default state, activates it, and persists", () => {
    const id = openTab("note")
    expect(readTabs().activeId).toBe(id)
    expect(readTabs().tabs[0]).toMatchObject({ kind: "note", title: "Note", state: { note: "" } })
    const stored = JSON.parse(window.localStorage.getItem(TABS_STORAGE_KEY) ?? "{}")
    expect(stored.activeId).toBe(id)
    expect(stored.tabs).toHaveLength(1)
  })

  it("restores persisted tabs after a reload", () => {
    const id = openTab("note", { note: "hello" }, "Mine")
    resetTabsForTests()
    hydrateTabs()
    expect(readTabs().activeId).toBe(id)
    expect(readTabs().tabs[0]).toMatchObject({ title: "Mine", state: { note: "hello" } })
  })

  it("treats malformed storage as absent", () => {
    for (const raw of ["{nope", '{"tabs":"x"}', '{"tabs":[{"id":1}],"activeId":"gone"}']) {
      window.localStorage.setItem(TABS_STORAGE_KEY, raw)
      resetTabsForTests()
      hydrateTabs()
      expect(readTabs().tabs).toEqual([])
      expect(readTabs().activeId).toBeNull()
    }
  })

  it("activates the neighbour when the active tab closes", () => {
    const first = openTab("note")
    const second = openTab("note")
    const third = openTab("note")
    setActive(second)
    expect(closeTab(second)).toBe(third)
    expect(closeTab(third)).toBe(first)
    expect(closeTab(first)).toBeNull()
    expect(readTabs().tabs).toEqual([])
  })

  it("keeps the active tab when another closes", () => {
    const first = openTab("note")
    const second = openTab("note")
    expect(closeTab(first)).toBe(second)
    expect(readTabs().activeId).toBe(second)
  })

  it("renames, ignoring blanks", () => {
    const id = openTab("note")
    renameTab(id, "  Renamed ")
    renameTab(id, "   ")
    expect(titles()).toEqual(["Renamed"])
  })

  it("reorders", () => {
    const ids = [openTab("note", {}, "a"), openTab("note", {}, "b"), openTab("note", {}, "c")]
    moveTab(ids[0] as string, 2)
    expect(titles()).toEqual(["b", "c", "a"])
    moveTab(ids[0] as string, 0)
    expect(titles()).toEqual(["a", "b", "c"])
  })

  it("duplicates after the original with an independent state", () => {
    const original = { note: "x" }
    const first = openTab("note", original, "a")
    openTab("note", {}, "b")
    const copy = duplicateTab(first)
    expect(titles()).toEqual(["a", "a copy", "b"])
    expect(readTabs().activeId).toBe(copy)
    expect(readTabs().tabs[1]?.state).toEqual(original)
    expect(readTabs().tabs[1]?.state).not.toBe(original)
  })

  it("updates a tab's state", () => {
    const id = openTab("note")
    updateState(id, { note: "changed" })
    expect(readTabs().tabs[0]?.state).toEqual({ note: "changed" })
  })

  it("adopts a tab under a known id", () => {
    adoptTab("shared", "note", { note: "from a url" })
    expect(readTabs().activeId).toBe("shared")
    expect(readTabs().tabs[0]?.id).toBe("shared")
  })

  it("splits with a second tab, and swaps when the split tab becomes active", () => {
    const first = openTab("note")
    const second = openTab("note")
    setSplit(first)
    expect(readTabs().splitId).toBe(first)
    setSplit(second)
    expect(readTabs().splitId).toBe(first)
    setActive(first)
    expect(readTabs()).toMatchObject({ activeId: first, splitId: second })
    closeTab(second)
    expect(readTabs().splitId).toBeNull()
  })

  it("closes all the others", () => {
    const first = openTab("note")
    openTab("note")
    closeOthers(first)
    expect(readTabs().tabs.map((tab) => tab.id)).toEqual([first])
    expect(readTabs().activeId).toBe(first)
  })
})

describe("saved-analysis links", () => {
  const link = {
    type: "saved-analysis" as const,
    connectionId: "default",
    analysisId: "a1",
    revision: "1",
    name: "Signups",
    baseline: "{}",
  }

  it("links, finds, keeps across a reload, and unlinks without losing state", () => {
    const id = openTab("note", { note: "kept" }, "Signups")
    linkTab(id, link)
    expect(findLinkedTab("default", "a1")).toBe(id)
    expect(findLinkedTab("other", "a1")).toBeNull()
    resetTabsForTests()
    hydrateTabs()
    expect(readTabs().tabs[0]?.link).toEqual(link)
    unlinkTab(id)
    expect(readTabs().tabs[0]?.link).toBeUndefined()
    expect(readTabs().tabs[0]?.state).toEqual({ note: "kept" })
    expect(findLinkedTab("default", "a1")).toBeNull()
  })

  it("never copies a link into a duplicate", () => {
    const id = openTab("note", { note: "kept" }, "Signups")
    linkTab(id, link)
    const copy = duplicateTab(id)
    expect(readTabs().tabs.find((tab) => tab.id === copy)?.link).toBeUndefined()
    expect(findLinkedTab("default", "a1")).toBe(id)
  })

  it("keeps a stored tab whose link is malformed, dropping the link", () => {
    window.localStorage.setItem(
      TABS_STORAGE_KEY,
      JSON.stringify({
        tabs: [
          {
            id: "t1",
            kind: "note",
            title: "Old",
            state: { note: "" },
            createdAt: "2026-11-12T00:00:00Z",
            link: { type: "saved-analysis", analysisId: 7 },
          },
        ],
        activeId: "t1",
      }),
    )
    resetTabsForTests()
    hydrateTabs()
    expect(readTabs().tabs).toHaveLength(1)
    expect(readTabs().tabs[0]).not.toHaveProperty("link")
  })
})
