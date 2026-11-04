import { createFileRoute } from "@tanstack/react-router"

import { CohortDetail } from "@/features/cohorts/cohort-detail"

export const Route = createFileRoute("/_shell/cohorts/$id")({ component: Page })

function Page() {
  const { id } = Route.useParams()
  return <CohortDetail id={id} />
}
