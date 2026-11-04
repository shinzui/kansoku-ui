import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { describe, expect, it } from "vitest"

import { KansokuError } from "../errors"
import { loadConnections, resolveConnection, toConnectionSummary } from "./connections"

const entry = {
  id: "prod",
  name: "Production",
  baseUrl: "https://k.example",
  token: "ksk_s_secret",
}

describe("loadConnections", () => {
  it("reads KANSOKU_CONNECTIONS", () => {
    const env = { KANSOKU_CONNECTIONS: JSON.stringify([entry]) }
    expect(loadConnections(env)).toEqual([entry])
  })

  it("reads KANSOKU_CONNECTIONS_FILE", () => {
    const directory = mkdtempSync(join(tmpdir(), "connections-"))
    const path = join(directory, "connections.json")
    writeFileSync(path, JSON.stringify([entry]))
    try {
      expect(loadConnections({ KANSOKU_CONNECTIONS_FILE: path })).toEqual([entry])
    } finally {
      rmSync(directory, { recursive: true })
    }
  })

  it("reads the shorthand as the connection named default", () => {
    const env = { KANSOKU_BASE_URL: "http://127.0.0.1:8090", KANSOKU_SERVICE_TOKEN: "ksk_s_fake" }
    expect(loadConnections(env)).toEqual([
      { id: "default", name: "Default", baseUrl: env.KANSOKU_BASE_URL, token: "ksk_s_fake" },
    ])
  })

  it("prefers the list over the shorthand", () => {
    const env = {
      KANSOKU_CONNECTIONS: JSON.stringify([entry]),
      KANSOKU_BASE_URL: "http://ignored",
      KANSOKU_SERVICE_TOKEN: "x",
    }
    expect(loadConnections(env)[0]?.id).toBe("prod")
  })

  it("fails loudly on a malformed entry without echoing the token", () => {
    const env = { KANSOKU_CONNECTIONS: JSON.stringify([{ ...entry, baseUrl: "ftp://nope/path" }]) }
    expect(() => loadConnections(env)).toThrow(/0\.baseUrl.*http or https/)
    expect(() => loadConnections(env)).not.toThrow(/ksk_s_secret/)
  })

  it("fails on invalid JSON, duplicate ids, and no configuration", () => {
    expect(() => loadConnections({ KANSOKU_CONNECTIONS: "{" })).toThrow(/not valid JSON/)
    const twice = { KANSOKU_CONNECTIONS: JSON.stringify([entry, entry]) }
    expect(() => loadConnections(twice)).toThrow(/"prod" twice/)
    expect(() => loadConnections({})).toThrow(/KANSOKU_CONNECTIONS_FILE/)
  })
})

describe("resolveConnection", () => {
  it("finds a connection and reports an unknown id as a KansokuError", () => {
    expect(resolveConnection([entry], "prod")).toBe(entry)
    const unknown = (() => {
      try {
        return resolveConnection([entry], "nope")
      } catch (error) {
        return error
      }
    })()
    expect(unknown).toBeInstanceOf(KansokuError)
    expect((unknown as KansokuError).code).toBe("unknown_connection")
    expect((unknown as KansokuError).status).toBe(404)
  })
})

describe("toConnectionSummary", () => {
  it("names the host and never carries the token", () => {
    const summary = toConnectionSummary(entry)
    expect(summary).toEqual({ id: "prod", name: "Production", host: "k.example" })
    expect(JSON.stringify(summary)).not.toContain("ksk_s_secret")
  })
})
