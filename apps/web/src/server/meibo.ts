import type { PeopleAnswer, PeopleSearchAnswer, TeamsAnswer } from "@kansoku-ui/api/server"
import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { meiboDirectory } from "./meibo.server"

/** What the browser may ask about: analytics IDs, at most a page's worth. */
const peopleInput = z.object({ ids: z.array(z.string().min(1).max(256)).max(500) })

/**
 * Who the given analytics IDs are in the Meibo directory (ADR-17): `off` when this server has no
 * directory, `unavailable` when it could not be read. Only Shōmei-shaped IDs are looked up.
 */
export const lookupPeople = createServerFn({ method: "POST" })
  .validator(peopleInput)
  .handler(async ({ data }): Promise<PeopleAnswer> => {
    const directory = meiboDirectory()
    if (directory === null) return { state: "off" }
    try {
      return await directory.people(data.ids)
    } catch {
      return { state: "unavailable" }
    }
  })

/** The organization's teams, for the Users page's team filter. */
export const listMeiboTeams = createServerFn({ method: "GET" }).handler(
  async (): Promise<TeamsAnswer> => {
    const directory = meiboDirectory()
    if (directory === null) return { state: "off" }
    try {
      return await directory.teams()
    } catch {
      return { state: "unavailable" }
    }
  },
)

/**
 * The organization's members whose handle or display name starts with the typed text (ADR-17).
 * The text goes to Meibo only; kansoku still decides which of those people are analytics users.
 */
export const searchMeiboPeople = createServerFn({ method: "GET" })
  .validator(z.object({ text: z.string().max(256) }))
  .handler(async ({ data }): Promise<PeopleSearchAnswer> => {
    const directory = meiboDirectory()
    if (directory === null) return { state: "off" }
    try {
      return await directory.searchPeople(data.text)
    } catch {
      return { state: "unavailable" }
    }
  })
