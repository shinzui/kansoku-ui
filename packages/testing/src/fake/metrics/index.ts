import type { CustomDefinition, MetricRoute } from "@kansoku-ui/api"

import type { ParsedQuery } from "../query"
import { custom } from "./custom"
import { experiments, experimentsConversion, experimentsFunnel } from "./experiments"
import { funnel } from "./funnel"
import { paths } from "./paths"
import { retention } from "./retention"
import {
  acquisition,
  conversion,
  events,
  featureAdoption,
  lifecycle,
  organizations,
  pageViews,
  revenue,
  sessions,
  stickiness,
  users,
} from "./series"
import type { Answer } from "./shared"

const ROUTES: Record<Exclude<MetricRoute, "custom">, (query: ParsedQuery) => Answer> = {
  events,
  "page-views": pageViews,
  acquisition,
  sessions,
  users,
  stickiness,
  lifecycle,
  retention,
  funnel,
  paths,
  "feature-adoption": featureAdoption,
  conversion,
  revenue,
  organizations,
  experiments,
  "experiments/conversion": experimentsConversion,
  "experiments/funnel": experimentsFunnel,
}

export function answerMetric(
  query: ParsedQuery,
  findDefinition: (name: string) => CustomDefinition | undefined,
): Answer {
  return query.route === "custom" ? custom(query, findDefinition) : ROUTES[query.route](query)
}
