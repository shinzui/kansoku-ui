import { FilterIcon, FlaskConicalIcon, RepeatIcon, WaypointsIcon } from "lucide-react"

import { registerTabKind } from "@/shell/tabs/registry"

import { createDefaultExperiment, experimentSearchSchema } from "./experiment/experiment-state"
import { ExperimentTab } from "./experiment/experiment-tab"
import { createDefaultFunnel, funnelSearchSchema } from "./funnel/funnel-state"
import { FunnelTab } from "./funnel/funnel-tab"
import { createDefaultPaths, pathsSearchSchema } from "./paths/paths-state"
import { PathsTab } from "./paths/paths-tab"
import { createDefaultRetention, retentionSearchSchema } from "./retention/retention-state"
import { RetentionTab } from "./retention/retention-tab"

registerTabKind("funnel", {
  label: "Funnel",
  icon: FilterIcon,
  searchSchema: funnelSearchSchema as never,
  component: FunnelTab,
  createDefault: createDefaultFunnel,
})

registerTabKind("retention", {
  label: "Retention",
  icon: RepeatIcon,
  searchSchema: retentionSearchSchema as never,
  component: RetentionTab,
  createDefault: createDefaultRetention,
})

registerTabKind("paths", {
  label: "Paths",
  icon: WaypointsIcon,
  searchSchema: pathsSearchSchema as never,
  component: PathsTab,
  createDefault: createDefaultPaths,
})

registerTabKind("experiment", {
  label: "Experiment",
  icon: FlaskConicalIcon,
  searchSchema: experimentSearchSchema as never,
  component: ExperimentTab,
  createDefault: createDefaultExperiment,
})
