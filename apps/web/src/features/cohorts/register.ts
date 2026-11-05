import { reductionOf } from "@kansoku-ui/api"

import { registerComposition } from "@/features/explore"

import { CohortCompareControl, resolveCohortParts, useCohortLabels } from "./compare"

registerComposition("cohorts", {
  label: "Cohorts",
  useLabels: useCohortLabels,
  resolve: ({ compose, query, labels, baseValueKind }) =>
    resolveCohortParts({ compose, query, labels }).map((part) => ({
      ...part,
      valueKind: baseValueKind,
      reduction: reductionOf(part.query),
    })),
  Control: CohortCompareControl as never,
})
