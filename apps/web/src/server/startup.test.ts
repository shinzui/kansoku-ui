import { beforeEach, describe, expect, it } from "vitest"

import { configurationProblem, resetConfigurationCheckForTests } from "./startup"

beforeEach(resetConfigurationCheckForTests)

describe("configurationProblem", () => {
  it("is null when configured", () => {
    expect(
      configurationProblem({ KANSOKU_BASE_URL: "http://k.test", KANSOKU_SERVICE_TOKEN: "t" }),
    ).toBeNull()
  })

  it("names the variables when nothing is configured", () => {
    expect(configurationProblem({})).toContain("KANSOKU_CONNECTIONS")
  })

  it("does not echo a token from a malformed entry", () => {
    const problem = configurationProblem({
      KANSOKU_CONNECTIONS: JSON.stringify([
        { id: "BAD ID", name: "x", baseUrl: "http://k.test", token: "ksk_s_secret" },
      ]),
    })
    expect(problem).toContain("KANSOKU_CONNECTIONS")
    expect(problem).not.toContain("ksk_s_secret")
  })

  it("decides once per process", () => {
    expect(configurationProblem({})).not.toBeNull()
    expect(
      configurationProblem({ KANSOKU_BASE_URL: "http://k.test", KANSOKU_SERVICE_TOKEN: "t" }),
    ).not.toBeNull()
  })
})
