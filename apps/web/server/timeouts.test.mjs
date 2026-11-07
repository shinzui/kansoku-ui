import assert from "node:assert/strict"
import { test } from "node:test"

import { readServerTimeouts } from "./timeouts.mjs"

const setting = "KANSOKU_UI_KEEP_ALIVE_TIMEOUT_MS"

test("defaults only when the setting is absent", () => {
  assert.deepEqual(readServerTimeouts({}), { keepAliveTimeout: 95_000, headersTimeout: 100_000 })
})

for (const value of ["1000", "95000", "120000", "295000", "001000"]) {
  test(`accepts decimal milliseconds ${value} and derives the header deadline`, () => {
    assert.deepEqual(readServerTimeouts({ [setting]: value }), {
      keepAliveTimeout: Number(value),
      headersTimeout: Number(value) + 5000,
    })
  })
}

for (const value of [
  "",
  " ",
  "\t",
  "+1000",
  "-1000",
  "1000.0",
  "1e3",
  "1000ms",
  "0",
  "999",
  "295001",
  "Infinity",
  "NaN",
  "1000\n",
  " 1000",
  "1000 ",
  "9".repeat(400),
]) {
  test(`rejects ${JSON.stringify(value)} without echoing its value`, () => {
    assert.throws(() => readServerTimeouts({ [setting]: value }), {
      message: `${setting} must be decimal digits from 1000 through 295000 milliseconds`,
    })
  })
}
