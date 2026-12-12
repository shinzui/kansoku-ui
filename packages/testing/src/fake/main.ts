import { parseArgs } from "node:util"

import { MEIBO_SUBJECTS } from "./meibo"
import { startFake } from "./server"
import { setUserAliases } from "./users"

const { values } = parseArgs({
  options: {
    port: { type: "string" },
    hostname: { type: "string" },
    fail: { type: "string", multiple: true },
    "meibo-subjects": { type: "boolean" },
  },
  allowPositionals: true,
})

// The five users the Users page lists first go by the fake Meibo's subjects, so a UI started
// with that directory names them (ADR-17); every other user keeps its `user-NNN` ID.
if (values["meibo-subjects"]) {
  setUserAliases(
    new Map([
      [31, MEIBO_SUBJECTS.ada],
      [163, MEIBO_SUBJECTS.grace],
      [92, MEIBO_SUBJECTS.paused],
      [9, MEIBO_SUBJECTS.outsider],
      [151, MEIBO_SUBJECTS.unlinked],
    ]),
  )
}

const fake = await startFake({
  port: Number(values.port ?? process.env.FAKE_PORT ?? 8090),
  hostname: values.hostname ?? "127.0.0.1",
  logRequests: true,
  unready: process.env.FAKE_UNREADY === "1",
  failing: values.fail ?? [],
})
console.log(`fake kansoku listening on ${fake.url}`)
