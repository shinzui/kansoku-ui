import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

import { expect, test } from "@playwright/test"

const PUBLIC = fileURLToPath(new URL("../../.output/public", import.meta.url))
const SERVER = fileURLToPath(new URL("../../.output/server", import.meta.url))

function filesUnder(directory: string): string[] {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name)
    return statSync(path).isDirectory() ? filesUnder(path) : [path]
  })
}

test("nothing the browser can download holds a token or connection loading", () => {
  const files = filesUnder(PUBLIC).filter((file) => /\.(js|css|html|json|map)$/.test(file))
  expect(files.length).toBeGreaterThan(5)
  for (const file of files) {
    const text = readFileSync(file, "utf8")
    expect(text, file).not.toContain("ksk_s_")
    expect(text, file).not.toContain("KANSOKU_SERVICE_TOKEN")
    expect(text, file).not.toContain("KANSOKU_CONNECTIONS")
    expect(text, file).not.toContain("loadConnections")
  }
})

test("nothing the browser can download holds the fixtures", () => {
  const files = filesUnder(PUBLIC).filter((file) => file.endsWith(".js"))
  for (const file of files) {
    expect(readFileSync(file, "utf8"), file).not.toContain("onboarding_started")
  }
})

test("the server output resolves nothing from outside itself", () => {
  const builtin =
    /^(node:|(assert|async_hooks|buffer|crypto|events|fs|http|https|module|net|os|path|stream|tty|url|util|worker_threads|zlib)(\/|$))/
  const files = filesUnder(SERVER).filter(
    (file) => /\.m?js$/.test(file) && !file.includes("/node_modules/"),
  )
  expect(files.length).toBeGreaterThan(5)
  for (const file of files) {
    const text = readFileSync(file, "utf8")
    for (const [, name] of text.matchAll(/__require\("([^"]+)"\)/g)) {
      expect(builtin.test(name ?? ""), `${file} requires ${name} at run time`).toBe(true)
    }
  }
})
