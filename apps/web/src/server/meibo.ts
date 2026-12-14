import type {
  MeiboTeam,
  PeopleAnswer,
  PeopleSearchAnswer,
  TeamsAnswer,
} from "@kansoku-ui/api/server"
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

/**
 * Whether this server has a Meibo directory configured (ADR-17). It reads only the settings and
 * never calls Meibo, so the rail can decide on its Teams section without a directory request.
 */
export const meiboStatus = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ enabled: boolean }> => ({ enabled: meiboDirectory() !== null }),
)

/** One team, as a team page shows it: its name and how many members have an analytics ID. */
export type TeamAnswer =
  | { state: "off" }
  | { state: "unavailable" }
  | { state: "not_found" }
  | { state: "ok"; team: MeiboTeam; members: number; truncated: boolean }

/** A team's name and size; its members' IDs stay on this server. */
export const describeMeiboTeam = createServerFn({ method: "GET" })
  .validator(z.object({ team: z.string().regex(/^[a-z]+_[0-9a-z]{1,64}$/) }))
  .handler(async ({ data }): Promise<TeamAnswer> => {
    const directory = meiboDirectory()
    if (directory === null) return { state: "off" }
    try {
      const answer = await directory.teamSubjects(data.team)
      return answer.state === "ok"
        ? {
            state: "ok",
            team: answer.team,
            members: answer.subjects.length,
            truncated: answer.truncated,
          }
        : answer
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
