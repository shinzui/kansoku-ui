import type { Scenario } from "./types"

/** The Insights cards' compact previews (EP-34): a trend, a funnel and a retention curve. */
export const previewScenarios: Scenario[] = [
  {
    name: "preview-spark",
    build: (fixture) => ({ kind: "line", result: fixture("users"), preview: "spark" }),
  },
  {
    name: "preview-steps",
    build: (fixture) => ({ kind: "funnel", result: fixture("funnel"), preview: "steps" }),
  },
  {
    name: "preview-curve",
    build: (fixture) => ({
      kind: "retention-curves",
      result: fixture("retention"),
      preview: "curve",
    }),
  },
]
