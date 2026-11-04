import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

import { converter, differenceEuclidean, wcagContrast } from "culori"
import { describe, expect, it } from "vitest"

const here = dirname(fileURLToPath(import.meta.url))
const css = readFileSync(join(here, "../../ui/src/styles/globals.css"), "utf8")
const toOklch = converter("oklch")
const distance = differenceEuclidean("oklch")

function tokensIn(selector: string): string[] {
  const start = css.indexOf(`${selector} {`)
  const block = css.slice(start, css.indexOf("}", start))
  return [...block.matchAll(/--chart-\d: (oklch\([^)]+\));/g)].map((match) => match[1] as string)
}

describe.each([
  [":root", "oklch(1 0 0)"],
  [".dark", "oklch(0.145 0 0)"],
])("the categorical palette in %s", (selector, background) => {
  const tokens = tokensIn(selector)

  it("has eight tokens", () => {
    expect(tokens).toHaveLength(8)
  })

  it.each(tokens)("%s has at least 3:1 contrast against the background", (token) => {
    expect(wcagContrast(token, background)).toBeGreaterThanOrEqual(3)
  })

  it("keeps every pair distinguishable", () => {
    for (const [index, left] of tokens.entries()) {
      for (const right of tokens.slice(index + 1)) {
        const leftColor = toOklch(left)
        const rightColor = toOklch(right)
        if (!leftColor || !rightColor) throw new Error(`unparseable: ${left} ${right}`)
        expect(distance(leftColor, rightColor), `${left} vs ${right}`).toBeGreaterThanOrEqual(0.12)
      }
    }
  })
})
